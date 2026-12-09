import { describe, expect, it } from "vitest";

import { GOAL, HOME_OUTER_INDEX, innerCoord, isSafeCoord, outerCoord } from "../board";
import type { Game, Seat, Token, Zone } from "../types";
import { addPlayer, createGame, startGame } from "./game";
import { isSafe, tokenCoord, tokensAt } from "./occupancy";

const SEATS: readonly Seat[] = [0, 1, 2, 3];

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

const withTokens = (game: Game, seat: Seat, tokens: Token[]): Game => ({
  ...game,
  players: game.players.map((player) => (player.seat === seat ? { ...player, tokens } : player)),
});

describe("tokenCoord", () => {
  it("maps home, outer and inner zones to board coordinates", () => {
    for (const seat of SEATS) {
      const home = makeToken(seat, 0, "home", HOME_OUTER_INDEX[seat]);
      expect(tokenCoord(home)).toEqual(outerCoord(HOME_OUTER_INDEX[seat]));
    }

    expect(tokenCoord(makeToken(0, 0, "outer", 5))).toEqual(outerCoord(5));
    expect(tokenCoord(makeToken(2, 3, "inner", 7))).toEqual(innerCoord(7));
  });

  it("has no coordinate for goal and removed tokens", () => {
    expect(tokenCoord(makeToken(0, 0, "goal", 0))).toBeNull();
    expect(tokenCoord(makeToken(1, 2, "removed", 3))).toBeNull();
  });
});

describe("tokensAt", () => {
  it("collects tokens of every seat in seat order, then token id", () => {
    let game = started([0, 1]);
    game = withTokens(game, 1, [makeToken(1, 2, "outer", 1), makeToken(1, 0, "outer", 1)]);
    game = withTokens(game, 0, [makeToken(0, 1, "outer", 1), makeToken(0, 0, "outer", 1)]);

    expect(tokensAt(game, outerCoord(1)).map((token) => token.id)).toEqual([
      "0-0",
      "0-1",
      "1-0",
      "1-2",
    ]);
  });

  it("lists tokens sitting at home on their home square", () => {
    const game = started([0, 2]);

    expect(tokensAt(game, outerCoord(HOME_OUTER_INDEX[0])).map((token) => token.id)).toEqual([
      "0-0",
      "0-1",
      "0-2",
      "0-3",
    ]);
  });

  it("returns an empty list for an empty square and for the goal", () => {
    const game = started([0, 1]);

    expect(tokensAt(game, outerCoord(7))).toEqual([]);
    expect(tokensAt(game, GOAL)).toEqual([]);
  });

  it("ignores tokens that are in the goal or removed", () => {
    const game = withTokens(started([0, 1]), 1, [
      makeToken(1, 0, "goal", 0),
      makeToken(1, 1, "removed", 0),
      makeToken(1, 2, "outer", 1),
    ]);

    expect(tokensAt(game, outerCoord(1)).map((token) => token.id)).toEqual(["1-2"]);
  });
});

describe("isSafe", () => {
  it("re-exports the board safe-square test", () => {
    for (const seat of SEATS) {
      const home = outerCoord(HOME_OUTER_INDEX[seat]);
      expect(isSafe(home)).toBe(true);
      expect(isSafe(home)).toBe(isSafeCoord(home));
    }

    expect(isSafe(outerCoord(1))).toBe(false);
    expect(isSafe(innerCoord(0))).toBe(false);
    expect(isSafe(GOAL)).toBe(false);
  });
});
