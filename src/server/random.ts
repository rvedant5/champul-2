import type { RandomBits } from "../shared/engine/dice";
import type { RandomInt } from "../shared/engine/game";

export type Fill = (buffer: Uint32Array) => void;

/** A fair random bit stream backed by an injected 32-bit fill (crypto in prod). */
export function makeRandomBits(fill: Fill): RandomBits {
  let buffer = new Uint32Array(1);
  let index = 1;
  let bitsLeft = 0;
  let current = 0;

  const nextUint32 = (): number => {
    if (index >= buffer.length) {
      fill(buffer);
      index = 0;
    }
    const value = buffer[index] ?? 0;
    index += 1;
    return value >>> 0;
  };

  return {
    bit(): boolean {
      if (bitsLeft === 0) {
        current = nextUint32();
        bitsLeft = 32;
      }
      const value = (current & 1) === 1;
      current >>>= 1;
      bitsLeft -= 1;
      return value;
    },
  };
}

/** Unbiased integer in [0, n) using rejection sampling over 32-bit values. */
export function makeRandomInt(fill: Fill): RandomInt {
  let buffer = new Uint32Array(1);
  let index = 1;

  const nextUint32 = (): number => {
    if (index >= buffer.length) {
      fill(buffer);
      index = 0;
    }
    const value = buffer[index] ?? 0;
    index += 1;
    return value >>> 0;
  };

  return (n: number): number => {
    if (!Number.isInteger(n) || n < 1) throw new Error(`Random range must be a positive integer, got ${n}.`);
    if (n === 1) return 0;

    const limit = Math.floor(0x1_0000_0000 / n) * n;
    for (;;) {
      const value = nextUint32();
      if (value < limit) return value % n;
      // value fell into the biased tail: reject and draw again.
    }
  };
}
