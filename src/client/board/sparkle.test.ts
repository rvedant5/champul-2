import { describe, expect, it } from "vitest";
import { SPARKLE_COUNT, sparkleSpec } from "./sparkle";

describe("sparkleSpec", () => {
  it("is deterministic for the same seed", () => {
    expect(sparkleSpec(7)).toEqual(sparkleSpec(7));
  });

  it("varies with the seed", () => {
    expect(sparkleSpec(1)).not.toEqual(sparkleSpec(2));
  });

  it("returns 4-6 bounded particles with non-negative delays", () => {
    const points = sparkleSpec(42);
    expect(points.length).toBe(SPARKLE_COUNT);
    expect(points.length).toBeGreaterThanOrEqual(4);
    expect(points.length).toBeLessThanOrEqual(6);
    for (const p of points) {
      expect(Number.isFinite(p.dx)).toBe(true);
      expect(Number.isFinite(p.dy)).toBe(true);
      expect(Math.hypot(p.dx, p.dy)).toBeGreaterThanOrEqual(15);
      expect(Math.hypot(p.dx, p.dy)).toBeLessThanOrEqual(40);
      expect(p.size).toBeGreaterThanOrEqual(3);
      expect(p.size).toBeLessThanOrEqual(5);
      expect(p.delayMs).toBeGreaterThanOrEqual(0);
      expect(p.delayMs).toBeLessThanOrEqual(60);
    }
  });
});
