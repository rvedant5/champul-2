import { describe, expect, it } from "vitest";

import { HOME_OUTER_INDEX } from "../board";
import type { Game, Seat } from "../types";
import { addPlayer, createGame, removePlayer, startGame } from "./game";

const added = (game: Game, seat?: Seat): Game => {
  const result = addPlayer(game, seat);
  if (!result.ok) throw new Error(result.error);
  return result.game;
};

const started = (seats: readonly Seat[], first = 0): Game => {
  const lobby = seats.reduce((game, seat) => added(game, seat), createGame("TEST"));
  const result = startGame(lobby, () => first);
  if (!result.ok) throw new Error(result.error);
  return result.game;
};

describe("createGame", () => {
  it("creates an empty lobby", () => {
    const game = createGame("ABCD");

    expect(game).toEqual({
      code: "ABCD",
      phase: "lobby",
      players: [],
      turn: null,
      host: null,
      rollSeq: 0,
      landedThisTurn: [],
    });
  });
});

describe("addPlayer", () => {
  it("seats players in join order 0, 2, 1, 3", () => {
    const game = [0, 2, 1, 3].reduce((current) => added(current), createGame("TEST"));

    expect(game.players.map((player) => player.seat)).toEqual([0, 2, 1, 3]);
    expect(game.players.map((player) => player.joinIndex)).toEqual([0, 1, 2, 3]);
  });

  it("refuses a fifth player, a taken seat and a late join", () => {
    const full = ([0, 1, 2, 3] as const).reduce((game, seat) => added(game, seat), createGame("TEST"));

    expect(addPlayer(full).ok).toBe(false);
    expect(addPlayer(createGame("TEST"), 3).ok).toBe(true);
    expect(addPlayer(added(createGame("TEST"), 3), 3).ok).toBe(false);
    expect(addPlayer(started([0, 2])).ok).toBe(false);
  });
});

describe("removePlayer", () => {
  it("removes a lobby player only", () => {
    const game = added(added(createGame("TEST"), 0), 2);

    const result = removePlayer(game, 0);
    if (!result.ok) throw new Error(result.error);
    expect(result.game.players.map((player) => player.seat)).toEqual([2]);
    expect(removePlayer(game, 1).ok).toBe(false);
    expect(removePlayer(started([0, 2]), 0).ok).toBe(false);
  });
});

describe("startGame", () => {
  it("refuses fewer than two players", () => {
    const result = startGame(added(createGame("TEST"), 0), () => 0);

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/2 players/);
  });

  it("gives every player two rolls at match start", () => {
    const game = started([0, 2]);

    expect(game.phase).toBe("playing");
    expect(game.players.map((player) => player.pendingRolls)).toEqual([2, 2]);
  });

  it("puts four tokens per player on their home square", () => {
    const game = started([0, 1, 2, 3]);

    for (const player of game.players) {
      expect(player.tokens).toHaveLength(4);
      expect(player.tokens.map((token) => token.id)).toEqual([
        `${player.seat}-0`,
        `${player.seat}-1`,
        `${player.seat}-2`,
        `${player.seat}-3`,
      ]);

      for (const token of player.tokens) {
        expect(token.seat).toBe(player.seat);
        expect(token.zone).toBe("home");
        expect(token.pos).toBe(HOME_OUTER_INDEX[player.seat]);
        expect(token.unitId).toBeNull();
      }
    }
  });

  it("gives host duty to the earliest joined player and the first turn to the rng pick", () => {
    const game = started([2, 0, 1], 2);
    const first = game.players[2];

    expect(game.turn).toBe(first.seat);
    expect(game.turn).toBe(1);
    expect(game.host).toBe(2);
  });

  it("does not mutate the lobby it started from", () => {
    const lobby = added(added(createGame("TEST"), 0), 2);

    startGame(lobby, () => 0);

    expect(lobby.phase).toBe("lobby");
    expect(lobby.turn).toBeNull();
    expect(lobby.players[0].tokens).toEqual([]);
    expect(lobby.players[0].pendingRolls).toBe(0);
  });

  it("refuses a second start", () => {
    expect(startGame(started([0, 2]), () => 0).ok).toBe(false);
  });
});
