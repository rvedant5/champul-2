import { describe, expect, it } from "vitest";

import { HOME_OUTER_INDEX } from "../board";
import type { Game, Seat, Token, Zone } from "../types";
import { addPlayer, createGame, startGame } from "./game";
import { isLastUnit, unitsOf } from "./units";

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

const pair = (seat: Seat, zone: Zone, pos: number, unit: string): Token[] => [
  makeToken(seat, 0, zone, pos, unit),
  makeToken(seat, 1, zone, pos, unit),
];

const unitOf = (game: Game, seat: Seat, tokenId: string) => {
  const unit = unitsOf(game, seat).find((candidate) => candidate.tokenIds.includes(tokenId));
  if (unit === undefined) throw new Error(`No unit for ${tokenId}.`);
  return unit;
};

describe("unitsOf", () => {
  it("sees every unpaired token as its own single unit", () => {
    const game = started([0, 1]);
    const units = unitsOf(game, 0);

    expect(units).toHaveLength(4);
    expect(units.map((unit) => unit.tokenIds)).toEqual([["0-0"], ["0-1"], ["0-2"], ["0-3"]]);
    for (const unit of units) {
      expect(unit).toMatchObject({
        seat: 0,
        zone: "home",
        pos: HOME_OUTER_INDEX[0],
        isDouble: false,
      });
    }
  });

  it("merges two tokens that share a unitId into one double", () => {
    const game = withTokens(started([0, 1]), 0, [
      ...pair(0, "outer", 1, "0-unit"),
      makeToken(0, 2, "outer", 0),
    ]);
    const units = unitsOf(game, 0);

    expect(units).toHaveLength(2);
    expect(units[0]).toEqual({
      seat: 0,
      tokenIds: ["0-0", "0-1"],
      zone: "outer",
      pos: 1,
      isDouble: true,
    });
    expect(units[1]).toEqual({
      seat: 0,
      tokenIds: ["0-2"],
      zone: "outer",
      pos: 0,
      isDouble: false,
    });
  });

  it("skips goal and removed tokens and an unknown seat", () => {
    const game = withTokens(started([0, 1]), 0, [
      makeToken(0, 0, "inner", 3),
      makeToken(0, 1, "goal", 0),
      makeToken(0, 2, "removed", 0),
    ]);

    expect(unitsOf(game, 0).map((unit) => unit.tokenIds)).toEqual([["0-0"]]);
    expect(unitsOf(game, 3)).toEqual([]);
  });
});

describe("isLastUnit", () => {
  it("is true for the last single when the other tokens are in the goal", () => {
    const game = withTokens(started([0, 1]), 0, [
      makeToken(0, 0, "inner", 4),
      makeToken(0, 1, "goal", 0),
      makeToken(0, 2, "goal", 1),
      makeToken(0, 3, "goal", 2),
    ]);

    expect(isLastUnit(game, unitOf(game, 0, "0-0"))).toBe(true);
  });

  it("is true for a double when the other two tokens are in the goal", () => {
    const game = withTokens(started([0, 1]), 0, [
      ...pair(0, "inner", 2, "0-unit"),
      makeToken(0, 2, "goal", 0),
      makeToken(0, 3, "goal", 1),
    ]);

    expect(isLastUnit(game, unitOf(game, 0, "0-0"))).toBe(true);
  });

  it("is false while another token is still on the board", () => {
    const game = withTokens(started([0, 1]), 0, [
      makeToken(0, 0, "inner", 4),
      makeToken(0, 1, "outer", 5),
      makeToken(0, 2, "goal", 0),
      makeToken(0, 3, "goal", 1),
    ]);

    expect(isLastUnit(game, unitOf(game, 0, "0-0"))).toBe(false);
  });

  it("is false for the double when a single is still on the board", () => {
    const game = withTokens(started([0, 1]), 0, [
      ...pair(0, "inner", 2, "0-unit"),
      makeToken(0, 2, "outer", 5),
      makeToken(0, 3, "goal", 0),
    ]);

    expect(isLastUnit(game, unitOf(game, 0, "0-0"))).toBe(false);
  });
});
