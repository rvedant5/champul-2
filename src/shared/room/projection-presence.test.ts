import { describe, expect, it } from "vitest";

import { CONFIG } from "../config";
import { addPlayer, createGame, startGame } from "../engine/game";
import type { Game, Seat, Token } from "../types";
import type { Member, RoomState } from "./model";
import { dueRemoveSeats, projectState } from "./projection";

const NOW = 1_000_000;

type MemberInput = Partial<Member> & Pick<Member, "session" | "name" | "role">;

const member = (input: MemberInput): Member => ({
  seat: null,
  connected: true,
  lastSeenAt: NOW,
  awayAt: null,
  waitUntil: null,
  lastEmojiAt: null,
  ...input,
});

const roomOf = (game: Game, members: Member[]): RoomState => ({
  code: game.code,
  game,
  members,
  removedNames: {},
  eventSeq: 0,
  lastEvents: null,
  lastRoll: null,
});

const playingGame = (seats: readonly Seat[], first = 0): Game => {
  let game = createGame("ABCD");

  for (const seat of seats) {
    const result = addPlayer(game, seat);
    if (!result.ok) throw new Error(result.error);
    game = result.game;
  }

  const started = startGame(game, () => first);
  if (!started.ok) throw new Error(started.error);
  return started.game;
};

/** Two players (Red seat 0, Green seat 3) plus one spectator. */
const standardRoom = (): RoomState =>
  roomOf(playingGame([0, 3]), [
    member({ session: "s-red", name: "Red", role: "player", seat: 0 }),
    member({ session: "s-green", name: "Green", role: "player", seat: 3 }),
    member({ session: "s-spec", name: "Watcher", role: "spectator" }),
  ]);

const project = (room: RoomState, session: string, now = NOW) => {
  const result = projectState(room, session, now);
  if (result === null) throw new Error(`Session ${session} is not a member.`);
  return result;
};

describe("projectState presence and removal", () => {
  it("marks a player away on disconnect or after the liveness window", () => {
    const room = standardRoom();
    const offline: RoomState = {
      ...room,
      members: room.members.map((entry) => {
        if (entry.session === "s-green") return { ...entry, connected: false, lastSeenAt: NOW };
        if (entry.session === "s-red") {
          return { ...entry, lastSeenAt: NOW - CONFIG.AWAY_AFTER_MS + 1 };
        }
        return entry;
      }),
    };

    const before = project(offline, "s-red").state;
    expect(before.players[0]?.away).toBe(false);
    expect(before.players[3]?.away).toBe(true);

    const stale: RoomState = {
      ...offline,
      members: offline.members.map((entry) =>
        entry.session === "s-red"
          ? { ...entry, lastSeenAt: NOW - CONFIG.AWAY_AFTER_MS }
          : entry,
      ),
    };
    expect(project(stale, "s-red").state.players[0]?.away).toBe(true);
  });

  it("offers the remove prompt only to the host after the two-minute delay", () => {
    const room = standardRoom();
    const awayAt = NOW - CONFIG.REMOVE_PROMPT_AFTER_MS;
    const withAway: RoomState = {
      ...room,
      members: room.members.map((entry) =>
        entry.session === "s-green" ? { ...entry, connected: false, awayAt } : entry,
      ),
    };

    expect(project(withAway, "s-red").state.removePrompt).toBe(3);
    expect(project(withAway, "s-green").state.removePrompt).toBeNull();
    expect(project(withAway, "s-spec").state.removePrompt).toBeNull();

    const early: RoomState = {
      ...room,
      members: room.members.map((entry) =>
        entry.session === "s-green"
          ? { ...entry, connected: false, awayAt: NOW - 1000 }
          : entry,
      ),
    };
    expect(project(early, "s-red").state.removePrompt).toBeNull();

    const waiting: RoomState = {
      ...withAway,
      members: withAway.members.map((entry) =>
        entry.session === "s-green" ? { ...entry, waitUntil: NOW - 1000 } : entry,
      ),
    };
    expect(project(waiting, "s-red").state.removePrompt).toBeNull();
  });

  it("reports every seat due for the remove prompt independently of the viewer", () => {
    const room = standardRoom();
    const awayAt = NOW - CONFIG.REMOVE_PROMPT_AFTER_MS;
    const withAway: RoomState = {
      ...room,
      members: room.members.map((entry) =>
        entry.session === "s-green" ? { ...entry, connected: false, awayAt } : entry,
      ),
    };

    expect(dueRemoveSeats(withAway, NOW)).toEqual([3]);
    expect(dueRemoveSeats(withAway, NOW - 1)).toEqual([]);

    const bothAway: RoomState = {
      ...withAway,
      members: withAway.members.map((entry) =>
        entry.session === "s-red" ? { ...entry, connected: false, awayAt: awayAt - 1000 } : entry,
      ),
    };
    expect(dueRemoveSeats(bothAway, NOW)).toEqual([0, 3]);

    const waiting: RoomState = {
      ...withAway,
      members: withAway.members.map((entry) =>
        entry.session === "s-green" ? { ...entry, waitUntil: NOW - 1000 } : entry,
      ),
    };
    expect(dueRemoveSeats(waiting, NOW)).toEqual([]);
  });

  it("drops tokens of removed seats and empty seats", () => {
    const game = playingGame([0, 1]);
    const removed: Game = {
      ...game,
      players: game.players.map((player) =>
        player.seat === 1
          ? {
              ...player,
              removed: true,
              tokens: player.tokens.map((token): Token => ({
                ...token,
                zone: "removed",
                unitId: null,
              })),
            }
          : player,
      ),
    };
    const room = roomOf(removed, [
      member({ session: "s-red", name: "Red", role: "player", seat: 0 }),
      member({ session: "s-blue", name: "Blue", role: "player", seat: 1 }),
    ]);

    const { state } = project(room, "s-red");

    expect(state.players[1]?.removed).toBe(true);
    expect(state.players[2]).toBeNull();
    expect(state.players[3]).toBeNull();
    expect(state.tokens).toHaveLength(4);
    expect(state.tokens.every((token) => token.seat === 0)).toBe(true);
  });

  it("keeps a removed player's stored name and shows them as not away", () => {
    const game = playingGame([0, 1]);
    const removed: Game = {
      ...game,
      players: game.players.map((player) =>
        player.seat === 1
          ? {
              ...player,
              removed: true,
              connected: false,
              tokens: player.tokens.map(
                (token): Token => ({ ...token, zone: "removed", unitId: null }),
              ),
            }
          : player,
      ),
    };
    const room: RoomState = {
      ...roomOf(removed, [member({ session: "s-red", name: "Red", role: "player", seat: 0 })]),
      removedNames: { 1: "Blue" },
    };

    const { state } = project(room, "s-red");

    expect(state.players[1]).toMatchObject({ name: "Blue", away: false, removed: true });
  });
});
