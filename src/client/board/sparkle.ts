/** Pure deterministic sparkle positions for the goal celebration (no DOM/framework). */
import { MOTION } from "./motion/config";

export interface SparkleSpec {
  dx: number;
  dy: number;
  size: number;
  delayMs: number;
}

export const SPARKLE_COUNT = 6;
export const SPARKLE_DURATION_MS = MOTION.GOAL_SPARKLE_MS;

function rngFor(seed: number): () => number {
  let state = (Math.floor(seed) || 1) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Six gold pixel bursts on evenly spread angles with deterministic jitter. */
export function sparkleSpec(seed: number): SparkleSpec[] {
  const rng = rngFor(seed);
  return Array.from({ length: SPARKLE_COUNT }, (_, index) => {
    const angle = (index / SPARKLE_COUNT) * Math.PI * 2 + (rng() - 0.5) * 0.35;
    const dist = 18 + rng() * 18;
    return {
      dx: Math.round(Math.cos(angle) * dist * 10) / 10,
      dy: Math.round(Math.sin(angle) * dist * 10) / 10,
      size: 3 + Math.floor(rng() * 3),
      delayMs: Math.round(rng() * 60),
    };
  });
}
