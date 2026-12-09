import { describe, expect, it } from "vitest";

import { cowrieValue, rollShells, type RandomBits } from "./dice";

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

describe("cowrie values", () => {
  it("maps mouths-up counts to the canonical values", () => {
    expect([0, 1, 2, 3, 4].map((mouthsUp) => cowrieValue(mouthsUp))).toEqual([8, 1, 2, 3, 4]);
  });
});

describe("rollShells", () => {
  it("reads four mouths up as a bonus 4", () => {
    const roll = rollShells(fixedShells(true, true, true, true), 7);

    expect(roll).toEqual({
      shells: [true, true, true, true],
      up: 4,
      value: 4,
      bonus: true,
      seq: 7,
    });
  });

  it("reads no mouths up as a bonus 8", () => {
    const roll = rollShells(fixedShells(false, false, false, false), 8);

    expect(roll).toEqual({
      shells: [false, false, false, false],
      up: 0,
      value: 8,
      bonus: true,
      seq: 8,
    });
  });

  it("grants no bonus for one mouth up", () => {
    const roll = rollShells(fixedShells(true, false, false, false), 1);

    expect(roll.up).toBe(1);
    expect(roll.value).toBe(1);
    expect(roll.bonus).toBe(false);
  });

  it("grants no bonus for two mouths up", () => {
    const roll = rollShells(fixedShells(true, true, false, false), 2);

    expect(roll.up).toBe(2);
    expect(roll.value).toBe(2);
    expect(roll.bonus).toBe(false);
  });

  it("grants no bonus for three mouths up", () => {
    const roll = rollShells(fixedShells(true, true, true, false), 3);

    expect(roll.up).toBe(3);
    expect(roll.value).toBe(3);
    expect(roll.bonus).toBe(false);
  });
});
