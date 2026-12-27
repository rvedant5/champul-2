import { describe, expect, it } from "vitest";

import { addPlayer, createGame, startGame } from "../engine/game";
import type { Game, Roll, Seat } from "../types";
import type { Member, RoomState } from "./model";
import { createRoomState } from "./model";
import { projectState } from "./projection";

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

describe("projectState", () => {
  it("keeps four empty seats as null holes", () => {
    const room = createRoomState("ABCD");
    room.members.push(member({ session: "s-spec", name: "Watcher", role: "spectator" }));

    const { state, you } = project(room, "s-spec");

    expect(state.players).toEqual([null, null, null, null]);
    expect(state.tokens).toEqual([]);
    expect(state.phase).toBe("lobby");
    expect(state.legal).toBeNull();
    expect(state.hostSeat).toBeNull();
    expect(you).toEqual({
      role: "spectator",
      seat: null,
      name: "Watcher",
      session: "s-spec",
      isHost: false,
    });
  });

  it("returns null for a session that is not a member", () => {
    expect(projectState(createRoomState("ABCD"), "missing", NOW)).toBeNull();
  });

  it("maps public players, hides streak marks and never leaks a session", () => {
    const room = standardRoom();
    const withBank: RoomState = {
      ...room,
      game: {
        ...room.game,
        players: room.game.players.map((player) =>
          player.seat === 0
            ? {
                ...player,
                pendingRolls: 1,
                bonusStreak: 2,
                rollBank: [
                  { value: 4, streakMark: true },
                  { value: 2, streakMark: false },
                ],
              }
            : player,
        ),
      },
    };

    const { state, you } = project(withBank, "s-red");

    expect(you).toEqual({
      role: "player",
      seat: 0,
      name: "Red",
      session: "s-red",
      isHost: true,
    });
    expect(state.hostSeat).toBe(0);
    expect(state.players.map((player) => player?.name ?? null)).toEqual([
      "Red",
      null,
      null,
      "Green",
    ]);
    expect(state.players[0]).toMatchObject({
      seat: 0,
      name: "Red",
      away: false,
      pendingRolls: 1,
      place: null,
      removed: false,
    });
    expect(state.players[0]?.rollBank).toEqual([
      { value: 4, bonus: true },
      { value: 2, bonus: false },
    ]);

    const json = JSON.stringify(state);
    for (const session of ["s-red", "s-green", "s-spec"]) {
      expect(json).not.toContain(session);
    }
    expect(state.spectators).toHaveLength(1);
    expect(state.spectators[0]?.name).toBe("Watcher");
    expect(state.spectators[0]?.id).not.toBe("s-spec");
  });

  it("gives the legal view only to the player whose turn it is", () => {
    const room = standardRoom();
    const red = project(room, "s-red");
    const green = project(room, "s-green");
    const spectator = project(room, "s-spec");

    expect(red.state.turn).toBe(0);
    expect(red.state.legal).not.toBeNull();
    expect(red.state.legal?.canRoll).toBe(true);
    expect(red.state.legal?.mustMergeOrDecline).toBe(false);
    expect(red.state.legal?.splitPairs).toEqual([]);
    expect(Array.isArray(red.state.legal?.moves)).toBe(true);
    expect(green.state.legal).toBeNull();
    expect(spectator.state.legal).toBeNull();
  });

  it("reports the last rolled cowrie stored on the room", () => {
    const room = standardRoom();
    const roll: Roll = {
      shells: [true, false, false, false],
      up: 1,
      value: 1,
      bonus: false,
      seq: 1,
    };
    const withRoll: RoomState = {
      ...room,
      lastRoll: roll,
      lastEvents: { seq: 1, events: [] },
    };

    expect(project(withRoll, "s-red").state.lastRoll).toEqual(roll);
    expect(project(room, "s-red").state.lastRoll).toBeNull();
  });

  it("projects final places and no turn once the game is finished", () => {
    const room = standardRoom();
    const finished: Game = {
      ...room.game,
      phase: "finished",
      turn: null,
      players: room.game.players.map((player) => ({
        ...player,
        place: player.seat === 0 ? 1 : 2,
      })),
    };

    const { state } = project(roomOf(finished, room.members), "s-red");

    expect(state.phase).toBe("finished");
    expect(state.turn).toBeNull();
    expect(state.legal).toBeNull();
    expect(state.places).toEqual([
      { seat: 0, place: 1 },
      { seat: 3, place: 2 },
    ]);
  });

  it("allows rolling while banked rolls exist, but not when no pending roll or merge is pending", () => {
    const room = standardRoom();
    const withBank: RoomState = {
      ...room,
      game: {
        ...room.game,
        players: room.game.players.map((player) =>
          player.seat === 0
            ? { ...player, pendingRolls: 1, rollBank: [{ value: 4, streakMark: false }] }
            : player,
        ),
      },
    };
    expect(project(withBank, "s-red").state.legal?.canRoll).toBe(true);

    const noPending: RoomState = {
      ...room,
      game: {
        ...withBank.game,
        players: withBank.game.players.map((player) =>
          player.seat === 0 ? { ...player, pendingRolls: 0 } : player,
        ),
      },
    };
    expect(project(noPending, "s-red").state.legal?.canRoll).toBe(false);

    const mergePending: RoomState = {
      ...room,
      game: {
        ...room.game,
        landedThisTurn: ["0-0", "0-1"],
        players: room.game.players.map((player) =>
          player.seat === 0
            ? {
                ...player,
                pendingRolls: 1,
                rollBank: [],
                tokens: player.tokens.map((token, index) =>
                  index < 2 ? { ...token, zone: "outer" as const, pos: 1, unitId: null } : token,
                ),
              }
            : player,
        ),
      },
    };
    expect(project(mergePending, "s-red").state.legal?.canRoll).toBe(false);
    expect(project(mergePending, "s-red").state.legal?.mustMergeOrDecline).toBe(true);
  });
});
