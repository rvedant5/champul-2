import { describe, expect, it } from "vitest";
import { doubleDelayMs, walkOffsets, walkTimeline } from "./keyframes";

describe("walkTimeline", () => {
  it("returns rotated cells and step count", () => {
    const t = walkTimeline([[4, 2], [4, 3], [4, 4]], 0);
    expect(t.cells).toEqual([[4, 2], [4, 3], [4, 4]]);
    expect(t.stepMs).toBe(420);
    expect(t.totalMs).toBe(840);
  });

  it("compresses long walks to max duration", () => {
    const path = Array.from({ length: 11 }, (_, i) => [4, i % 5] as [number, number]); // 10 steps
    const t = walkTimeline(path, 0);
    expect(t.stepMs).toBe(250);
    expect(t.totalMs).toBe(2500);
  });

  it("rotation changes cells but not step count", () => {
    const t = walkTimeline([[4, 2], [4, 3]], 2);
    expect(t.cells).toEqual([[0, 2], [0, 1]]);
    expect(t.stepMs).toBe(420);
  });
});

describe("walkOffsets", () => {
  it("returns offsets ending at {0,0} and uses startPoint when given", () => {
    const { translate, hop } = walkOffsets({
      cells: [[4, 0], [4, 1], [4, 2]],
      cellPx: 100,
      finalPoint: { x: 50, y: 50 },
      finalCell: [4, 2],
      startPoint: { x: 20, y: 20 },
      hopPx: 20,
    });
    expect(translate).toHaveLength(3);
    expect(translate[0]).toEqual({ dx: -230, dy: -30 }); // start slot in first cell relative to final center
    expect(translate[2]).toEqual({ dx: 0, dy: 0 });
    expect(hop).toEqual([20, 20, 0]);
  });

  it("uses cell center when no startPoint", () => {
    const { translate } = walkOffsets({
      cells: [[4, 0], [4, 1]],
      cellPx: 100,
      finalPoint: { x: 50, y: 50 },
      finalCell: [4, 1],
      startPoint: null,
      hopPx: 10,
    });
    expect(translate[0]).toEqual({ dx: -100, dy: 0 });
    expect(translate[1]).toEqual({ dx: 0, dy: 0 });
  });
});

describe("doubleDelayMs", () => {
  it("staggers by index", () => {
    expect(doubleDelayMs(0)).toBe(0);
    expect(doubleDelayMs(1)).toBe(90);
  });
});
