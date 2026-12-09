import { describe, expect, it } from "vitest";

import type { Player, Seat } from "../types";
import { JOIN_SEAT_ORDER, TURN_ORDER, nextFreeSeat, nextHost, pickHost } from "./seats";

const player = (seat: Seat, joinIndex: number, connected = true): Player => ({
  seat,
  joinIndex,
  tokens: [],
  pendingRolls: 0,
  rollBank: [],
  bonusStreak: 0,
  unlockedGate: false,
  place: null,
  connected,
  removed: false,
});

describe("seat order", () => {
  it("joins in the order Red, Yellow, Blue, Green", () => {
    expect(JOIN_SEAT_ORDER).toEqual([0, 2, 1, 3]);
  });

  it("moves anti-clockwise by seat: Red, Green, Yellow, Blue", () => {
    expect(TURN_ORDER).toEqual([0, 3, 2, 1]);
  });
});

describe("nextFreeSeat", () => {
  it("fills seats 0, 2, 1, 3 and then reports a full room", () => {
    expect(nextFreeSeat([])).toBe(0);
    expect(nextFreeSeat([0])).toBe(2);
    expect(nextFreeSeat([0, 2])).toBe(1);
    expect(nextFreeSeat([0, 2, 1])).toBe(3);
    expect(nextFreeSeat([0, 2, 1, 3])).toBeNull();
  });

  it("sends two players to opposite seats", () => {
    const first = nextFreeSeat([]);
    if (first === null) throw new Error("An empty room must have a free seat.");
    const second = nextFreeSeat([first]);
    expect([first, second]).toEqual([0, 2]);
  });
});

describe("pickHost", () => {
  it("is the connected player who joined earliest", () => {
    const players = [player(0, 0), player(2, 1), player(1, 2)];

    expect(pickHost(players)).toBe(0);
    expect(pickHost([player(0, 0, false), player(2, 1), player(1, 2)])).toBe(2);
    expect(pickHost([player(0, 0, false), player(2, 1, false)])).toBeNull();
  });
});

describe("nextHost", () => {
  it("hands the duty to the next connected player in join order", () => {
    const players = [player(0, 0, false), player(1, 1), player(2, 2)];

    expect(nextHost(players, 0)).toBe(1);
    expect(nextHost([player(0, 0, false), player(1, 1, false), player(2, 2)], 1)).toBe(2);
  });

  it("does not give the duty back to a returning old host", () => {
    const players = [player(0, 0), player(1, 1, false), player(2, 2)];

    expect(nextHost(players, 2)).toBe(2);
    expect(nextHost(players, 0)).toBe(0);
  });

  it("wraps to the earliest connected player and handles an empty room", () => {
    expect(nextHost([player(0, 0), player(1, 1), player(2, 2, false)], 2)).toBe(0);
    expect(nextHost([player(0, 0, false)], 0)).toBeNull();
  });
});
