import { describe, expect, it } from "vitest";

import { outerCoord } from "../board";
import type { Game, Player, Seat, Token, Zone } from "../types";
import { resolveCapture } from "./capture";
import { endIfDecided, placesOf } from "./finish";
import { addPlayer, createGame, startGame } from "./game";
import { tokensAt, tokenCoord } from "./occupancy";
import { removeFromGame } from "./remove";
import { advanceTurn, playableSeats } from "./turn";

const added = (game: Game, seat: Seat): Game => {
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

const makeToken = (
  seat: Seat,
  index: number,
  zone: Zone,
  pos: number,
  unitId: string | null = null,
): Token => ({ id: `${seat}-${index}`, seat, zone, pos, unitId });

const withPlayer = (game: Game, seat: Seat, change: Partial<Player>): Game => ({
  ...game,
  players: game.players.map((player) => (player.seat === seat ? { ...player, ...change } : player)),
});

const withTokens = (game: Game, seat: Seat, tokens: Token[]): Game =>
  withPlayer(game, seat, { tokens });

const playerOf = (game: Game, seat: Seat): Player => {
  const player = game.players.find((candidate) => candidate.seat === seat);
  if (player === undefined) throw new Error(`Seat ${seat} is not playing.`);
  return player;
};

/** Started game with every seat's pending rolls, bank and merge window cleared. */
const baseGame = (seats: readonly Seat[] = [0, 1], first = 0): Game => {
  const game = started(seats, first);

  return {
    ...game,
    landedThisTurn: [],
    players: game.players.map((player) => ({ ...player, pendingRolls: 0, rollBank: [] })),
  };
};

const advance = (game: Game): Game => {
  const result = advanceTurn(game);
  if (!result.ok) throw new Error(result.error);
  return result.game;
};

describe("removeFromGame", () => {
  it("clears the removed player and passes the turn with a fresh roll", () => {
    let game = baseGame([0, 1, 2, 3], 0);
    game = withTokens(game, 0, [
      makeToken(0, 0, "outer", 5),
      makeToken(0, 1, "outer", 5, "0-0+0-1"),
      makeToken(0, 2, "goal", 0),
      makeToken(0, 3, "goal", 1),
    ]);
    game = withPlayer(game, 0, {
      pendingRolls: 2,
      bonusStreak: 2,
      unlockedGate: true,
      rollBank: [{ value: 4, streakMark: false }],
    });
    game = { ...game, landedThisTurn: ["0-0", "1-0"] };
    const before = structuredClone(game);

    const result = removeFromGame(game, 0);
    const red = playerOf(result.game, 0);

    expect(game).toEqual(before);
    expect(red.removed).toBe(true);
    expect(red.place).toBeNull();
    expect(red.rollBank).toEqual([]);
    expect(red.pendingRolls).toBe(0);
    expect(red.bonusStreak).toBe(0);
    expect(result.game.landedThisTurn).toEqual([]);
    for (const token of red.tokens) {
      expect(token.zone).toBe("removed");
      expect(token.unitId).toBeNull();
      expect(tokenCoord(token)).toBeNull();
    }
    expect(result.game.phase).toBe("playing");
    expect(result.game.turn).toBe(3);
    expect(playerOf(result.game, 3).pendingRolls).toBe(1);
    expect(result.events).toEqual([
      { type: "remove", seat: 0 },
      { type: "turn", seat: 3 },
    ]);
  });

  it("keeps the turn untouched when a non-current player is removed", () => {
    let game = baseGame([0, 1, 2, 3], 0);
    game = withPlayer(game, 2, { pendingRolls: 1, bonusStreak: 1 });
    game = { ...game, landedThisTurn: ["2-0", "0-0"] };

    const result = removeFromGame(game, 2);

    expect(result.game.turn).toBe(0);
    expect(result.game.landedThisTurn).toEqual(["0-0"]);
    expect(playerOf(result.game, 0).pendingRolls).toBe(0);
    expect(playerOf(result.game, 2).pendingRolls).toBe(0);
    expect(result.events).toEqual([{ type: "remove", seat: 2 }]);
  });

  it("skips the removed seat in later rotation", () => {
    const result = removeFromGame(baseGame([0, 1, 2, 3], 0), 2);
    expect(playableSeats(result.game)).toEqual([0, 3, 1]);

    const first = advance(result.game);
    expect(first.turn).toBe(3);
    expect(advance(first).turn).toBe(1);
  });

  it("takes the removed tokens off the board so nothing can capture them", () => {
    const game = withTokens(baseGame(), 1, [
      makeToken(1, 0, "outer", 3),
      makeToken(1, 1, "goal", 0),
      makeToken(1, 2, "goal", 1),
      makeToken(1, 3, "goal", 2),
    ]);

    const result = removeFromGame(game, 1);
    const blue = playerOf(result.game, 1);

    expect(blue.tokens.map(tokenCoord)).toEqual([null, null, null, null]);
    expect(tokensAt(result.game, outerCoord(3))).toEqual([]);
    expect(
      resolveCapture(result.game, { seat: 0, tokenIds: ["0-0"] }, outerCoord(3)),
    ).toEqual({ kind: "none" });
  });

  it("continues a four-player game with three players and no place for the removed one", () => {
    const result = removeFromGame(baseGame([0, 1, 2, 3], 0), 1);

    expect(result.game.phase).toBe("playing");
    expect(result.game.turn).toBe(0);
    expect(playableSeats(result.game)).toEqual([0, 3, 2]);
    expect(placesOf(result.game)).toEqual([]);

    let finished = withPlayer(result.game, 0, { place: 1 });
    finished = withPlayer(finished, 3, { place: 2 });
    const ended = endIfDecided(finished).game;

    expect(ended.phase).toBe("finished");
    expect(placesOf(ended)).toEqual([
      { seat: 0, place: 1 },
      { seat: 3, place: 2 },
      { seat: 2, place: 3 },
    ]);
    expect(playerOf(ended, 1).place).toBeNull();
  });

  it("ends the game with the lone player first when the other one is removed", () => {
    const result = removeFromGame(baseGame([0, 1], 0), 1);

    expect(playerOf(result.game, 0).place).toBe(1);
    expect(playerOf(result.game, 1).place).toBeNull();
    expect(result.game.phase).toBe("finished");
    expect(result.game.turn).toBeNull();
    expect(result.events).toEqual([
      { type: "remove", seat: 1 },
      { type: "gameEnd", places: [{ seat: 0, place: 1 }] },
    ]);
  });

  it("ends the game when the current player is removed and one seat is left", () => {
    const result = removeFromGame(baseGame([0, 1], 0), 0);

    expect(playerOf(result.game, 0).place).toBeNull();
    expect(playerOf(result.game, 1).place).toBe(1);
    expect(result.game.phase).toBe("finished");
    expect(result.game.turn).toBeNull();
    expect(result.events).toEqual([
      { type: "remove", seat: 0 },
      { type: "gameEnd", places: [{ seat: 1, place: 1 }] },
    ]);
  });

  it("returns the game unchanged in the lobby and in a finished game", () => {
    const lobby = added(added(createGame("TEST"), 0), 1);
    const fromLobby = removeFromGame(lobby, 0);

    expect(fromLobby.game).toBe(lobby);
    expect(fromLobby.events).toEqual([]);

    const finished: Game = { ...baseGame([0, 1]), phase: "finished", turn: null };
    const fromFinished = removeFromGame(finished, 0);

    expect(fromFinished.game).toBe(finished);
    expect(fromFinished.events).toEqual([]);
  });
});
