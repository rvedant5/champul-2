import { describe, expect, it } from "vitest";
import { computeLandingScale, viewportSize } from "./landingFit";

describe("computeLandingScale", () => {
  it("keeps content at 100% when it already fits", () => {
    expect(computeLandingScale(335, 647, 335, 640)).toBe(1);
    expect(computeLandingScale(1000, 700, 480, 700)).toBe(1);
  });

  it("scales uniformly by the tighter axis", () => {
    expect(computeLandingScale(300, 800, 600, 400)).toBe(0.5);
    expect(computeLandingScale(800, 300, 600, 600)).toBe(0.5);
    expect(computeLandingScale(300, 300, 600, 900)).toBeCloseTo(1 / 3);
  });

  it("shrinks for tiny phones and keyboard-shrunk heights instead of scrolling", () => {
    expect(computeLandingScale(248, 440, 248, 626)).toBeCloseTo(440 / 626);
    expect(computeLandingScale(520, 300, 420, 600)).toBe(0.5);
  });

  it("guards zero, negative and non-finite inputs", () => {
    expect(computeLandingScale(0, 400, 300, 600)).toBe(0);
    expect(computeLandingScale(400, -1, 300, 600)).toBe(0);
    expect(computeLandingScale(400, 600, 0, 600)).toBe(1);
    expect(computeLandingScale(400, 600, 300, Number.NaN)).toBe(1);
    expect(computeLandingScale(Number.POSITIVE_INFINITY, 600, 300, 600)).toBe(1);
  });
});

describe("viewportSize", () => {
  it("prefers the visual viewport when present", () => {
    expect(
      viewportSize({ innerWidth: 800, innerHeight: 600, visualViewport: { width: 390.8, height: 664.2 } }),
    ).toEqual({ width: 390, height: 664 });
  });

  it("falls back to window dimensions without a usable visual viewport", () => {
    expect(viewportSize({ innerWidth: 375, innerHeight: 667, visualViewport: null })).toEqual({ width: 375, height: 667 });
    expect(viewportSize({ innerWidth: 375.5, innerHeight: 667.9 })).toEqual({ width: 375, height: 667 });
    expect(
      viewportSize({ innerWidth: 375, innerHeight: 667, visualViewport: { width: 0, height: Number.NaN } }),
    ).toEqual({ width: 375, height: 667 });
  });

  it("clamps unusable fallbacks to zero", () => {
    expect(viewportSize({ innerWidth: Number.NaN, innerHeight: -5 })).toEqual({ width: 0, height: 0 });
  });
});
