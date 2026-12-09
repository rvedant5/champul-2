import { describe, expect, it } from "vitest";

import type { Roll } from "../types";
import { applyRoll, grantOpeningRolls, spendRoll, type BankPlayer } from "./bank";
import { rollShells, type RandomBits } from "./dice";

/** Test-only shell source: replays the given mouth-up flags. */
const fixedShells = (...mouths: boolean[]): RandomBits => {
  let index = 0;
  return {
    bit: () => {
      const mouth = mouths[index];
      index += 1;
      return mouth === undefined ? false : mouth;
    },
  };
};

type TestPlayer = BankPlayer & { seat: number };

const newPlayer = (pendingRolls: number): TestPlayer => ({
  seat: 0,
  pendingRolls,
  rollBank: [],
  bonusStreak: 0,
});

const roll8 = (): Roll => rollShells(fixedShells(false, false, false, false), 1);
const roll4 = (): Roll => rollShells(fixedShells(true, true, true, true), 1);
const roll2 = (): Roll => rollShells(fixedShells(true, true, false, false), 1);
const roll1 = (): Roll => rollShells(fixedShells(true, false, false, false), 1);
const roll3 = (): Roll => rollShells(fixedShells(true, true, true, false), 1);

const values = (player: TestPlayer): number[] => player.rollBank.map((entry) => entry.value);

/** Apply a roll that is expected to succeed. */
const apply = (player: TestPlayer, roll: Roll): TestPlayer => {
  const result = applyRoll(player, roll);
  if (!result.ok) throw new Error(result.error);
  return result.player;
};

describe("opening rolls", () => {
  it("gives every player two rolls at match start", () => {
    expect(grantOpeningRolls(newPlayer(0)).pendingRolls).toBe(2);
    expect(grantOpeningRolls(newPlayer(5)).pendingRolls).toBe(2);
    expect(grantOpeningRolls(newPlayer(0)).rollBank).toEqual([]);
  });
});

describe("applyRoll", () => {
  it("fails when there is no pending roll", () => {
    const result = applyRoll(newPlayer(0), roll1());

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/pending/);
  });

  it("consumes one pending roll and banks a non-bonus value", () => {
    const player = apply(newPlayer(3), roll2());

    expect(player.pendingRolls).toBe(2);
    expect(values(player)).toEqual([2]);
    expect(player.bonusStreak).toBe(0);
    expect(player.rollBank[0].streakMark).toBe(false);
  });

  it("grants one extra pending roll for a bonus", () => {
    const player = apply(newPlayer(1), roll4());

    expect(player.pendingRolls).toBe(1);
    expect(values(player)).toEqual([4]);
  });

  it("never mutates the player it is given", () => {
    const player = newPlayer(2);

    apply(player, roll8());

    expect(player.pendingRolls).toBe(2);
    expect(player.rollBank).toEqual([]);
    expect(player.bonusStreak).toBe(0);
  });
});

describe("three-same-bonus wipe", () => {
  it("wipes three unspent matching 8s but keeps the turn", () => {
    let player = apply(apply(newPlayer(1), roll8()), roll8());
    expect(values(player)).toEqual([8, 8]);
    expect(player.pendingRolls).toBe(1);

    const result = applyRoll(player, roll8());
    if (!result.ok) throw new Error(result.error);
    expect(result.wiped).toBe(true);

    player = result.player;
    expect(player.rollBank).toEqual([]);
    expect(player.pendingRolls).toBe(1);
    expect(player.bonusStreak).toBe(0);
  });

  it("wipes three unspent matching 4s but keeps the turn", () => {
    let player = apply(apply(newPlayer(1), roll4()), roll4());
    expect(values(player)).toEqual([4, 4]);

    player = apply(player, roll4());
    expect(player.rollBank).toEqual([]);
    expect(player.pendingRolls).toBe(1);
    expect(player.bonusStreak).toBe(0);
  });

  it("keeps mixed 8/4/8 bonus rolls", () => {
    const player = apply(apply(apply(newPlayer(1), roll8()), roll4()), roll8());

    expect(values(player)).toEqual([8, 4, 8]);
    expect(player.bonusStreak).toBe(1);
    expect(player.pendingRolls).toBe(1);
  });

  it("keeps mixed 4/4/8 bonus rolls", () => {
    const player = apply(apply(apply(newPlayer(1), roll4()), roll4()), roll8());

    expect(values(player)).toEqual([4, 4, 8]);
    expect(player.bonusStreak).toBe(1);
  });

  it("only wipes bonuses belonging to the current streak", () => {
    let player = apply(newPlayer(1), roll4());
    player = apply(player, roll1());
    expect(values(player)).toEqual([4, 1]);
    expect(player.pendingRolls).toBe(0);

    player = { ...player, pendingRolls: 3 };
    player = apply(player, roll4());
    player = apply(player, roll4());
    player = apply(player, roll4());

    expect(values(player)).toEqual([4, 1]);
    expect(player.rollBank.every((entry) => !entry.streakMark)).toBe(true);
  });

  it("keeps older unmatched rolls in the bank when a streak is wiped", () => {
    let player = apply(newPlayer(2), roll4());
    player = apply(apply(apply(player, roll8()), roll8()), roll8());

    expect(values(player)).toEqual([4]);
    expect(player.rollBank.every((entry) => !entry.streakMark)).toBe(true);
  });

  it("breaks the streak on a non-bonus roll", () => {
    let player = apply(apply(newPlayer(1), roll4()), roll4());
    expect(player.bonusStreak).toBe(2);

    player = apply(player, roll3());

    expect(player.bonusStreak).toBe(0);
    expect(player.rollBank.every((entry) => !entry.streakMark)).toBe(true);
    expect(values(player)).toEqual([4, 4, 3]);
  });
});

describe("spendRoll", () => {
  it("resets the bonus streak when a roll is spent", () => {
    let player = apply(apply(newPlayer(1), roll4()), roll4());
    expect(player.bonusStreak).toBe(2);

    const result = spendRoll(player, 0);
    if (!result.ok) throw new Error(result.error);

    player = result.player;
    expect(result.value).toBe(4);
    expect(player.bonusStreak).toBe(0);
    expect(player.pendingRolls).toBe(1);
    expect(values(player)).toEqual([4]);
    expect(player.rollBank[0].streakMark).toBe(false);
  });

  it("fails for a bank index that does not exist", () => {
    const player = apply(newPlayer(2), roll8());

    expect(spendRoll(player, 3).ok).toBe(false);
    expect(spendRoll(player, -1).ok).toBe(false);
  });
});
