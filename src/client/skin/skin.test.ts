import { describe, expect, it } from "vitest";
import { CONFIG } from "../../shared/config";
import { defaultSkin } from "./skin";

describe("default skin emojis", () => {
  it("exposes exactly six presets for ids 0-5", () => {
    expect(defaultSkin.emojis).toEqual(["👍", "😂", "😮", "😡", "🎉", "👋"]);
    expect(defaultSkin.emojis).toHaveLength(CONFIG.EMOJI_COUNT);
  });
});
