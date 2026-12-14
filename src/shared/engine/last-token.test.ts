import { describe, expect, it } from "vitest";

import type { Game, Player, Seat, Token, Zone } from "../types";
import { addPlayer, createGame, startGame } from "./game";
import { discardUnspendable, legalMovesForRoll } from "./moves";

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

const withPlayer = (game: Game, seat: Seat, change: Partial<Player>): Game => ({
  ...game,
  players: game.players.map((player) => (player.seat === seat ? { ...player, ...change } : player)),
});

/** Started two-player game with every seat's pending rolls and bank cleared. */
const baseGame = (): Game => {
  const game = started([0, 1]);
  return {
    ...game,
    players: game.players.map((player) => ({ ...player, pendingRolls: 0, rollBank: [] })),
  };
};

/** Red board with the given tokens and bank, blue untouched at home. */
const redBoard = (tokens: Token[], bank: number[]): Game =>
  withPlayer(withTokens(baseGame(), 0, tokens), 0, {
    rollBank: bank.map((value) => ({ value, streakMark: false })),
  });

describe("last-token proofs", () => {
  it("loops the last single on an overshoot, then enters the goal exactly", () => {
    const looping = redBoard(
      [
        makeToken(0, 0, "inner", 6),
        makeToken(0, 1, "goal", 0),
        makeToken(0, 2, "goal", 1),
        makeToken(0, 3, "goal", 2),
      ],
      [8],
    );

    expect(legalMovesForRoll(looping, 0, 0)[0].to).toEqual({
      zone: "inner",
      pos: 6,
      loop: true,
    });

    const exact = redBoard(
      [
        makeToken(0, 0, "inner", 6),
        makeToken(0, 1, "goal", 0),
        makeToken(0, 2, "goal", 1),
        makeToken(0, 3, "goal", 2),
      ],
      [4],
    );

    expect(legalMovesForRoll(exact, 0, 0)[0].to).toEqual({ zone: "goal", pos: 0, loop: false });
  });

  it("makes an overshoot unplayable while another single is still on the board", () => {
    const game = redBoard(
      [
        makeToken(0, 0, "inner", 5),
        makeToken(0, 1, "inner", 6),
        makeToken(0, 2, "goal", 0),
        makeToken(0, 3, "goal", 1),
      ],
      [8],
    );

    expect(legalMovesForRoll(game, 0, 0)).toEqual([]);
    expect(discardUnspendable(game, 0).discardedValues).toEqual([8]);
  });

  it("makes a last-unit double waste odd rolls and loop on an even overshoot", () => {
    const unit = "0-0+0-1";
    const tokens: Token[] = [
      makeToken(0, 0, "inner", 7, unit),
      makeToken(0, 1, "inner", 7, unit),
      makeToken(0, 2, "goal", 0),
      makeToken(0, 3, "goal", 1),
    ];

    const odd = redBoard(tokens, [3]);
    expect(legalMovesForRoll(odd, 0, 0)).toEqual([]);
    expect(discardUnspendable(odd, 0).discardedValues).toEqual([3]);

    const even = redBoard(tokens, [8]);
    expect(legalMovesForRoll(even, 0, 0)[0].to).toEqual({ zone: "inner", pos: 3, loop: true });
  });

  it("keeps the last token lapping the outer ring while the gate is locked", () => {
    const game = redBoard(
      [
        makeToken(0, 0, "outer", 15),
        makeToken(0, 1, "goal", 0),
        makeToken(0, 2, "goal", 1),
        makeToken(0, 3, "goal", 2),
      ],
      [8],
    );

    expect(legalMovesForRoll(game, 0, 0)[0].to).toEqual({ zone: "outer", pos: 7, loop: false });
  });
});
