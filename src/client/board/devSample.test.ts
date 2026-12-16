import { describe, expect, it } from "vitest";
import { boardUnits, placeUnits } from "./units";
import { buildDevBoardState } from "./devSample";

describe("dev board sample", () => {
  it("has no cell with more than 16 units and stable placements", () => {
    const state = buildDevBoardState();
    const placed = placeUnits(boardUnits(state), 0);
    const counts = new Map<string, number>();
    for (const unit of placed) {
      const key = `${unit.cell[0]},${unit.cell[1]}`;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    for (const count of counts.values()) {
      expect(count).toBeLessThanOrEqual(16);
    }
    expect(placeUnits(boardUnits(state), 0)).toEqual(placed);
  });

  it("never groups more than two own tokens under one unit id", () => {
    const state = buildDevBoardState();
    const groups = new Map<string, string[]>();
    for (const token of state.tokens) {
      if (token.unitId === null) continue;
      const group = groups.get(`${token.seat}:${token.unitId}`) ?? [];
      group.push(token.id);
      groups.set(`${token.seat}:${token.unitId}`, group);
    }
    for (const ids of groups.values()) {
      expect(ids.length).toBeLessThanOrEqual(2);
    }
  });
});
