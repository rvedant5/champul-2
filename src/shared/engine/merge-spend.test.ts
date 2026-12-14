import { describe, expect, it } from "vitest";

import { GOAL_ENTRY_INDEX, HOME_OUTER_INDEX } from "../board";
import type { Game, Player, Seat, Token, Zone } from "../types";
import { moveAction } from "./actions";
import { mergeAction } from "./doubles";
import { addPlayer, createGame, startGame } from "./game";
import {
  discardUnspendable,
  isRollSpendable,
  legalMovesForRoll,
  mergeCandidates,
} from "./moves";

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

const withBank = (game: Game, seat: Seat, values: number[]): Game =>
  withPlayer(game, seat, {
    rollBank: values.map((value) => ({ value, streakMark: false })),
  });

const playerOf = (game: Game, seat: Seat): Player => {
  const player = game.players.find((candidate) => candidate.seat === seat);
  if (player === undefined) throw new Error(`Seat ${seat} is not playing.`);
  return player;
};

/** Two players, red to move with no pending rolls, the given board and bank. */
const redGame = (tokens: Token[], bank: number[], change: Partial<Player> = {}): Game => {
  let game = withTokens(started([0, 1]), 0, tokens);
  game = withBank(game, 0, bank);

  return withPlayer(game, 0, { pendingRolls: 0, ...change });
};

const outcome = (result: ReturnType<typeof moveAction>) => {
  if (!result.ok) throw new Error(result.error);
  return result;
};

/** Two own singles on one inner square, one step from the goal. */
const innerPair = (): Token[] => [
  makeToken(0, 0, "inner", GOAL_ENTRY_INDEX[0]),
  makeToken(0, 1, "inner", GOAL_ENTRY_INDEX[0]),
];

describe("merge-aware spendability", () => {
  it("keeps an even roll that merging turns into a goal move", () => {
    const game = { ...redGame(innerPair(), [2]), landedThisTurn: ["0-0"] };

    expect(legalMovesForRoll(game, 0, 0)).toEqual([]);
    expect(isRollSpendable(game, 0, 0)).toBe(true);

    const result = discardUnspendable(game, 0);
    expect(result.discardedValues).toEqual([]);
    expect(playerOf(result.game, 0).rollBank).toEqual([{ value: 2, streakMark: false }]);
  });

  it("discards the even roll when the merge window is closed", () => {
    const game = redGame(innerPair(), [2]);

    expect(mergeCandidates(game, 0)).toEqual([]);
    expect(isRollSpendable(game, 0, 0)).toBe(false);

    const result = discardUnspendable(game, 0);
    expect(result.discardedValues).toEqual([2]);
    expect(playerOf(result.game, 0).rollBank).toEqual([]);
  });

  it("never lets an odd roll merge-help", () => {
    const game = { ...redGame(innerPair(), [3]), landedThisTurn: ["0-0"] };

    expect(isRollSpendable(game, 0, 0)).toBe(false);
    expect(discardUnspendable(game, 0).discardedValues).toEqual([3]);
  });

  it("keeps a roll for a pair of singles on a safe home square", () => {
    const game = redGame(
      [
        makeToken(0, 0, "outer", HOME_OUTER_INDEX[0]),
        makeToken(0, 1, "outer", HOME_OUTER_INDEX[0]),
      ],
      [4],
    );

    expect(mergeCandidates(game, 0)).toEqual([["0-0", "0-1"]]);
    expect(isRollSpendable(game, 0, 0)).toBe(true);
    expect(discardUnspendable(game, 0).discardedValues).toEqual([]);
  });
});

describe("mergeCandidates", () => {
  it("lists mergeable pairs only and ignores paired or goal tokens", () => {
    const game = redGame(
      [
        makeToken(0, 0, "outer", HOME_OUTER_INDEX[0]),
        makeToken(0, 1, "outer", HOME_OUTER_INDEX[0]),
        makeToken(0, 2, "outer", 2, "0-2+0-3"),
        makeToken(0, 3, "outer", 2, "0-2+0-3"),
      ],
      [1],
    );

    expect(mergeCandidates(game, 0)).toEqual([["0-0", "0-1"]]);

    const goals = redGame([makeToken(0, 0, "goal", 0), makeToken(0, 1, "goal", 1)], [1]);
    expect(mergeCandidates(goals, 0)).toEqual([]);

    const offSafe = redGame([makeToken(0, 0, "outer", 1), makeToken(0, 1, "outer", 1)], [1]);
    expect(mergeCandidates(offSafe, 0)).toEqual([]);
    expect(mergeCandidates({ ...offSafe, landedThisTurn: ["0-1"] }, 0)).toEqual([["0-0", "0-1"]]);
  });

  it("never mutates the game", () => {
    const game = redGame(innerPair(), [2]);
    const before = structuredClone(game);

    mergeCandidates(game, 0);
    isRollSpendable(game, 0, 0);
    discardUnspendable(game, 0);

    expect(game).toEqual(before);
  });
});

describe("home-square normalisation", () => {
  it("stores a lap back home in the home zone and merges with a token still at home", () => {
    const game = redGame(
      [
        makeToken(0, 0, "outer", 15),
        makeToken(0, 1, "home", HOME_OUTER_INDEX[0]),
        makeToken(0, 2, "goal", 0),
        makeToken(0, 3, "goal", 1),
      ],
      [1, 2],
    );

    const moved = outcome(moveAction(game, 0, { bankIndex: 0, tokenIds: ["0-0"] }));

    expect(playerOf(moved.game, 0).tokens[0]).toMatchObject({
      zone: "home",
      pos: HOME_OUTER_INDEX[0],
      unitId: null,
    });

    const merged = outcome(mergeAction(moved.game, 0, ["0-0", "0-1"]));
    expect(playerOf(merged.game, 0).tokens[0].unitId).toBe("0-0+0-1");
    expect(playerOf(merged.game, 0).tokens[1].unitId).toBe("0-0+0-1");
  });

  it("keeps a token on another seat's home square on the outer ring", () => {
    const game = redGame(
      [
        makeToken(0, 0, "outer", 11),
        makeToken(0, 1, "goal", 0),
        makeToken(0, 2, "goal", 1),
        makeToken(0, 3, "goal", 2),
      ],
      [1],
    );

    const moved = outcome(moveAction(game, 0, { bankIndex: 0, tokenIds: ["0-0"] }));

    expect(playerOf(moved.game, 0).tokens[0]).toMatchObject({
      zone: "outer",
      pos: HOME_OUTER_INDEX[1],
    });
  });
});
