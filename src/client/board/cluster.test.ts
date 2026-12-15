import { describe, expect, it } from "vitest";
import { clusterLayout } from "./cluster";

describe("clusterLayout", () => {
  it("returns nothing for empty or invalid counts", () => {
    expect(clusterLayout(0)).toEqual([]);
    expect(clusterLayout(-3)).toEqual([]);
    expect(clusterLayout(Number.NaN)).toEqual([]);
  });

  it("uses the documented grid and scale for every band", () => {
    expect(clusterLayout(1)).toEqual([{ x: 50, y: 50, scale: 1 }]);
    expect(clusterLayout(2).map((p) => [p.x, p.y])).toEqual([[20, 50], [80, 50]]);
    expect(clusterLayout(2)[0].scale).toBe(0.8);
    expect(clusterLayout(4)[0].scale).toBe(0.65);
    expect(clusterLayout(5)[0].scale).toBe(0.5);
    expect(clusterLayout(9)).toHaveLength(9);
    expect(clusterLayout(10)[0].scale).toBe(0.4);
  });

  it("stays inside the cell and never duplicates a point for counts 1..16", () => {
    for (let count = 1; count <= 16; count += 1) {
      const points = clusterLayout(count);
      expect(points).toHaveLength(count);
      for (const point of points) {
        expect(point.x).toBeGreaterThanOrEqual(8);
        expect(point.x).toBeLessThanOrEqual(92);
        expect(point.y).toBeGreaterThanOrEqual(8);
        expect(point.y).toBeLessThanOrEqual(92);
      }
      const keys = points.map((point) => `${point.x},${point.y}`);
      expect(new Set(keys).size).toBe(count);
    }
  });

  it("clamps oversized counts without throwing", () => {
    expect(clusterLayout(17)).toEqual(clusterLayout(16));
    expect(clusterLayout(100)).toHaveLength(16);
  });
});
