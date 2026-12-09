import { describe, expect, it } from "vitest";

import { GOAL, HOME_OUTER_INDEX, outerCoord } from "../board";
import type { Game, Player, Seat, Token, Zone } from "../types";
import { addPlayer, createGame, startGame } from "./game";
import { applyCapture, resolveCapture, type Mover } from "./capture";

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

const pair = (seat: Seat, zone: Zone, pos: number, unit = `${seat}-unit`): Token[] => [
  makeToken(seat, 0, zone, pos, unit),
  makeToken(seat, 1, zone, pos, unit),
];

const withTokens = (game: Game, seat: Seat, tokens: Token[]): Game => ({
  ...game,
  players: game.players.map((player) => (player.seat === seat ? { ...player, tokens } : player)),
});

const update = (game: Game, seat: Seat, change: (player: Player) => Player): Game => ({
  ...game,
  players: game.players.map((player) => (player.seat === seat ? change(player) : player)),
});

const playerOf = (game: Game, seat: Seat): Player => {
  const player = game.players.find((candidate) => candidate.seat === seat);
  if (player === undefined) throw new Error(`Seat ${seat} is not playing.`);
  return player;
};

describe("safe squares and goal", () => {
  it("never captures on any of the four home squares", () => {
    const base = started([0, 1]);

    for (const seat of SEATS) {
      const game = withTokens(base, 1, [makeToken(1, 0, "outer", HOME_OUTER_INDEX[seat])]);
      const destination = outerCoord(HOME_OUTER_INDEX[seat]);

      expect(resolveCapture(game, { seat: 0, tokenIds: ["0-0"] }, destination)).toEqual({
        kind: "none",
      });
    }
  });

  it("never captures on the goal", () => {
    const game = withTokens(started([0, 1]), 1, [makeToken(1, 0, "goal", 0)]);

    expect(resolveCapture(game, { seat: 0, tokenIds: ["0-0"] }, GOAL)).toEqual({ kind: "none" });
  });
});

describe("single mover", () => {
  it("never captures tokens of its own seat", () => {
    const game = withTokens(started([0, 1]), 0, [
      makeToken(0, 0, "outer", 0),
      makeToken(0, 1, "outer", 1),
    ]);

    expect(resolveCapture(game, { seat: 0, tokenIds: ["0-0"] }, outerCoord(1))).toEqual({
      kind: "none",
    });
  });

  it("cannot cut a double", () => {
    const game = withTokens(started([0, 1]), 0, pair(0, "outer", 1));

    expect(resolveCapture(game, { seat: 1, tokenIds: ["1-0"] }, outerCoord(1))).toEqual({
      kind: "none",
    });
  });

  it("is blocked by a spare single standing with a double", () => {
    const game = withTokens(started([0, 1]), 0, [
      ...pair(0, "outer", 1),
      makeToken(0, 2, "outer", 1),
    ]);

    expect(resolveCapture(game, { seat: 1, tokenIds: ["1-0"] }, outerCoord(1))).toEqual({
      kind: "none",
    });
  });

  it("cuts the first of two singles that share the same opponent", () => {
    const game = withTokens(started([0, 1]), 0, [
      makeToken(0, 1, "outer", 1),
      makeToken(0, 0, "outer", 1),
    ]);

    expect(resolveCapture(game, { seat: 1, tokenIds: ["1-0"] }, outerCoord(1))).toEqual({
      kind: "captured",
      victimIds: ["0-0"],
    });
  });

  it("asks for a choice when two opponents share the square", () => {
    let game = started([0, 1, 2]);
    game = withTokens(game, 0, [makeToken(0, 0, "outer", 0)]);
    game = withTokens(game, 1, [makeToken(1, 0, "outer", 1)]);
    game = withTokens(game, 2, [makeToken(2, 0, "outer", 1)]);

    const mover: Mover = { seat: 0, tokenIds: ["0-0"] };
    const destination = outerCoord(1);

    expect(resolveCapture(game, mover, destination)).toEqual({
      kind: "needs_choice",
      seats: [1, 2],
    });
    expect(resolveCapture(game, mover, destination, 2)).toEqual({
      kind: "captured",
      victimIds: ["2-0"],
    });
    expect(resolveCapture(game, mover, destination, 3)).toEqual({
      kind: "needs_choice",
      seats: [1, 2],
    });
    expect(resolveCapture(game, mover, destination, 0)).toEqual({
      kind: "needs_choice",
      seats: [1, 2],
    });
  });
});

describe("double mover", () => {
  const mover: Mover = { seat: 1, tokenIds: ["1-0", "1-1"] };

  it("does not cut a lone opponent single", () => {
    const game = withTokens(started([0, 1]), 0, [makeToken(0, 0, "outer", 1)]);

    expect(resolveCapture(game, mover, outerCoord(1))).toEqual({ kind: "none" });
  });

  it("does not cut two opponent singles", () => {
    const game = withTokens(started([0, 1]), 0, [
      makeToken(0, 0, "outer", 1),
      makeToken(0, 1, "outer", 1),
    ]);

    expect(resolveCapture(game, mover, outerCoord(1))).toEqual({ kind: "none" });
  });

  it("cuts an opposing double, both tokens, while spare singles survive", () => {
    let game = withTokens(started([0, 1]), 0, [
      ...pair(0, "outer", 1),
      makeToken(0, 2, "outer", 1),
    ]);

    const outcome = resolveCapture(game, mover, outerCoord(1));
    expect(outcome).toEqual({ kind: "captured", victimIds: ["0-0", "0-1"] });
    if (outcome.kind !== "captured") throw new Error("Expected a capture.");

    game = applyCapture(game, mover.seat, outcome.victimIds);

    expect(playerOf(game, 0).tokens.map((token) => token.unitId)).toEqual([null, null, null]);
    expect(playerOf(game, 0).tokens[2]).toEqual(makeToken(0, 2, "outer", 1));
  });
});

describe("applyCapture", () => {
  it("sends victims home, unlocks the gate and grants one pending roll", () => {
    let game = started([0, 1]);
    game = update(game, 1, (player) => ({ ...player, pendingRolls: 1 }));
    const redPair = pair(0, "outer", 1, "0-unit");
    game = withTokens(game, 0, [...redPair, makeToken(0, 2, "outer", 1)]);

    const next = applyCapture(game, 1, ["0-0", "0-1"]);

    for (const token of playerOf(next, 0).tokens.slice(0, 2)) {
      expect(token.zone).toBe("home");
      expect(token.pos).toBe(HOME_OUTER_INDEX[0]);
      expect(token.unitId).toBeNull();
    }

    expect(playerOf(next, 1).unlockedGate).toBe(true);
    expect(playerOf(next, 1).pendingRolls).toBe(2);
    expect(next).not.toBe(game);
  });

  it("does not mutate the game it is given", () => {
    let game = started([0, 1]);
    game = update(game, 1, (player) => ({ ...player, pendingRolls: 1 }));
    const redPair = pair(0, "outer", 1, "0-unit");
    game = withTokens(game, 0, redPair);

    applyCapture(game, 1, ["0-0", "0-1"]);

    expect(playerOf(game, 0).tokens).toEqual(redPair);
    expect(playerOf(game, 1).unlockedGate).toBe(false);
    expect(playerOf(game, 1).pendingRolls).toBe(1);
  });
});
