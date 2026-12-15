import { describe, expect, it } from "vitest";
import { GOAL, HOME_OUTER_INDEX, INNER_RING, OUTER_RING, SEAT_COLOR_KEYS, outerCoord } from "../../shared/board";
import type { Seat } from "../../shared/types";
import { defaultSkin } from "../skin/skin";
import { ALL_CELLS, tileImageFor, tileKind } from "./tiles";

describe("board tiles", () => {
  it("classifies all 25 cells exactly once", () => {
    const counts = { outer: 0, inner: 0, goal: 0, home: 0 };
    for (let row = 0; row < 5; row += 1) {
      for (let col = 0; col < 5; col += 1) {
        counts[tileKind([row, col]).kind] += 1;
      }
    }
    expect(counts).toEqual({ outer: 12, inner: 8, goal: 1, home: 4 });
    expect(OUTER_RING).toHaveLength(16);
    expect(ALL_CELLS).toHaveLength(25);
  });

  it("names home squares by seat colour key", () => {
    for (const seat of [0, 1, 2, 3] as Seat[]) {
      expect(tileKind(outerCoord(HOME_OUTER_INDEX[seat]))).toEqual({ kind: "home", seat });
    }
    expect(tileKind([0, 0])).toEqual({ kind: "outer" });
    expect(tileKind(INNER_RING[0])).toEqual({ kind: "inner" });
    expect(tileKind(GOAL)).toEqual({ kind: "goal" });
  });

  it("resolves every tile kind to a non-empty skin path", () => {
    expect(tileImageFor(defaultSkin, { kind: "outer" })).toBe(defaultSkin.board.tiles.normal);
    expect(tileImageFor(defaultSkin, { kind: "inner" })).toBe(defaultSkin.board.tiles.inner);
    expect(tileImageFor(defaultSkin, { kind: "goal" })).toBe(defaultSkin.board.tiles.goal);
    for (const seat of [0, 1, 2, 3] as Seat[]) {
      expect(tileImageFor(defaultSkin, { kind: "home", seat })).toBe(
        defaultSkin.board.tiles.home[SEAT_COLOR_KEYS[seat]],
      );
      expect(tileImageFor(defaultSkin, { kind: "home", seat }).length).toBeGreaterThan(0);
    }
  });
});
