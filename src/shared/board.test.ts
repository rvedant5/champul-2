import { describe, expect, it } from "vitest";

import {
  GOAL,
  GOAL_ENTRY_INDEX,
  HOME_OUTER_INDEX,
  INNER_ENTRY_INDEX,
  INNER_RING,
  OUTER_RING,
  distanceToGoal,
  innerCoord,
  isSafeCoord,
  outerCoord,
} from "./board";
import type { Coord, Seat } from "./types";

const SEATS: readonly Seat[] = [0, 1, 2, 3];

const coordKey = (coord: Coord): string => `${coord[0]},${coord[1]}`;

const uniqueCoords = (coords: readonly Coord[]): Set<string> => new Set(coords.map(coordKey));

describe("outer ring", () => {
  it("has 16 unique squares, all on the 5x5 border", () => {
    expect(OUTER_RING).toHaveLength(16);
    expect(uniqueCoords(OUTER_RING).size).toBe(16);

    for (const [row, col] of OUTER_RING) {
      const onBorder = row === 0 || row === 4 || col === 0 || col === 4;
      expect(onBorder).toBe(true);
    }
  });

  it("wraps with modulo, also for negative indices", () => {
    expect(outerCoord(0)).toEqual([0, 2]);
    expect(outerCoord(16)).toEqual(outerCoord(0));
    expect(outerCoord(-1)).toEqual(outerCoord(15));
    expect(outerCoord(17)).toEqual(outerCoord(1));
  });
});

describe("inner ring", () => {
  it("has 8 unique squares, all inside the 3x3 ring", () => {
    expect(INNER_RING).toHaveLength(8);
    expect(uniqueCoords(INNER_RING).size).toBe(8);

    for (const coord of INNER_RING) {
      const [row, col] = coord;
      expect(row >= 1 && row <= 3).toBe(true);
      expect(col >= 1 && col <= 3).toBe(true);
      expect(coord).not.toEqual(GOAL);
    }
  });

  it("wraps with modulo, also for negative indices", () => {
    expect(innerCoord(0)).toEqual([1, 1]);
    expect(innerCoord(8)).toEqual(innerCoord(0));
    expect(innerCoord(-1)).toEqual(innerCoord(7));
  });
});

describe("goal", () => {
  it("is the centre square", () => {
    expect(GOAL).toEqual([2, 2]);
  });
});

describe("home squares and safety", () => {
  it("puts every seat's home on its HOME_OUTER_INDEX square", () => {
    const homes = HOME_OUTER_INDEX.map((index) => outerCoord(index));
    expect(homes).toEqual([
      [0, 2],
      [2, 4],
      [4, 2],
      [2, 0],
    ]);

    for (const seat of SEATS) {
      expect(isSafeCoord(outerCoord(HOME_OUTER_INDEX[seat]))).toBe(true);
    }
  });

  it("treats only the four home squares as safe", () => {
    const safeCoords = [...OUTER_RING, ...INNER_RING].filter(isSafeCoord);
    expect(safeCoords).toHaveLength(4);
    expect(isSafeCoord(GOAL)).toBe(false);
    expect(isSafeCoord([1, 1])).toBe(false);
  });
});

describe("inner journey", () => {
  it("gives every seat 8 steps from its inner entry to the goal", () => {
    for (const seat of SEATS) {
      expect(distanceToGoal(seat, INNER_ENTRY_INDEX[seat])).toBe(8);
      expect(innerCoord(GOAL_ENTRY_INDEX[seat])).toBeDefined();
      expect(uniqueCoords(INNER_RING)).toContain(coordKey(innerCoord(GOAL_ENTRY_INDEX[seat])));
      expect(distanceToGoal(seat, GOAL_ENTRY_INDEX[seat])).toBe(1);
    }
  });
});
