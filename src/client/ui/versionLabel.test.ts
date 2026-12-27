import { describe, expect, it } from "vitest";

import { BASE_VERSION_LABEL, formatVersion } from "./versionLabel";

describe("formatVersion", () => {
  it("prints the short sha after the game version", () => {
    expect(formatVersion("abc1234")).toBe("v2.0 - abc1234");
    expect(formatVersion("  abc1234  ")).toBe("v2.0 - abc1234");
    expect(formatVersion("dev")).toBe("v2.0 - dev");
  });

  it("falls back to the base label before the version is known", () => {
    expect(formatVersion(null)).toBe(BASE_VERSION_LABEL);
    expect(formatVersion(undefined)).toBe("v2.0");
    expect(formatVersion("")).toBe("v2.0");
    expect(formatVersion("   ")).toBe("v2.0");
  });
});
