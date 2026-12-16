import { describe, expect, it } from "vitest";

import { HOME_OUTER_INDEX } from "../board";
import type { Game, Player, Seat, Token, Zone } from "../types";
import { declineMergeAction, hasPendingMerge, mergeAction, splitAction, splitCandidates } from "./doubles";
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

const playerOf = (game: Game, seat: Seat): Player => {
  const player = game.players.find((candidate) => candidate.seat === seat);
  if (player === undefined) throw new Error(`Seat ${seat} is not playing.`);
  return player;
};

/** Two seats, cleared rolls, red's board replaced by `tokens`. */
const baseGame = (): Game => {
  const game = started([0, 1]);

  return {
    ...game,
    players: game.players.map((player) => ({ ...player, pendingRolls: 0, rollBank: [] })),
  };
};

const redGame = (tokens: Token[], change: Partial<Player> = {}): Game =>
  withPlayer(withTokens(baseGame(), 0, tokens), 0, change);

const pairAt = (zone: Zone, pos: number, unit = "0-0+0-1"): Token[] => [
  makeToken(0, 0, zone, pos, unit),
  makeToken(0, 1, zone, pos, unit),
];

const blueDoubleAt = (pos: number, unit = "1-0+1-1"): Token[] => [
  makeToken(1, 0, "outer", pos, unit),
  makeToken(1, 1, "outer", pos, unit),
];

const outcome = (result: ReturnType<typeof mergeAction>) => {
  if (!result.ok) throw new Error(result.error);
  return result;
};

const unitIds = (game: Game, seat: Seat): Array<string | null> =>
  playerOf(game, seat).tokens.map((token) => token.unitId);

describe("mergeAction on a home square", () => {
  it("merges without a landed roll and keeps the turn", () => {
    const game = redGame([
      makeToken(0, 0, "home", HOME_OUTER_INDEX[0]),
      makeToken(0, 1, "home", HOME_OUTER_INDEX[0]),
      makeToken(0, 2, "goal", 0),
      makeToken(0, 3, "goal", 1),
    ]);

    const result = outcome(mergeAction(game, 0, ["0-0", "0-1"]));

    expect(unitIds(result.game, 0)).toEqual(["0-0+0-1", "0-0+0-1", null, null]);
    expect(result.game.turn).toBe(0);
    expect(result.events).toEqual([
      { type: "merge", seat: 0, tokenIds: ["0-0", "0-1"], unitId: "0-0+0-1" },
    ]);
  });

  it("never captures an opposing double on a safe square", () => {
    let game = redGame([
      makeToken(0, 0, "outer", HOME_OUTER_INDEX[0]),
      makeToken(0, 1, "outer", HOME_OUTER_INDEX[0]),
    ]);
    game = withTokens(game, 1, blueDoubleAt(HOME_OUTER_INDEX[0]));

    const result = outcome(mergeAction(game, 0, ["0-0", "0-1"]));

    expect(unitIds(result.game, 0).slice(0, 2)).toEqual(["0-0+0-1", "0-0+0-1"]);
    expect(playerOf(result.game, 1).tokens[0]).toMatchObject({ zone: "outer", unitId: "1-0+1-1" });
    expect(playerOf(result.game, 0).pendingRolls).toBe(0);
    expect(playerOf(result.game, 0).unlockedGate).toBe(false);
    expect(result.events.map((event) => event.type)).toEqual(["merge"]);
  });
});

describe("mergeAction off a home square", () => {
  it("refuses without a landed token and allows it after one landed", () => {
    const game = redGame([
      makeToken(0, 0, "outer", 1),
      makeToken(0, 1, "outer", 1),
    ]);

    const refused = mergeAction(game, 0, ["0-0", "0-1"]);
    expect(refused.ok).toBe(false);
    if (!refused.ok) expect(refused.error).toMatch(/merge window/);
    expect(hasPendingMerge(game, 0)).toBe(false);

    const landed = { ...game, landedThisTurn: ["0-1"] };
    const result = outcome(mergeAction(landed, 0, ["0-0", "0-1"]));

    expect(unitIds(result.game, 0)).toEqual(["0-0+0-1", "0-0+0-1"]);
  });

  it("leaves a third single on the square unpaired", () => {
    const game = {
      ...redGame([
        makeToken(0, 0, "outer", 1),
        makeToken(0, 1, "outer", 1),
        makeToken(0, 2, "outer", 1),
      ]),
      landedThisTurn: ["0-0"],
    };

    const result = outcome(mergeAction(game, 0, ["0-0", "0-1"]));

    expect(unitIds(result.game, 0)).toEqual(["0-0+0-1", "0-0+0-1", null]);
  });

  it("cuts an opposing double and rewards the merge", () => {
    let game = redGame([
      makeToken(0, 0, "outer", 1),
      makeToken(0, 1, "outer", 1),
      makeToken(0, 2, "goal", 0),
      makeToken(0, 3, "goal", 1),
    ]);
    game = withTokens(game, 1, blueDoubleAt(1));
    game = { ...game, landedThisTurn: ["0-0"] };

    const result = outcome(mergeAction(game, 0, ["0-0", "0-1"]));

    expect(playerOf(result.game, 1).tokens[0]).toMatchObject({
      zone: "home",
      pos: HOME_OUTER_INDEX[1],
      unitId: null,
    });
    expect(playerOf(result.game, 1).tokens[1]).toMatchObject({ zone: "home", unitId: null });
    expect(playerOf(result.game, 0).pendingRolls).toBe(1);
    expect(playerOf(result.game, 0).unlockedGate).toBe(true);
    expect(result.events.map((event) => event.type)).toEqual(["merge", "capture"]);
  });

  it("does not cut a lone opposing single", () => {
    let game = redGame([
      makeToken(0, 0, "outer", 1),
      makeToken(0, 1, "outer", 1),
    ]);
    game = withTokens(game, 1, [makeToken(1, 0, "outer", 1)]);
    game = { ...game, landedThisTurn: ["0-0"] };

    const result = outcome(mergeAction(game, 0, ["0-0", "0-1"]));

    expect(playerOf(result.game, 1).tokens[0]).toMatchObject({ zone: "outer", pos: 1 });
    expect(playerOf(result.game, 0).unlockedGate).toBe(false);
    expect(result.events.some((event) => event.type === "capture")).toBe(false);
  });
});

describe("splitAction", () => {
  it("splits a double on a safe home square for free", () => {
    const game = redGame(pairAt("outer", HOME_OUTER_INDEX[0]));

    const result = outcome(splitAction(game, 0, ["0-0", "0-1"]));

    expect(unitIds(result.game, 0)).toEqual([null, null]);
    expect(result.game.turn).toBe(0);
    expect(result.events).toEqual([
      { type: "split", seat: 0, tokenIds: ["0-0", "0-1"], auto: false },
    ]);
  });

  it("refuses a split off a safe home square or on a non-double", () => {
    const offHome = redGame(pairAt("outer", 1));
    const refused = splitAction(offHome, 0, ["0-0", "0-1"]);
    expect(refused.ok).toBe(false);
    if (!refused.ok) expect(refused.error).toMatch(/safe home square/);

    const singles = redGame([makeToken(0, 0, "outer", HOME_OUTER_INDEX[0])]);
    expect(splitAction(singles, 0, ["0-0", "0-1"]).ok).toBe(false);
  });
});

describe("splitCandidates", () => {
  it("lists doubles on own safe homes and excludes others", () => {
    let game = redGame(pairAt("outer", HOME_OUTER_INDEX[0]));
    // a double off-home (not splittable)
    game = withTokens(game, 0, [
      ...pairAt("outer", HOME_OUTER_INDEX[0], "0-0+0-1"),
      makeToken(0, 2, "outer", 1, "0-2+0-3"),
      makeToken(0, 3, "outer", 1, "0-2+0-3"),
    ]);
    // other seat double on its own home (should not appear for seat 0)
    game = withTokens(game, 1, [
      makeToken(1, 0, "outer", HOME_OUTER_INDEX[1], "1-0+1-1"),
      makeToken(1, 1, "outer", HOME_OUTER_INDEX[1], "1-0+1-1"),
    ]);

    expect(splitCandidates(game, 0)).toEqual([["0-0", "0-1"]]);
    expect(splitCandidates(game, 1)).toEqual([["1-0", "1-1"]]);
  });

  it("returns empty when not playing or no splittable double", () => {
    const lobby = createGame("TEST");
    expect(splitCandidates(lobby, 0)).toEqual([]);
    const noDouble = redGame([makeToken(0, 0, "outer", 1)]);
    expect(splitCandidates(noDouble, 0)).toEqual([]);
  });
});

describe("merge window", () => {
  it("reports a pending merge only while a landed single has a partner", () => {
    const window = {
      ...redGame([makeToken(0, 0, "outer", 1), makeToken(0, 1, "outer", 1)]),
      landedThisTurn: ["0-0"],
    };
    expect(hasPendingMerge(window, 0)).toBe(true);

    const noPartner = {
      ...redGame([makeToken(0, 0, "outer", 1), makeToken(0, 1, "outer", 2)]),
      landedThisTurn: ["0-0"],
    };
    expect(hasPendingMerge(noPartner, 0)).toBe(false);
  });

  it("decline closes the window and settles the turn", () => {
    const window = {
      ...redGame([makeToken(0, 0, "outer", 1), makeToken(0, 1, "outer", 1)]),
      landedThisTurn: ["0-0"],
    };

    const result = outcome(declineMergeAction(window, 0));

    expect(result.game.landedThisTurn).toEqual([]);
    expect(result.game.turn).toBe(1);
    expect(playerOf(result.game, 1).pendingRolls).toBe(1);
    expect(mergeAction(result.game, 0, ["0-0", "0-1"]).ok).toBe(false);
  });

  it("decline keeps the turn while rolls are still pending", () => {
    const window = {
      ...redGame([makeToken(0, 0, "outer", 1), makeToken(0, 1, "outer", 1)], {
        pendingRolls: 1,
      }),
      landedThisTurn: ["0-0", "0-1"],
    };

    const result = outcome(declineMergeAction(window, 0));

    expect(result.game.landedThisTurn).toEqual([]);
    expect(result.game.turn).toBe(0);
    expect(mergeAction(result.game, 0, ["0-0", "0-1"]).ok).toBe(false);
  });
});

describe("guards and purity", () => {
  it("rejects another seat, a finished player and bad token sets", () => {
    const game = redGame([
      makeToken(0, 0, "home", HOME_OUTER_INDEX[0]),
      makeToken(0, 1, "home", HOME_OUTER_INDEX[0]),
    ]);

    expect(mergeAction(game, 1, ["0-0", "0-1"]).ok).toBe(false);
    expect(mergeAction(withPlayer(game, 0, { place: 1 }), 0, ["0-0", "0-1"]).ok).toBe(false);
    expect(mergeAction(game, 0, ["0-0"]).ok).toBe(false);
    expect(mergeAction(game, 0, ["0-0", "0-0"]).ok).toBe(false);
    expect(mergeAction(game, 0, ["0-0", "9-9"]).ok).toBe(false);
  });

  it("never mutates the input game", () => {
    let game = redGame(
      [makeToken(0, 0, "outer", 1), makeToken(0, 1, "outer", 1)],
      { pendingRolls: 1 },
    );
    game = { ...game, landedThisTurn: ["0-0"] };
    const before = structuredClone(game);

    mergeAction(game, 0, ["0-0", "0-1"]);
    splitAction(game, 0, ["0-0", "0-1"]);
    declineMergeAction(game, 0);

    expect(game).toEqual(before);
  });
});
