import { describe, expect, it } from "vitest";
import { nextDelayMs, MAX_RECONNECTS } from "./backoff";

describe("backoff", () => {
  it("grows then caps at 10s", () => {
    expect(nextDelayMs(0)).toBe(1000);
    expect(nextDelayMs(1)).toBe(2000);
    expect(nextDelayMs(2)).toBe(4000);
    expect(nextDelayMs(3)).toBe(8000);
    expect(nextDelayMs(4)).toBe(10000);
    expect(nextDelayMs(20)).toBe(10000);
  });
  it("exposes reconnect cap", () => {
    expect(MAX_RECONNECTS).toBe(8);
  });
});
