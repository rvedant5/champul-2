import { describe, expect, it } from "vitest";
import { GOAL, HOME_OUTER_INDEX, outerCoord } from "../../shared/board";
import type { PublicPlayer, PublicState } from "../../shared/room/protocol";
import type { Seat, Token, Zone } from "../../shared/types";
import { viewTurns } from "./rotate";
import { boardUnits, placeUnits } from "./units";

const player = (seat: Seat): PublicPlayer => ({
  seat,
  name: `P${seat}`,
  away: false,
  unlockedGate: false,
  rollBank: [],
  pendingRolls: 0,
  place: null,
  removed: false,
});

function state(tokens: Token[], over: Partial<PublicState> = {}): PublicState {
  return {
    code: "ABCD",
    phase: "playing",
    players: [player(0), player(1), player(2), player(3)],
    spectators: [],
    tokens,
    landedThisTurn: [],
    turn: null,
    hostSeat: 0,
    lastRoll: null,
    places: [],
    removePrompt: null,
    legal: null,
    ...over,
  };
}

const token = (id: string, seat: Seat, zone: Zone, pos: number, unitId: string | null = null): Token =>
  ({ id, seat, zone, pos, unitId });

describe("board units", () => {
  it("makes one single unit at a home square", () => {
    const units = boardUnits(state([token("0-0", 0, "home", 0)]));
    expect(units).toHaveLength(1);
    expect(units[0]).toMatchObject({
      key: "single:0-0",
      seat: 0,
      color: "red",
      tokenIds: ["0-0"],
      isDouble: false,
      coord: outerCoord(HOME_OUTER_INDEX[0]),
      inGoal: false,
    });
  });

  it("keeps four home tokens as four stack slots", () => {
    const tokens = [0, 1, 2, 3].map((index) => token(`0-${index}`, 0, "home", 0));
    const placed = placeUnits(boardUnits(state(tokens)), 0);
    expect(placed).toHaveLength(4);
    expect(placed.every((unit) => unit.slotCount === 4)).toBe(true);
    expect(placed.map((unit) => unit.slot)).toEqual([0, 1, 2, 3]);
  });

  it("orders two seats on one square by seat then token id", () => {
    const tokens = [token("2-0", 2, "outer", 8), token("0-1", 0, "outer", 8)];
    const placed = placeUnits(boardUnits(state(tokens)), 0);
    expect(placed.map((unit) => unit.tokenIds)).toEqual([["0-1"], ["2-0"]]);
    expect(placed.map((unit) => unit.slot)).toEqual([0, 1]);
  });

  it("counts a double as one unit with two token ids", () => {
    const tokens = [token("0-1", 0, "outer", 8, "u1"), token("0-0", 0, "outer", 8, "u1")];
    const units = boardUnits(state(tokens));
    expect(units).toHaveLength(1);
    expect(units[0]).toMatchObject({ isDouble: true, tokenIds: ["0-0", "0-1"], key: "unit:u1" });
  });

  it("marks goal tokens and skips removed tokens", () => {
    const goal = [token("0-0", 0, "goal", 0), token("1-0", 1, "goal", 0)];
    const placed = placeUnits(boardUnits(state([...goal, token("2-0", 2, "removed", 0)])), 0);
    expect(placed).toHaveLength(2);
    expect(placed.every((unit) => unit.inGoal && unit.coord[0] === GOAL[0] && unit.coord[1] === GOAL[1])).toBe(true);
    expect(placed.map((unit) => unit.seat)).toEqual([0, 1]);
  });

  it("rotates a red home token to the bottom for a seated Red viewer", () => {
    const units = boardUnits(state([token("0-0", 0, "home", 0)]));
    expect(placeUnits(units, viewTurns(0))[0].cell).toEqual([4, 2]);
  });

  it("produces identical placements for identical inputs", () => {
    const tokens = [token("1-0", 1, "outer", 8), token("2-0", 2, "outer", 8), token("0-0", 0, "goal", 0)];
    expect(placeUnits(boardUnits(state(tokens)), 1)).toEqual(placeUnits(boardUnits(state(tokens)), 1));
  });
});
