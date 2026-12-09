import { describe, expect, it } from "vitest";

import { GOAL_ENTRY_INDEX, HOME_OUTER_INDEX, INNER_ENTRY_INDEX } from "../board";
import type { Game, Player, Seat, Token, Zone } from "../types";
import { addPlayer, createGame, startGame } from "./game";
import { discardUnspendable, isRollSpendable, legalMoves, legalMovesForRoll } from "./moves";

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

const pair = (seat: Seat, zone: Zone, pos: number, unit: string): Token[] => [
  makeToken(seat, 0, zone, pos, unit),
  makeToken(seat, 1, zone, pos, unit),
];

const withTokens = (game: Game, seat: Seat, tokens: Token[]): Game => ({
  ...game,
  players: game.players.map((player) => (player.seat === seat ? { ...player, tokens } : player)),
});

const withPlayer = (game: Game, seat: Seat, change: Partial<Player>): Game => ({
  ...game,
  players: game.players.map((player) => (player.seat === seat ? { ...player, ...change } : player)),
});

const withBank = (game: Game, seat: Seat, values: number[], marks: readonly boolean[] = []): Game =>
  withPlayer(game, seat, {
    rollBank: values.map((value, index) => ({ value, streakMark: marks[index] ?? false })),
  });

/** Two players, red to move, no pending rolls, the given red board and bank. */
const redGame = (tokens: Token[], bank: number[], change: Partial<Player> = {}): Game => {
  let game = withTokens(started([0, 1]), 0, tokens);
  game = withBank(game, 0, bank);
  return withPlayer(game, 0, { pendingRolls: 0, ...change });
};

const playerOf = (game: Game, seat: Seat): Player => {
  const player = game.players.find((candidate) => candidate.seat === seat);
  if (player === undefined) throw new Error(`Seat ${seat} is not playing.`);
  return player;
};

describe("legalMovesForRoll", () => {
  it("moves a single on every roll and a double only on even rolls at half speed", () => {
    const single = redGame([makeToken(0, 0, "outer", 1)], [1, 2, 3, 4, 8]);
    expect([0, 1, 2, 3, 4].map((index) => legalMovesForRoll(single, 0, index).length)).toEqual([
      1, 1, 1, 1, 1,
    ]);
    expect([0, 1, 2, 3, 4].map((index) => legalMovesForRoll(single, 0, index)[0].to)).toEqual([
      { zone: "outer", pos: 2, loop: false },
      { zone: "outer", pos: 3, loop: false },
      { zone: "outer", pos: 4, loop: false },
      { zone: "outer", pos: 5, loop: false },
      { zone: "outer", pos: 9, loop: false },
    ]);

    const doubled = redGame(pair(0, "outer", 1, "0-unit"), [1, 2, 3, 4, 8]);
    expect(legalMovesForRoll(doubled, 0, 0)).toEqual([]);
    expect(legalMovesForRoll(doubled, 0, 2)).toEqual([]);
    expect(legalMovesForRoll(doubled, 0, 1)[0].to).toEqual({ zone: "outer", pos: 2, loop: false });
    expect(legalMovesForRoll(doubled, 0, 3)[0].to).toEqual({ zone: "outer", pos: 3, loop: false });
    expect(legalMovesForRoll(doubled, 0, 4)[0].to).toEqual({ zone: "outer", pos: 5, loop: false });
  });

  it("refuses an overshoot for a non-last unit but loops for the last one", () => {
    const notLast = redGame(
      [makeToken(0, 0, "inner", 5), makeToken(0, 1, "inner", 0)],
      [8],
    );
    expect(legalMovesForRoll(notLast, 0, 0)).toEqual([]);

    const last = redGame(
      [
        makeToken(0, 0, "inner", 5),
        makeToken(0, 1, "goal", 0),
        makeToken(0, 2, "goal", 1),
        makeToken(0, 3, "goal", 2),
      ],
      [8],
    );
    const moves = legalMovesForRoll(last, 0, 0);
    expect(moves).toHaveLength(1);
    expect(moves[0].to).toEqual({ zone: "inner", pos: 5, loop: true });
  });

  it("stays outer with the gate locked and enters the inner ring when unlocked", () => {
    const gateway = (HOME_OUTER_INDEX[0] + 15) % 16;
    const locked = redGame([makeToken(0, 0, "outer", gateway)], [1]);
    expect(legalMovesForRoll(locked, 0, 0)[0].to).toEqual({ zone: "outer", pos: 0, loop: false });

    const unlocked = redGame([makeToken(0, 0, "outer", gateway)], [1], { unlockedGate: true });
    expect(legalMovesForRoll(unlocked, 0, 0)[0].to).toEqual({
      zone: "inner",
      pos: INNER_ENTRY_INDEX[0],
      loop: false,
    });
  });

  it("reports a capture, a needed choice and no capture on the move", () => {
    let captured = redGame([makeToken(0, 0, "outer", 0)], [1]);
    captured = withTokens(captured, 1, [makeToken(1, 0, "outer", 1)]);
    expect(legalMovesForRoll(captured, 0, 0)[0].capture).toEqual({
      kind: "captured",
      victimIds: ["1-0"],
    });

    let plain = redGame([makeToken(0, 0, "outer", 0)], [1]);
    plain = withTokens(plain, 1, [makeToken(1, 0, "outer", 5)]);
    expect(legalMovesForRoll(plain, 0, 0)[0].capture).toEqual({ kind: "none" });

    let choice = started([0, 1, 2]);
    choice = withTokens(choice, 0, [makeToken(0, 0, "outer", 0)]);
    choice = withTokens(choice, 1, [makeToken(1, 0, "outer", 1)]);
    choice = withTokens(choice, 2, [makeToken(2, 0, "outer", 1)]);
    choice = withPlayer(withBank(choice, 0, [1]), 0, { pendingRolls: 0 });
    expect(legalMovesForRoll(choice, 0, 0)[0].capture).toEqual({
      kind: "needs_choice",
      seats: [1, 2],
    });
  });
});

describe("goal entry restriction", () => {
  it("blocks goal entry while rolls are pending", () => {
    const game = redGame(
      [
        makeToken(0, 0, "inner", INNER_ENTRY_INDEX[0]),
        makeToken(0, 1, "goal", 0),
        makeToken(0, 2, "goal", 1),
        makeToken(0, 3, "goal", 2),
      ],
      [8],
      { pendingRolls: 1 },
    );

    expect(legalMovesForRoll(game, 0, 0)).toEqual([]);
  });

  it("allows goal entry when another unit can spend the leftover roll", () => {
    const game = redGame(
      [
        makeToken(0, 0, "inner", INNER_ENTRY_INDEX[0]),
        makeToken(0, 1, "outer", 0),
        makeToken(0, 2, "goal", 0),
        makeToken(0, 3, "goal", 1),
      ],
      [8, 2],
    );

    const goal = legalMovesForRoll(game, 0, 0).find((move) => move.tokenIds[0] === "0-0");
    expect(goal?.entersGoal).toBe(true);
    expect(goal?.to).toEqual({ zone: "goal", pos: 0, loop: false });
  });

  it("blocks goal entry when only the entering unit could spend the leftover", () => {
    const game = redGame(
      [
        makeToken(0, 0, "inner", 6),
        makeToken(0, 1, "goal", 0),
        makeToken(0, 2, "goal", 1),
        makeToken(0, 3, "goal", 2),
      ],
      [4, 8],
    );

    expect(legalMovesForRoll(game, 0, 0)).toEqual([]);
    expect(legalMovesForRoll(game, 0, 1)[0].to).toEqual({ zone: "inner", pos: 6, loop: true });
  });
});

describe("discardUnspendable", () => {
  const stuck = (): Token[] => [
    makeToken(0, 0, "inner", GOAL_ENTRY_INDEX[0]),
    makeToken(0, 1, "inner", (GOAL_ENTRY_INDEX[0] + 7) % 8),
    makeToken(0, 2, "goal", 0),
    makeToken(0, 3, "goal", 1),
  ];

  it("detects and removes a roll nobody can spend only without pending rolls", () => {
    const game = redGame(stuck(), [3]);
    expect(isRollSpendable(game, 0, 0)).toBe(false);

    const result = discardUnspendable(game, 0);
    expect(result.discardedValues).toEqual([3]);
    expect(playerOf(result.game, 0).rollBank).toEqual([]);
    expect(playerOf(result.game, 0).bonusStreak).toBe(0);

    const pending = redGame(stuck(), [3], { pendingRolls: 1 });
    const kept = discardUnspendable(pending, 0);
    expect(kept.discardedValues).toEqual([]);
    expect(playerOf(kept.game, 0).rollBank).toEqual([{ value: 3, streakMark: false }]);
  });

  it("clears streak marks and resets the bonus streak when discarding", () => {
    const game = withBank(redGame(stuck(), []), 0, [1, 3], [true, false]);
    const withStreak = withPlayer(game, 0, { bonusStreak: 2 });

    const result = discardUnspendable(withStreak, 0);
    expect(result.discardedValues).toEqual([3]);
    expect(playerOf(result.game, 0).rollBank).toEqual([{ value: 1, streakMark: false }]);
    expect(playerOf(result.game, 0).bonusStreak).toBe(0);
  });
});

describe("guards and purity", () => {
  it("returns no moves outside the seat's playing phase or for a finished player", () => {
    const game = redGame([makeToken(0, 0, "outer", 1)], [1]);

    expect(legalMovesForRoll(createGame("TEST"), 0, 0)).toEqual([]);
    expect(legalMovesForRoll(game, 0, 1)).toEqual([]);
    expect(legalMovesForRoll(started([0, 1], 1), 0, 0)).toEqual([]);
    expect(legalMovesForRoll(withPlayer(game, 0, { place: 1 }), 0, 0)).toEqual([]);
    expect(legalMovesForRoll(withPlayer(game, 0, { removed: true }), 0, 0)).toEqual([]);
    expect(legalMoves(game, 0)).toHaveLength(1);
  });

  it("never mutates the game", () => {
    const game = redGame([makeToken(0, 0, "outer", 0)], [1, 3]);
    const before = structuredClone(game);

    legalMoves(game, 0);
    isRollSpendable(game, 0, 0);
    discardUnspendable(game, 0);

    expect(game).toEqual(before);
  });
});
