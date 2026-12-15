import { describe, expect, it } from "vitest";
import { HOME_OUTER_INDEX, outerCoord } from "../../shared/board";
import type { Seat } from "../../shared/types";
import { rotateCoord, unrotateCoord, viewTurns } from "./rotate";

describe("board rotation", () => {
  it("puts every seat's home at the bottom in its own view", () => {
    for (const seat of [0, 1, 2, 3] as Seat[]) {
      expect(rotateCoord(outerCoord(HOME_OUTER_INDEX[seat]), viewTurns(seat))).toEqual([4, 2]);
    }
  });

  it("leaves spectators and unknown seats on Yellow's side", () => {
    expect(viewTurns(null)).toBe(0);
    expect(rotateCoord([4, 2], viewTurns(null))).toEqual([4, 2]);
  });

  it("maps one clockwise turn and returns to identity after four", () => {
    expect(rotateCoord([0, 2], 1)).toEqual([2, 4]);
    for (let row = 0; row < 5; row += 1) {
      for (let col = 0; col < 5; col += 1) {
        expect(rotateCoord([row, col], 4)).toEqual([row, col]);
      }
    }
  });

  it("round-trips all 25 cells for every quarter turn", () => {
    for (let turns = 0; turns < 4; turns += 1) {
      for (let row = 0; row < 5; row += 1) {
        for (let col = 0; col < 5; col += 1) {
          expect(unrotateCoord(rotateCoord([row, col], turns), turns)).toEqual([row, col]);
        }
      }
    }
  });
});
