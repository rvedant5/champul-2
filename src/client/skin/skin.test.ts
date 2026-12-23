import { describe, expect, it } from "vitest";
import { CONFIG } from "../../shared/config";
import { defaultSkin, spriteBox } from "./skin";

describe("default skin", () => {
  it("exposes exactly six emojis for ids 0-5", () => {
    expect(defaultSkin.emojis).toEqual(["👍", "😂", "😮", "😡", "🎉", "👋"]);
    expect(defaultSkin.emojis).toHaveLength(CONFIG.EMOJI_COUNT);
  });

  it("has enough sheet rows for every seat colour", () => {
    const maxRow = Math.max(...Object.values(defaultSkin.tokens.rowByColor));
    expect(defaultSkin.tokens.sheetRows).toBe(7);
    expect(defaultSkin.tokens.sheetRows).toBeGreaterThan(maxRow);
  });

  it("computes sprite crop and full-sheet background for blue at two scales", () => {
    expect(spriteBox(defaultSkin, "blue", "idle", 1)).toEqual({
      width: 33,
      height: 18,
      backgroundX: -17,
      backgroundY: -246,
      backgroundWidth: 160,
      backgroundHeight: 504,
      backgroundShift: -80,
    });
    expect(spriteBox(defaultSkin, "blue", "idle", 2)).toEqual({
      width: 66,
      height: 36,
      backgroundX: -34,
      backgroundY: -492,
      backgroundWidth: 320,
      backgroundHeight: 1008,
      backgroundShift: -160,
    });
  });

  it("uses the colour row and animation frame count for other colours", () => {
    const redMove = spriteBox(defaultSkin, "red", "move", 1);
    expect(redMove.backgroundY).toBe(-(1 * 72 + defaultSkin.tokens.crop.y));
    expect(redMove.backgroundWidth).toBe(80 * 7);
    expect(redMove.backgroundHeight).toBe(72 * 7);
    // Last frame starts within the sheet, never at -backgroundWidth (blank).
    expect(redMove.backgroundShift).toBe(-(7 - 1) * 80);
    expect(redMove.backgroundX + redMove.backgroundShift).toBeGreaterThan(-redMove.backgroundWidth);
    const redDie = spriteBox(defaultSkin, "red", "die", 1);
    expect(redDie.backgroundShift).toBe(-(13 - 1) * 80);
  });

  it("points to real cowrie art in the skin", () => {
    expect(defaultSkin.cowries).toEqual({
      up: "/skin/default/cowries/cowrie_up.png",
      down: "/skin/default/cowries/cowrie_down.png",
    });
  });
});
