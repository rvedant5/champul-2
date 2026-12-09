import { describe, expect, it } from "vitest";

import {
  GOAL,
  GOAL_ENTRY_INDEX,
  HOME_OUTER_INDEX,
  INNER_ENTRY_INDEX,
  OUTER_RING,
  distanceToGoal,
  innerCoord,
  outerCoord,
} from "../board";
import type { Coord, Seat } from "../types";
import { buildPath, computeDestination, stepsFor, type MoveInput } from "./path";

const SEATS: readonly Seat[] = [0, 1, 2, 3];
const OUTER_KEYS = new Set(OUTER_RING.map((coord) => `${coord[0]},${coord[1]}`));

const move = (
  seat: Seat,
  zone: MoveInput["zone"],
  pos: number,
  steps: number,
  gateUnlocked = false,
  isLastUnit = false,
): MoveInput => ({ seat, zone, pos, steps, gateUnlocked, isLastUnit });

const keyOf = (coord: Coord): string => `${coord[0]},${coord[1]}`;

describe("stepsFor", () => {
  it("uses the whole roll for a single", () => {
    for (const roll of [1, 2, 3, 4, 8]) {
      expect(stepsFor(roll, false)).toBe(roll);
    }
  });

  it("halves even rolls for a double and refuses odd ones", () => {
    expect(stepsFor(2, true)).toBe(1);
    expect(stepsFor(4, true)).toBe(2);
    expect(stepsFor(8, true)).toBe(4);
    expect(stepsFor(1, true)).toBeNull();
    expect(stepsFor(3, true)).toBeNull();
  });
});

describe("home", () => {
  it("moves every seat onto the outer ring at home + steps", () => {
    for (const seat of SEATS) {
      for (const steps of [1, 2, 3, 4, 8]) {
        const destination = computeDestination(
          move(seat, "home", HOME_OUTER_INDEX[seat], steps, false, true),
        );

        expect(destination).toEqual({
          zone: "outer",
          pos: (HOME_OUTER_INDEX[seat] + steps) % 16,
          loop: false,
        });
      }
    }
  });

  it("ignores the gate when leaving home", () => {
    const locked = computeDestination(move(0, "home", 0, 5));
    const unlocked = computeDestination(move(0, "home", 0, 5, true));

    expect(locked).toEqual(unlocked);
  });
});

describe("outer ring", () => {
  it("wraps around index 15 back to 0", () => {
    expect(computeDestination(move(0, "outer", 15, 8))).toEqual({ zone: "outer", pos: 7, loop: false });
    expect(computeDestination(move(2, "outer", 5, 8))).toEqual({ zone: "outer", pos: 13, loop: false });
  });

  it("never leaves the ring with the gate locked, even past its own home", () => {
    const destination = computeDestination(move(0, "outer", 9, 8));

    expect(destination).toEqual({ zone: "outer", pos: 1, loop: false });
    for (const coord of buildPath(move(0, "outer", 9, 8))) {
      expect(OUTER_KEYS.has(keyOf(coord))).toBe(true);
    }
  });

  it("enters the inner ring at the seat's entry square when the gate is unlocked", () => {
    for (const seat of SEATS) {
      const gateway = (HOME_OUTER_INDEX[seat] + 15) % 16;
      const destination = computeDestination(move(seat, "outer", gateway, 1, true));

      expect(destination).toEqual({ zone: "inner", pos: INNER_ENTRY_INDEX[seat], loop: false });
    }
  });

  it("continues along the inner ring after the gateway", () => {
    for (const seat of SEATS) {
      const gateway = (HOME_OUTER_INDEX[seat] + 15) % 16;
      const destination = computeDestination(move(seat, "outer", gateway, 2, true));

      expect(destination).toEqual({
        zone: "inner",
        pos: (INNER_ENTRY_INDEX[seat] + 1) % 8,
        loop: false,
      });
    }
  });

  it("stays on the outer ring when the gate is locked on the gateway", () => {
    const destination = computeDestination(move(0, "outer", 15, 1, false));

    expect(destination).toEqual({ zone: "outer", pos: 0, loop: false });
  });
});

describe("inner ring", () => {
  it("advances clockwise without wrapping", () => {
    expect(computeDestination(move(0, "inner", INNER_ENTRY_INDEX[0], 3))).toEqual({
      zone: "inner",
      pos: (INNER_ENTRY_INDEX[0] + 3) % 8,
      loop: false,
    });
    expect(computeDestination(move(3, "inner", 5, 2))).toEqual({ zone: "inner", pos: 7, loop: false });
  });

  it("enters the goal on an exact landing from every distance", () => {
    for (const seat of SEATS) {
      for (let distance = 1; distance <= 8; distance += 1) {
        const start = (GOAL_ENTRY_INDEX[seat] - (distance - 1) + 8) % 8;
        expect(distanceToGoal(seat, start)).toBe(distance);

        expect(computeDestination(move(seat, "inner", start, distance))).toEqual({
          zone: "goal",
          pos: 0,
          loop: false,
        });
      }
    }
  });

  it("refuses an overshoot for a unit that is not the last one", () => {
    expect(computeDestination(move(0, "inner", INNER_ENTRY_INDEX[0], 9))).toBeNull();
    expect(computeDestination(move(0, "inner", 0, 8))).toBeNull();
  });

  it("reaches the goal when the overshoot is a multiple of 8", () => {
    expect(computeDestination(move(0, "inner", INNER_ENTRY_INDEX[0], 16))).toEqual({
      zone: "goal",
      pos: 0,
      loop: false,
    });

    const start = (GOAL_ENTRY_INDEX[2] - 3 + 8) % 8;
    expect(distanceToGoal(2, start)).toBe(4);
    expect(computeDestination(move(2, "inner", start, 12))).toEqual({
      zone: "goal",
      pos: 0,
      loop: false,
    });
  });

  it("loops the inner ring for the last unit", () => {
    expect(computeDestination(move(0, "inner", INNER_ENTRY_INDEX[0], 9, false, true))).toEqual({
      zone: "inner",
      pos: (INNER_ENTRY_INDEX[0] + 9) % 8,
      loop: true,
    });

    expect(computeDestination(move(1, "inner", INNER_ENTRY_INDEX[1], 9, false, true))).toEqual({
      zone: "inner",
      pos: (INNER_ENTRY_INDEX[1] + 9) % 8,
      loop: true,
    });
  });
});

describe("buildPath", () => {
  it("starts on the home square and walks out square by square", () => {
    expect(buildPath(move(0, "home", 0, 3))).toEqual([
      [0, 2],
      [0, 1],
      [0, 0],
      [1, 0],
    ]);
  });

  it("returns start, destination and steps+1 squares for a normal move", () => {
    const cases = [move(0, "home", 0, 5), move(1, "outer", 14, 8), move(2, "inner", 3, 2)];

    for (const input of cases) {
      const path = buildPath(input);
      const destination = computeDestination(input);
      if (destination === null) throw new Error("Expected a legal move.");

      expect(path).toHaveLength(input.steps + 1);
      expect(path[0]).toEqual(
        input.zone === "inner" ? innerCoord(input.pos) : outerCoord(input.zone === "home" ? HOME_OUTER_INDEX[input.seat] : input.pos),
      );
      expect(path[path.length - 1]).toEqual(
        destination.zone === "outer" ? outerCoord(destination.pos) : innerCoord(destination.pos),
      );
    }
  });

  it("ends in the goal square on an exact landing", () => {
    const path = buildPath(move(0, "inner", INNER_ENTRY_INDEX[0], 8));

    expect(path).toHaveLength(9);
    expect(path[path.length - 1]).toEqual(GOAL);
    expect(path[path.length - 2]).toEqual(innerCoord(GOAL_ENTRY_INDEX[0]));
  });

  it("includes every looped square of a last-unit loop", () => {
    const input = move(0, "inner", INNER_ENTRY_INDEX[0], 9, false, true);
    const path = buildPath(input);

    expect(path).toHaveLength(10);
    expect(path[path.length - 1]).toEqual(innerCoord((INNER_ENTRY_INDEX[0] + 9) % 8));
    expect(path.some((coord) => keyOf(coord) === keyOf(GOAL))).toBe(false);
  });

  it("returns an empty path for an illegal move", () => {
    expect(buildPath(move(0, "inner", 0, 9))).toEqual([]);
  });
});
