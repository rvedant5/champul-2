import { describe, expect, it } from "vitest";

import { CONFIG } from "../shared/config";
import { RateLimiter, createRateState, takeMessage } from "./rateLimiter";

describe("rate limiter", () => {
  it("allows a burst of 20 and drops the 21st", () => {
    const state = createRateState(0);
    for (let i = 0; i < CONFIG.RATE_BUCKET_CAPACITY; i += 1) {
      expect(takeMessage(state, 0)).toEqual({ kind: "allow" });
    }

    const verdict = takeMessage(state, 0);
    expect(verdict).toEqual({ kind: "drop", warn: true, close: false });
  });

  it("refills 10 tokens per second and caps at the bucket size", () => {
    const state = createRateState(0);
    for (let i = 0; i < 20; i += 1) takeMessage(state, 0);
    expect(takeMessage(state, 0).kind).toBe("drop");

    // 100 ms refills one token.
    expect(takeMessage(state, 100)).toEqual({ kind: "allow" });
    expect(takeMessage(state, 100).kind).toBe("drop");

    // Half a second refills five tokens.
    for (let i = 0; i < 5; i += 1) expect(takeMessage(state, 600).kind).toBe("allow");
    expect(takeMessage(state, 600).kind).toBe("drop");

    // A long idle period never grows past capacity.
    for (let i = 0; i < 20; i += 1) expect(takeMessage(state, 60_000).kind).toBe("allow");
    expect(takeMessage(state, 60_000).kind).toBe("drop");
  });

  it("warns at most once per second per connection", () => {
    const state = createRateState(0);
    for (let i = 0; i < 20; i += 1) takeMessage(state, 0);

    expect(takeMessage(state, 0)).toMatchObject({ kind: "drop", warn: true });
    expect(takeMessage(state, 0)).toMatchObject({ kind: "drop", warn: false });
    expect(takeMessage(state, 99)).toMatchObject({ kind: "drop", warn: false });
    // 100 ms refills one token; spend it, then an instant extra message drops without a new warning.
    expect(takeMessage(state, 100)).toEqual({ kind: "allow" });
    expect(takeMessage(state, 100)).toMatchObject({ kind: "drop", warn: false });
    // One second after the first warning a fresh drop warns again.
    for (let i = 0; i < 9; i += 1) expect(takeMessage(state, 1000).kind).toBe("allow");
    expect(takeMessage(state, 1000)).toMatchObject({ kind: "drop", warn: true });
  });

  it("asks to close after 200 drops inside 10 seconds", () => {
    const state = createRateState(0);
    for (let i = 0; i < 20; i += 1) takeMessage(state, 0);

    for (let i = 1; i < CONFIG.RATE_ABUSE_DROPS; i += 1) {
      const verdict = takeMessage(state, 0);
      expect(verdict).toMatchObject({ kind: "drop", close: false });
    }
    expect(takeMessage(state, 0)).toEqual({ kind: "drop", warn: false, close: true });
  });

  it("forgets old drops so occasional slowdowns never close the socket", () => {
    const state = createRateState(0);
    for (let round = 0; round < 5; round += 1) {
      const at = round * 11_000;
      for (let i = 0; i < 20; i += 1) takeMessage(state, at);
      for (let i = 0; i < 50; i += 1) {
        expect(takeMessage(state, at)).toMatchObject({ kind: "drop", close: false });
      }
    }
  });

  it("never trips for normal play: roll, move, emoji and pings at human pace", () => {
    const state = createRateState(0);
    let now = 0;
    for (let i = 0; i < 90; i += 1) {
      expect(takeMessage(state, now).kind).toBe("allow");
      // At most four messages per second, well under the 10/s refill.
      now += 250;
    }
  });
});

describe("RateLimiter", () => {
  it("keeps separate buckets per socket and resets a forgotten socket", () => {
    let now = 1000;
    const limiter = new RateLimiter(() => now);
    const first = {};
    const second = {};

    for (let i = 0; i < 20; i += 1) expect(limiter.admit(first).kind).toBe("allow");
    expect(limiter.admit(first).kind).toBe("drop");
    expect(limiter.admit(second).kind).toBe("allow");

    limiter.forget(first);
    now += 1;
    expect(limiter.admit(first).kind).toBe("allow");

    limiter.clear();
    for (let i = 0; i < 20; i += 1) expect(limiter.admit(second).kind).toBe("allow");
  });
});
