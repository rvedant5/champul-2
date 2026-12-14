import { describe, expect, it } from "vitest";

import { HOME_OUTER_INDEX } from "../board";
import type { Game, Player, Seat, Token, Zone } from "../types";
import { moveAction } from "./actions";
import { declineMergeAction, mergeAction } from "./doubles";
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

/** Two players with cleared rolls and red ready to move by `bank`. */
const redGame = (tokens: Token[], bank: number[]): Game => {
  const base = started([0, 1]);

  return withBank(
    withTokens(
      {
        ...base,
        players: base.players.map((player) => ({ ...player, pendingRolls: 0, rollBank: [] })),
      },
      0,
      tokens,
    ),
    0,
    bank,
  );
};

const outcome = (result: ReturnType<typeof moveAction>) => {
  if (!result.ok) throw new Error(result.error);
  return result;
};

const redBoard = (first: Token, partnerPos = 1): Token[] => [
  first,
  makeToken(0, 1, "outer", partnerPos),
  makeToken(0, 2, "goal", 0),
  makeToken(0, 3, "goal", 1),
];

describe("auto-split while moving", () => {
  it("splits a double that lands on a safe home square", () => {
    const unit = "0-0+0-1";
    const game = redGame(
      [
        makeToken(0, 0, "home", HOME_OUTER_INDEX[0], unit),
        makeToken(0, 1, "home", HOME_OUTER_INDEX[0], unit),
      ],
      [8],
    );

    const result = outcome(moveAction(game, 0, { bankIndex: 0, tokenIds: ["0-0", "0-1"] }));

    expect(playerOf(result.game, 0).tokens[0]).toMatchObject({ zone: "outer", pos: 4, unitId: null });
    expect(playerOf(result.game, 0).tokens[1]).toMatchObject({ zone: "outer", pos: 4, unitId: null });
    expect(result.events.map((event) => event.type)).toEqual(["move", "split", "turn"]);
    expect(result.events.find((event) => event.type === "split")).toMatchObject({
      type: "split",
      seat: 0,
      tokenIds: ["0-0", "0-1"],
      auto: true,
    });
  });

  it("keeps a double on a normal square and moves only on even rolls", () => {
    const unit = "0-0+0-1";
    const game = redGame(
      [
        makeToken(0, 0, "outer", 1, unit),
        makeToken(0, 1, "outer", 1, unit),
        makeToken(0, 2, "goal", 0),
        makeToken(0, 3, "goal", 1),
      ],
      [3],
    );

    expect(moveAction(game, 0, { bankIndex: 0, tokenIds: ["0-0", "0-1"] }).ok).toBe(false);

    const even = withBank(game, 0, [2]);
    const result = outcome(moveAction(even, 0, { bankIndex: 0, tokenIds: ["0-0", "0-1"] }));

    expect(playerOf(result.game, 0).tokens[0]).toMatchObject({ zone: "outer", pos: 2, unitId: unit });
    expect(result.events.some((event) => event.type === "split")).toBe(false);
  });
});

describe("merge window during play", () => {
  it("holds the turn when a single lands on a friendly single", () => {
    const game = redGame(redBoard(makeToken(0, 0, "outer", 0)), [1]);

    const result = outcome(moveAction(game, 0, { bankIndex: 0, tokenIds: ["0-0"] }));

    expect(result.game.landedThisTurn).toEqual(["0-0"]);
    expect(result.game.turn).toBe(0);
    expect(result.events.map((event) => event.type)).toEqual(["move"]);
  });

  it("closes the window with a merge and then advances the turn", () => {
    const game = redGame(redBoard(makeToken(0, 0, "outer", 0)), [1]);
    const moved = outcome(moveAction(game, 0, { bankIndex: 0, tokenIds: ["0-0"] }));

    const merged = outcome(mergeAction(moved.game, 0, ["0-0", "0-1"]));

    expect(playerOf(merged.game, 0).tokens[0].unitId).toBe("0-0+0-1");
    expect(merged.game.landedThisTurn).toEqual([]);
    expect(merged.game.turn).toBe(1);
    expect(merged.events.map((event) => event.type)).toEqual(["merge", "turn"]);
  });

  it("closes the window with a decline and then advances the turn", () => {
    const game = redGame(redBoard(makeToken(0, 0, "outer", 0)), [1]);
    const moved = outcome(moveAction(game, 0, { bankIndex: 0, tokenIds: ["0-0"] }));

    const declined = outcome(declineMergeAction(moved.game, 0));

    expect(declined.game.landedThisTurn).toEqual([]);
    expect(declined.game.turn).toBe(1);
    expect(playerOf(declined.game, 1).pendingRolls).toBe(1);
  });

  it("does not open a window when the landing square is a home", () => {
    const game = redGame(redBoard(makeToken(0, 0, "outer", 15), HOME_OUTER_INDEX[0]), [1]);

    const result = outcome(moveAction(game, 0, { bankIndex: 0, tokenIds: ["0-0"] }));

    expect(result.game.landedThisTurn).toEqual([]);
    expect(result.game.turn).toBe(1);
  });
});
