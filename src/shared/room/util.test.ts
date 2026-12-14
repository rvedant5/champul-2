import { describe, expect, it } from "vitest";

import {
  generateRoomCode,
  isValidRoomCode,
  newSessionId,
  ROOM_CODE_ALPHABET,
  sanitizeName,
} from "./util";

/** Deterministic rng that cycles through the given values. */
const cycling = (values: readonly number[]) => {
  let index = 0;

  return (size: number): number => {
    const value = values[index % values.length];
    index += 1;
    return value % size;
  };
};

describe("isValidRoomCode", () => {
  it("accepts four letters and digits case-insensitively", () => {
    expect(isValidRoomCode("ABCD")).toBe("ABCD");
    expect(isValidRoomCode("abcd")).toBe("ABCD");
    expect(isValidRoomCode("A1C2")).toBe("A1C2");
    expect(isValidRoomCode("2345")).toBe("2345");
  });

  it("rejects wrong lengths, separators and empty input", () => {
    expect(isValidRoomCode("")).toBeNull();
    expect(isValidRoomCode("ABC")).toBeNull();
    expect(isValidRoomCode("ABCDE")).toBeNull();
    expect(isValidRoomCode("AB-D")).toBeNull();
    expect(isValidRoomCode("AB C")).toBeNull();
    expect(isValidRoomCode("AB/CD")).toBeNull();
  });
});

describe("generateRoomCode", () => {
  it("builds four characters only from the room alphabet", () => {
    const code = generateRoomCode(cycling([0, 7, 15, 31, 3, 11, 22, 30]));

    expect(code).toHaveLength(4);
    for (const character of code) {
      expect(ROOM_CODE_ALPHABET).toContain(character);
    }
  });

  it("uses the extremes of the alphabet", () => {
    expect(generateRoomCode(() => 0)).toBe("AAAA");
    expect(generateRoomCode(() => 31)).toBe("9999");
  });
});

describe("sanitizeName", () => {
  it("trims and strips control characters", () => {
    expect(sanitizeName("  Alice  ")).toBe("Alice");
    expect(sanitizeName("A\u0000B\u001fC\u007f")).toBe("ABC");
    expect(sanitizeName("Ada\nLovelace")).toBe("AdaLovelace");
  });

  it("falls back to Guest for empty or non-string input", () => {
    expect(sanitizeName("   ")).toBe("Guest");
    expect(sanitizeName("\u0000\u001f")).toBe("Guest");
    expect(sanitizeName(42)).toBe("Guest");
    expect(sanitizeName(undefined)).toBe("Guest");
  });

  it("caps the name at 20 characters", () => {
    expect(sanitizeName("x".repeat(30))).toBe("x".repeat(20));
  });
});

describe("newSessionId", () => {
  it("builds sixteen characters only from the room alphabet", () => {
    const session = newSessionId(cycling([3, 9, 14, 18, 21, 25, 28, 31]));

    expect(session).toHaveLength(16);
    for (const character of session) {
      expect(ROOM_CODE_ALPHABET).toContain(character);
    }
  });

  it("is deterministic for a fixed rng", () => {
    expect(newSessionId(() => 0)).toBe("A".repeat(16));
  });
});
