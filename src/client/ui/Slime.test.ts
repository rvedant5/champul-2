import { describe, expect, it } from "vitest";
import { slimeCycleSeconds } from "./Slime";

describe("slimeCycleSeconds", () => {
  it("uses frames/fps by default and respects cycleMs override", () => {
    expect(slimeCycleSeconds(7, 18)).toBeCloseTo(7 / 18);
    expect(slimeCycleSeconds(7, 18, 420)).toBeCloseTo(0.42);
  });
});
