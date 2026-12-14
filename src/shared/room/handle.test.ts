import { describe, expect, it } from "vitest";

import type { RandomBits } from "../engine/dice";
import { addPlayer, createGame, startGame } from "../engine/game";
import type { Player, Seat, Token } from "../types";
import { handleMessage, type HandleContext } from "./handle";
import type { Member, RoomState } from "./model";
import type { ClientMessage } from "./protocol";

const NOW = 1_000_000;

const seatMember = (seat: Seat): Member => ({
  session: `s-${seat}`,
  name: `P${seat}`,
  role: "player",
  seat,
  connected: true,
  lastSeenAt: NOW,
  awayAt: null,
  waitUntil: null,
});

const spectator: Member = {
  session: "s-spec",
  name: "Watcher",
  role: "spectator",
  seat: null,
  connected: true,
  lastSeenAt: NOW,
  awayAt: null,
  waitUntil: null,
};

const lobby = (seats: readonly Seat[]): RoomState => {
  let game = createGame("ABCD");

  for (const seat of seats) {
    const added = addPlayer(game, seat);
    if (!added.ok) throw new Error(added.error);
    game = added.game;
  }

  return {
    code: "ABCD",
    game: { ...game, host: seats[0] ?? null },
    members: seats.map(seatMember),
    eventSeq: 0,
    lastEvents: null,
    lastRoll: null,
  };
};

const playing = (seats: readonly Seat[]): RoomState => {
  const base = lobby(seats);
  const started = startGame(base.game, () => 0);
  if (!started.ok) throw new Error(started.error);
  return { ...base, game: started.game };
};

const withSpectator = (room: RoomState): RoomState => ({
  ...room,
  members: [...room.members, spectator],
});

const silent = (room: RoomState, session: string): RoomState => ({
  ...room,
  members: room.members.map((member) =>
    member.session === session
      ? { ...member, lastSeenAt: NOW - 60_000, awayAt: NOW - 60_000 }
      : member,
  ),
});

const patchPlayer = (room: RoomState, seat: Seat, change: Partial<Player>): RoomState => ({
  ...room,
  game: {
    ...room.game,
    players: room.game.players.map((player) =>
      player.seat === seat ? { ...player, ...change } : player,
    ),
  },
});

const patchToken = (
  room: RoomState,
  seat: Seat,
  tokenId: string,
  change: Partial<Token>,
): RoomState =>
  patchPlayer(room, seat, {
    tokens: (room.game.players.find((player) => player.seat === seat)?.tokens ?? []).map((token) =>
      token.id === tokenId ? { ...token, ...change } : token,
    ),
  });

const bits = (...tosses: boolean[]): RandomBits => {
  let index = 0;
  return { bit: () => tosses[index++ % tosses.length] };
};

const ctx = (): HandleContext => ({
  now: NOW,
  bits: bits(true, false, false, false),
  int: () => 0,
});

describe("handleMessage", () => {
  it("rejects an unknown session without changing the room", () => {
    const room = playing([0, 1]);
    const result = handleMessage(room, "nope", { type: "ping" }, ctx());

    expect(result.room).toBe(room);
    expect(result.error).toEqual({ message: "You are not in this room." });
    expect(result.broadcast).toBe(false);
    expect(result.emoji).toBeNull();
  });

  it("refuses gameplay and start from a spectator with the exact texts", () => {
    const room = withSpectator(playing([0, 1]));
    const cases: Array<[ClientMessage, string]> = [
      [{ type: "roll" }, "Spectators cannot roll."],
      [{ type: "move", bankIndex: 0, tokenIds: ["0-0"] }, "Spectators cannot move."],
      [{ type: "merge", tokenIds: ["0-0", "0-1"] }, "Spectators cannot merge tokens."],
      [{ type: "split", tokenIds: ["0-0", "0-1"] }, "Spectators cannot split tokens."],
      [{ type: "declineMerge" }, "Spectators cannot decline merges."],
      [{ type: "start" }, "Only the host can start the match."],
    ];

    for (const [message, text] of cases) {
      const result = handleMessage(room, "s-spec", message, ctx());
      expect(result.error?.message).toBe(text);
      expect(result.room.game).toEqual(room.game);
    }

    expect(room.eventSeq).toBe(0);
  });

  it("starts only for the host and records the first turn", () => {
    const room = lobby([0, 3]);

    const refused = handleMessage(room, "s-3", { type: "start" }, ctx());
    expect(refused.error).toEqual({ message: "Only the host can start the match." });
    expect(refused.room.game.phase).toBe("lobby");

    const started = handleMessage(room, "s-0", { type: "start" }, ctx());
    expect(started.error).toBeNull();
    expect(started.broadcast).toBe(true);
    expect(started.room.game.phase).toBe("playing");
    expect(started.room.game.turn).toBe(0);
    expect(started.room.eventSeq).toBe(1);
    expect(started.room.lastEvents).toEqual({ seq: 1, events: [{ type: "turn", seat: 0 }] });
    expect(started.room.lastRoll).toBeNull();
  });

  it("returns the engine refusal when the host starts alone", () => {
    const room = lobby([0]);
    const result = handleMessage(room, "s-0", { type: "start" }, ctx());

    expect(result.error).toEqual({ message: "At least 2 players are needed to start." });
    expect(result.room.game.phase).toBe("lobby");
    expect(result.room.eventSeq).toBe(0);
    expect(result.broadcast).toBe(false);
  });

  it("uses the session seat and leaves the room untouched on an engine refusal", () => {
    const room = playing([0, 1]);
    const result = handleMessage(room, "s-1", { type: "roll" }, ctx());

    expect(result.error?.message).toBe("It is not that seat's turn.");
    expect(result.room).toBe(room);
    expect(result.room.eventSeq).toBe(0);
    expect(result.broadcast).toBe(false);
  });

  it("banks a roll for the turn player and bumps the batch sequence", () => {
    const room = playing([0, 1]);
    const result = handleMessage(room, "s-0", { type: "roll" }, ctx());

    expect(result.error).toBeNull();
    expect(result.broadcast).toBe(true);
    expect(result.room.eventSeq).toBe(1);
    expect(result.room.lastEvents?.seq).toBe(1);
    expect(result.room.lastEvents?.events[0]?.type).toBe("roll");
    expect(result.room.lastRoll?.value).toBe(1);

    const red = result.room.game.players.find((player) => player.seat === 0);
    expect(red?.rollBank).toHaveLength(1);
    expect(red?.rollBank[0]?.value).toBe(1);
    expect(red?.pendingRolls).toBe(1);
  });

  it("rejects a move with an unknown token set", () => {
    const room = patchPlayer(playing([0, 1]), 0, {
      rollBank: [{ value: 1, streakMark: false }],
      pendingRolls: 0,
    });
    const result = handleMessage(room, "s-0", { type: "move", bankIndex: 0, tokenIds: ["9-9"] }, ctx());

    expect(result.error).toEqual({ message: "That move is not legal." });
    expect(result.room).toBe(room);
    expect(result.broadcast).toBe(false);
  });

  it("asks which opponent to cut and then applies the chosen capture", () => {
    let room = patchPlayer(playing([0, 1, 2]), 0, {
      rollBank: [{ value: 1, streakMark: false }],
      pendingRolls: 0,
    });
    room = patchToken(room, 1, "1-0", { zone: "outer", pos: 1 });
    room = patchToken(room, 2, "2-0", { zone: "outer", pos: 1 });

    const asked = handleMessage(room, "s-0", { type: "move", bankIndex: 0, tokenIds: ["0-0"] }, ctx());
    expect(asked.error).toEqual({ message: "Choose which opponent to cut.", choiceSeats: [1, 2] });
    expect(asked.room).toBe(room);
    expect(asked.broadcast).toBe(false);

    const done = handleMessage(room, "s-0", { type: "move", bankIndex: 0, tokenIds: ["0-0"], captureSeat: 1 }, ctx());
    expect(done.error).toBeNull();
    expect(done.broadcast).toBe(true);
    expect(done.room.eventSeq).toBe(1);
    expect(done.room.lastEvents?.events.some((event) => event.type === "capture")).toBe(true);

    const blue = done.room.game.players.find((player) => player.seat === 1);
    const victim = blue?.tokens.find((token) => token.id === "1-0");
    expect(victim?.zone).toBe("home");
    expect(victim?.unitId).toBeNull();
  });

  it("routes merge, split and declineMerge to the engine", () => {
    const merged = handleMessage(playing([0, 1]), "s-0", { type: "merge", tokenIds: ["0-0", "0-1"] }, ctx());
    expect(merged.error).toBeNull();
    expect(merged.room.eventSeq).toBe(1);
    expect(merged.room.lastEvents?.events[0]?.type).toBe("merge");

    const doubled = patchToken(patchToken(playing([0, 1]), 0, "0-0", { unitId: "0-0+0-1" }), 0, "0-1", {
      unitId: "0-0+0-1",
    });
    const split = handleMessage(doubled, "s-0", { type: "split", tokenIds: ["0-0", "0-1"] }, ctx());
    expect(split.error).toBeNull();
    expect(split.room.eventSeq).toBe(1);
    expect(split.room.lastEvents?.events[0]?.type).toBe("split");

    const base = playing([0, 1]);
    let windowRoom = patchPlayer({ ...base, game: { ...base.game, landedThisTurn: ["0-0"] } }, 0, {
      pendingRolls: 0,
      rollBank: [],
    });
    windowRoom = patchToken(windowRoom, 0, "0-0", { zone: "outer", pos: 1 });
    windowRoom = patchToken(windowRoom, 0, "0-1", { zone: "outer", pos: 1 });

    const declined = handleMessage(windowRoom, "s-0", { type: "declineMerge" }, ctx());
    expect(declined.error).toBeNull();
    expect(declined.room.eventSeq).toBe(1);
    expect(declined.room.game.landedThisTurn).not.toContain("0-0");
  });

  it("broadcasts only when a ping ends a silence-based away state", () => {
    const back = handleMessage(silent(playing([0, 1]), "s-0"), "s-0", { type: "ping" }, ctx());
    expect(back.error).toBeNull();
    expect(back.broadcast).toBe(true);
    expect(back.room.eventSeq).toBe(0);
    expect(back.room.members.find((member) => member.session === "s-0")).toMatchObject({
      lastSeenAt: NOW,
      awayAt: null,
    });
    expect(back.room.game.players.find((player) => player.seat === 0)?.connected).toBe(true);

    const fresh = handleMessage(playing([0, 1]), "s-0", { type: "ping" }, ctx());
    expect(fresh.error).toBeNull();
    expect(fresh.broadcast).toBe(false);
  });

  it("reserves host commands and emoji for M5c2", () => {
    const room = playing([0, 1]);
    const cases: ClientMessage[] = [
      { type: "remove", seat: 1 },
      { type: "waitMore", seat: 1 },
      { type: "rematch" },
      { type: "emoji", id: 3 },
    ];

    for (const message of cases) {
      const result = handleMessage(room, "s-0", message, ctx());
      expect(result.error).toEqual({ message: "Not supported yet." });
      expect(result.emoji).toBeNull();
      expect(result.room.eventSeq).toBe(0);
    }
  });

  it("never mutates the input room", () => {
    const room = playing([0, 1]);
    const before = structuredClone(room);

    handleMessage(room, "s-0", { type: "roll" }, ctx());
    handleMessage(room, "s-0", { type: "move", bankIndex: 0, tokenIds: ["0-0"] }, ctx());
    handleMessage(room, "s-0", { type: "ping" }, ctx());

    expect(room).toEqual(before);
  });
});
