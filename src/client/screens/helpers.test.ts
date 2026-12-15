import { describe, expect, it } from "vitest";
import { SEAT_NAMES } from "../../shared/board";
import { normalizeCode, seatOptions, urlWithoutCreate } from "./helpers";

describe("screen helpers", () => {
  it("builds seat labels in seat order from shared names", () => {
    expect(seatOptions().map((s) => s.label)).toEqual([...SEAT_NAMES]);
    expect(seatOptions().map((s) => s.seat)).toEqual([0, 1, 2, 3]);
  });

  it("normalizes codes and strips only create param", () => {
    expect(normalizeCode(" ab-1cd9 ")).toBe("AB1C");
    expect(normalizeCode("zzzzzz")).toBe("ZZZZ");
    expect(urlWithoutCreate("?create=1")).toBe("");
    expect(urlWithoutCreate("?create=1&foo=bar")).toBe("?foo=bar");
    expect(urlWithoutCreate("?foo=bar")).toBe("?foo=bar");
  });
});
