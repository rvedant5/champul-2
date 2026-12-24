import { describe, expect, it } from "vitest";
import { MASTER_GAIN, SOUND_IDS, SOUND_RECIPES, recipeDurationMs, recipeFor, soundFileFor } from "./sounds";

describe("sound recipes", () => {
  it("has a sane recipe for every sound id", () => {
    expect(MASTER_GAIN).toBe(0.35);
    expect(SOUND_IDS).toHaveLength(9);
    for (const id of SOUND_IDS) {
      const recipe = SOUND_RECIPES[id];
      expect(recipe.length, `${id} segments`).toBeGreaterThan(0);
      const total = recipeDurationMs(recipe);
      expect(total, `${id} total duration`).toBeGreaterThan(0);
      expect(total, `${id} under 1500ms`).toBeLessThan(1500);
      for (const seg of recipe) {
        expect(seg.durMs, `${id} durMs`).toBeGreaterThan(0);
        expect(seg.startMs, `${id} startMs`).toBeGreaterThanOrEqual(0);
        expect(seg.gain, `${id} gain`).toBeGreaterThan(0);
        expect(seg.gain, `${id} gain <= 1`).toBeLessThanOrEqual(1);
      }
    }
    expect(recipeDurationMs(SOUND_RECIPES.roll)).toBeLessThanOrEqual(350);
    expect(recipeDurationMs(SOUND_RECIPES.hop)).toBeLessThanOrEqual(100);
  });

  it("raises hop pitch with step variant and caps the rise", () => {
    const base = recipeFor("hop", 0)[0];
    const third = recipeFor("hop", 3)[0];
    const high = recipeFor("hop", 99)[0];
    expect(third.freqStart).toBeGreaterThan(base.freqStart);
    expect(third.freqEnd).toBeGreaterThan(base.freqEnd);
    expect(high.freqStart).toBeCloseTo(base.freqStart * 1.32, 5);
    expect(recipeFor("turn", 3)[0].freqStart).toBe(SOUND_RECIPES.turn[0].freqStart);
  });

  it("uses skin file urls only when set", () => {
    expect(soundFileFor(undefined, "hop")).toBeUndefined();
    expect(soundFileFor({ hop: "/skin/hop.wav" }, "hop")).toBe("/skin/hop.wav");
    expect(soundFileFor({ hop: "" }, "hop")).toBeUndefined();
  });
});
