import { describe, expect, it } from "vitest";

import { HOME_OUTER_INDEX } from "../board";
import type { Game, Seat, Token, Zone } from "../types";
import { splitAction, splitCandidates } from "./doubles";
import { addPlayer, createGame, startGame } from "./game";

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

const makeToken = (seat: Seat, index: number, zone: Zone, pos: number, unitId: string | null = null): Token =>
  ({ id: `${seat}-${index}`, seat, zone, pos, unitId });

const withTokens = (game: Game, seat: Seat, tokens: Token[]): Game => ({
  ...game,
  players: game.players.map((player) => (player.seat === seat ? { ...player, tokens } : player)),
});

const baseGame = (): Game => {
  const game = started([0, 1]);
  return { ...game, players: game.players.map((player) => ({ ...player, pendingRolls: 0, rollBank: [] })) };
};

describe("splitCandidates / splitAction turn rules", () => {
  it("offers split candidates off-turn but splitAction still requires turn", () => {
    let game = baseGame(); // turn is seat 0
    game = withTokens(game, 1, [
      makeToken(1, 0, "outer", HOME_OUTER_INDEX[1], "1-0+1-1"),
      makeToken(1, 1, "outer", HOME_OUTER_INDEX[1], "1-0+1-1"),
    ]);
    expect(game.turn).toBe(0);
    expect(splitCandidates(game, 1)).toEqual([["1-0", "1-1"]]);
    expect(splitAction(game, 1, ["1-0", "1-1"]).ok).toBe(false);
  });

  it("lists only own splittable doubles", () => {
    let game = baseGame();
    game = withTokens(game, 0, [
      makeToken(0, 0, "outer", HOME_OUTER_INDEX[0], "0-0+0-1"),
      makeToken(0, 1, "outer", HOME_OUTER_INDEX[0], "0-0+0-1"),
      makeToken(0, 2, "outer", 1, "0-2+0-3"),
      makeToken(0, 3, "outer", 1, "0-2+0-3"),
    ]);
    expect(splitCandidates(game, 0)).toEqual([["0-0", "0-1"]]);
  });
});
