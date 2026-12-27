import { describe, expect, it } from "vitest";

import { CONFIG } from "../config";
import type { RandomBits } from "../engine/dice";
import { addPlayer, createGame, startGame } from "../engine/game";
import type { Seat } from "../types";
import { handleMessage } from "./handle";
import type { HandleContext } from "./result";
import type { Member, RoomState } from "./model";
import { projectState } from "./projection";

const NOW = 1_000_000;
const seatMember = (seat: Seat): Member => ({ session: `s-${seat}`, name: `P${seat}`, role: "player", seat, connected: true, lastSeenAt: NOW, awayAt: null, waitUntil: null, lastEmojiAt: null });
const spectator: Member = { session: "s-spec", name: "Watcher", role: "spectator", seat: null, connected: true, lastSeenAt: NOW, awayAt: null, waitUntil: null, lastEmojiAt: null };

const lobby = (seats: readonly Seat[]): RoomState => {
  let game = createGame("ABCD");
  for (const seat of seats) {
    const added = addPlayer(game, seat);
    if (!added.ok) throw new Error(added.error);
    game = added.game;
  }
  return { code: "ABCD", game: { ...game, host: seats[0] ?? null }, members: seats.map(seatMember), removedNames: {}, eventSeq: 0, lastEvents: null, lastRoll: null };
};

const playing = (seats: readonly Seat[]): RoomState => {
  const base = lobby(seats);
  const started = startGame(base.game, () => 0);
  if (!started.ok) throw new Error(started.error);
  return { ...base, game: started.game };
};

const finished = (seats: readonly Seat[]): RoomState => {
  const room = playing(seats);
  const players = room.game.players.map((player, index) => ({ ...player, place: (index + 1) as 1 | 2 | 3 | 4 }));
  return { ...room, game: { ...room.game, phase: "finished", turn: null, players } };
};

const away = (room: RoomState, session: string, since = NOW - CONFIG.AWAY_AFTER_MS): RoomState => ({
  ...room,
  members: room.members.map((member) => member.session === session ? { ...member, connected: false, lastSeenAt: since, awayAt: since } : member),
  game: {
    ...room.game,
    players: room.game.players.map((player) => `s-${player.seat}` === session ? { ...player, connected: false } : player),
  },
});

const stale = (room: RoomState, session: string, since = NOW - CONFIG.AWAY_AFTER_MS): RoomState => ({
  ...room,
  members: room.members.map((member) => member.session === session ? { ...member, lastSeenAt: since } : member),
});

const ctx = (overrides: Partial<HandleContext> = {}): HandleContext => ({ now: NOW, bits: { bit: () => false } as RandomBits, int: () => 0, ...overrides });

describe("host commands", () => {
  it("refuses non-hosts with exact texts", () => {
    const room = { ...away(playing([0, 1]), "s-1", NOW - CONFIG.REMOVE_PROMPT_AFTER_MS), members: [...away(playing([0, 1]), "s-1", NOW - CONFIG.REMOVE_PROMPT_AFTER_MS).members, spectator] };
    expect(handleMessage(room, "s-1", { type: "remove", seat: 0 }, ctx()).error?.message).toBe("Only the host can remove a player.");
    expect(handleMessage(room, "s-1", { type: "waitMore", seat: 0 }, ctx()).error?.message).toBe("Only the host can keep waiting for a player.");
    expect(handleMessage(finished([0, 1]), "s-1", { type: "rematch" }, ctx()).error?.message).toBe("Only the host can start a rematch.");
    expect(handleMessage({ ...finished([0, 1]), members: [...finished([0, 1]).members, spectator] }, "s-spec", { type: "rematch" }, ctx()).error?.message).toBe("Only the host can start a rematch.");
  });

  it("refuses self/present/wrong-phase remove and waitMore", () => {
    const room = playing([0, 1]);
    expect(handleMessage(room, "s-0", { type: "remove", seat: 0 }, ctx()).error?.message).toBe("You cannot remove yourself.");
    expect(handleMessage(room, "s-0", { type: "remove", seat: 1 }, ctx()).error?.message).toBe("Only an away player can be removed.");
    expect(handleMessage(away(room, "s-1"), "s-0", { type: "remove", seat: 1 }, ctx()).error?.message).toBe("That player has not been away long enough.");
    expect(handleMessage(away(finished([0, 1]), "s-1"), "s-0", { type: "remove", seat: 1 }, ctx()).error?.message).toBe("The game is not in progress.");
    expect(handleMessage(lobby([0, 1]), "s-0", { type: "waitMore", seat: 1 }, ctx()).error?.message).toBe("The game is not in progress.");
    expect(handleMessage(playing([0, 1]), "s-0", { type: "waitMore", seat: 1 }, ctx()).error?.message).toBe("Only an away player can be removed.");
  });

  it("removes an away lobby player at once and hands host over", () => {
    const room = { ...away(lobby([0, 1]), "s-0"), game: { ...away(lobby([0, 1]), "s-0").game, host: 1 as Seat } };
    const result = handleMessage(room, "s-1", { type: "remove", seat: 0 }, ctx());
    expect(result.error).toBeNull();
    expect(result.broadcast).toBe(true);
    expect(result.room.eventSeq).toBe(1);
    expect(result.room.lastEvents?.events).toEqual([{ type: "remove", seat: 0 }]);
    expect(result.room.game.players.map((p) => p.seat)).toEqual([1]);
    expect(result.room.members.some((m) => m.session === "s-0")).toBe(false);
    expect(result.room.game.host).toBe(1);
  });

  it("removes an away playing player after 2 minutes, passes turn, no rank", () => {
    const base0 = away(playing([0, 1, 2]), "s-0", NOW - CONFIG.REMOVE_PROMPT_AFTER_MS);
    const base = { ...base0, game: { ...base0.game, host: 1 as Seat } };
    const result = handleMessage(base, "s-1", { type: "remove", seat: 0 }, ctx());
    expect(result.error).toBeNull();
    expect(result.broadcast).toBe(true);
    expect(result.room.eventSeq).toBe(1);
    expect(result.room.lastEvents?.events.some((e) => e.type === "remove" && e.seat === 0)).toBe(true);
    expect(result.room.members.some((m) => m.session === "s-0")).toBe(false);
    const removed = result.room.game.players.find((p) => p.seat === 0);
    expect(removed?.removed).toBe(true);
    expect(removed?.place).toBeNull();
    expect(removed?.tokens.every((t) => t.zone === "removed")).toBe(true);
    expect(result.room.game.phase).toBe("playing");
    expect(result.room.game.turn).toBe(2);
    expect(result.room.lastEvents?.events.some((e) => e.type === "turn" && e.seat === 2)).toBe(true);
    expect(result.room.removedNames).toEqual({ 0: "P0" });
    const view = projectState(result.room, "s-1", NOW);
    expect(view?.state.players[0]).toMatchObject({ name: "P0", away: false, removed: true });
  });

  it("ends the game when removal leaves one survivor", () => {
    const base = away(playing([0, 1]), "s-1", NOW - CONFIG.REMOVE_PROMPT_AFTER_MS);
    const result = handleMessage(base, "s-0", { type: "remove", seat: 1 }, ctx());
    expect(result.error).toBeNull();
    expect(result.room.game.phase).toBe("finished");
    expect(result.room.game.players.find((p) => p.seat === 0)?.place).toBe(1);
    expect(result.room.game.players.find((p) => p.seat === 1)?.place).toBeNull();
    expect(result.room.lastEvents?.events.some((e) => e.type === "gameEnd")).toBe(true);
  });

  it("waitMore resets the remove prompt timer", () => {
    const awaySince = NOW - CONFIG.REMOVE_PROMPT_AFTER_MS;
    const base = away(playing([0, 1]), "s-1", awaySince);
    const before = projectState(base, "s-0", NOW);
    expect(before?.state.removePrompt).toBe(1);

    const waited = handleMessage(base, "s-0", { type: "waitMore", seat: 1 }, ctx());
    expect(waited.error).toBeNull();
    expect(waited.broadcast).toBe(true);
    expect(waited.room.eventSeq).toBe(0);
    expect(projectState(waited.room, "s-0", NOW)?.state.removePrompt).toBeNull();
    expect(projectState(waited.room, "s-0", NOW + CONFIG.REMOVE_PROMPT_AFTER_MS)?.state.removePrompt).toBe(1);
  });

  it("rematch refuses unless finished and resets/drops correctly", () => {
    const playingRoom = playing([0, 1]);
    expect(handleMessage(playingRoom, "s-0", { type: "rematch" }, ctx()).error?.message).toBe("The match is not finished yet.");

    const done = finished([0, 1, 3]);
    const removedRoom: RoomState = { ...done, removedNames: { 3: "P3" }, game: { ...done.game, players: done.game.players.map((p) => p.seat === 3 ? { ...p, removed: true, place: null } : p) } };
    const result = handleMessage(removedRoom, "s-0", { type: "rematch" }, ctx({ int: () => 1 }));
    expect(result.error).toBeNull();
    expect(result.broadcast).toBe(true);
    expect(result.room.eventSeq).toBe(1);
    expect(result.room.removedNames).toEqual({});
    expect(result.room.game.phase).toBe("playing");
    expect(result.room.game.host).toBe(0); // host kept
    expect(result.room.game.players.map((p) => p.seat)).toEqual([0, 1]); // removed dropped
    expect(result.room.members.map((m) => m.seat)).toEqual([0, 1]);
    expect(result.room.lastRoll).toBeNull();
    expect(result.room.game.turn).toBe(1); // rng () => 1 picks index 1 among 2 survivors
    expect(result.room.game.players.every((p) => p.place === null && !p.removed && p.rollBank.length === 0)).toBe(true);
    expect(result.room.lastEvents?.events).toEqual([{ type: "turn", seat: 1 }]);
  });

  it("rematch falls back to lobby when fewer than 2 remain", () => {
    const done = finished([0, 1]);
    const oneLeft: RoomState = { ...done, removedNames: { 1: "P1" }, game: { ...done.game, players: done.game.players.map((p) => p.seat === 1 ? { ...p, removed: true, place: null } : p) } };
    const result = handleMessage(oneLeft, "s-0", { type: "rematch" }, ctx());
    expect(result.error).toBeNull();
    expect(result.room.game.phase).toBe("lobby");
    expect(result.room.removedNames).toEqual({});
    expect(result.room.game.turn).toBeNull();
    expect(result.room.game.players.map((p) => p.seat)).toEqual([0]);
    expect(result.room.members.map((m) => m.seat)).toEqual([0]);
    expect(result.room.lastRoll).toBeNull();
    expect(result.room.eventSeq).toBe(1);
    expect(result.room.lastEvents?.events).toEqual([]);
  });

  it("never mutates the input room", () => {
    const room = away(finished([0, 1]), "s-1", NOW - CONFIG.REMOVE_PROMPT_AFTER_MS);
    const before = structuredClone(room);
    handleMessage(room, "s-0", { type: "rematch" }, ctx());
    handleMessage(away(playing([0, 1]), "s-1", NOW - CONFIG.REMOVE_PROMPT_AFTER_MS), "s-0", { type: "remove", seat: 1 }, ctx());
    expect(room).toEqual(before);
  });
});

describe("touch before authorization", () => {
  it("lets the player promoted to host by touch start the match", () => {
    const result = handleMessage(stale(lobby([0, 1]), "s-0"), "s-1", { type: "start" }, ctx());
    expect(result.error).toBeNull();
    expect(result.broadcast).toBe(true);
    expect(result.room.game.phase).toBe("playing");
    expect(result.room.game.host).toBe(1);
  });

  it("lets the promoted host remove the stale old host", () => {
    const result = handleMessage(stale(lobby([0, 1]), "s-0"), "s-1", { type: "remove", seat: 0 }, ctx());
    expect(result.error).toBeNull();
    expect(result.room.members.map((member) => member.session)).toEqual(["s-1"]);
    expect(result.room.game.players.map((player) => player.seat)).toEqual([1]);
    expect(result.room.game.host).toBe(1);
  });

  it("keeps the touch and host handover when an action is refused", () => {
    const room = stale(playing([0, 1]), "s-0");
    const result = handleMessage(room, "s-1", { type: "roll" }, ctx());
    expect(result.error?.message).toBe("It is not that seat's turn.");
    expect(result.broadcast).toBe(false);
    expect(result.room).not.toBe(room);
    expect(result.room.game.host).toBe(1);
    expect(result.room.members.find((member) => member.session === "s-1")?.lastSeenAt).toBe(NOW);
    expect(result.room.game.players.find((player) => player.seat === 0)?.connected).toBe(false);
  });
});

