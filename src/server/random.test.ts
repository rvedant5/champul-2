import { describe, expect, it } from "vitest";

import { makeRandomBits, makeRandomInt } from "./random";

const scriptedFill = (values: readonly number[]) => {
  let calls = 0;
  const fill = (buffer: Uint32Array): void => {
    for (let i = 0; i < buffer.length; i += 1) {
      buffer[i] = (values[calls] ?? 0) >>> 0;
      calls += 1;
    }
  };
  return { fill, calls: () => calls };
};

describe("makeRandomBits", () => {
  it("returns bits from low to high and refills when exhausted", () => {
    const { fill, calls } = scriptedFill([0b1011, 0]);
    const bits = makeRandomBits(fill);

    expect([bits.bit(), bits.bit(), bits.bit(), bits.bit()]).toEqual([true, true, false, true]);
    for (let i = 0; i < 28; i += 1) bits.bit();
    expect(calls()).toBe(1);
    expect(bits.bit()).toBe(false);
    expect(calls()).toBe(2);
  });
});

describe("makeRandomInt", () => {
  it("returns 0 for n=1 without consuming randomness", () => {
    const { fill, calls } = scriptedFill([123]);
    const int = makeRandomInt(fill);

    expect(int(1)).toBe(0);
    expect(int(1)).toBe(0);
    expect(calls()).toBe(0);
  });

  it("is unbiased within the limit and uses modulo", () => {
    const { fill } = scriptedFill([0, 5, 9, 10]);
    const int = makeRandomInt(fill);

    expect(int(5)).toBe(0);
    expect(int(5)).toBe(0);
    expect(int(5)).toBe(4);
    expect(int(5)).toBe(0);
  });

  it("rejects values in the biased tail and draws again", () => {
    // For n=3, limit = floor(2^32/3)*3 = 4294967295 - 0? actually 1431655765*3 = 4294967295, limit = 4294967295
    // so 0xFFFFFFFF (4294967295) is rejected, then 2 is accepted.
    const { fill, calls } = scriptedFill([0xffff_ffff, 2]);
    const int = makeRandomInt(fill);

    expect(int(3)).toBe(2);
    expect(calls()).toBe(2);
  });

  it("throws for bad ranges", () => {
    const int = makeRandomInt(scriptedFill([0]).fill);
    expect(() => int(0)).toThrow("positive integer");
    expect(() => int(-1)).toThrow("positive integer");
    expect(() => int(1.5)).toThrow("positive integer");
  });
});
