import { CONFIG } from "../shared/config";

/** Per-connection token bucket plus the recent-drop window used to cut off abusers. */
export interface RateState {
  tokens: number;
  refilledAt: number;
  lastWarnAt: number | null;
  dropTimes: number[];
}

export type RateVerdict =
  | { kind: "allow" }
  | { kind: "drop"; warn: boolean; close: boolean };

export function createRateState(now: number): RateState {
  return {
    tokens: CONFIG.RATE_BUCKET_CAPACITY,
    refilledAt: now,
    lastWarnAt: null,
    dropTimes: [],
  };
}

/** One message costs one token. Dropped messages feed the abuse window. */
export function takeMessage(state: RateState, now: number): RateVerdict {
  const elapsed = Math.max(0, now - state.refilledAt);
  state.refilledAt = now;
  const refill = (elapsed * CONFIG.RATE_REFILL_PER_SEC) / 1000;
  state.tokens = Math.min(CONFIG.RATE_BUCKET_CAPACITY, state.tokens + refill);

  if (state.tokens >= 1) {
    state.tokens -= 1;
    return { kind: "allow" };
  }

  state.dropTimes = state.dropTimes.filter((at) => now - at <= CONFIG.RATE_ABUSE_WINDOW_MS);
  state.dropTimes.push(now);
  const warn = state.lastWarnAt === null || now - state.lastWarnAt >= CONFIG.RATE_WARN_INTERVAL_MS;
  if (warn) state.lastWarnAt = now;
  return { kind: "drop", warn, close: state.dropTimes.length >= CONFIG.RATE_ABUSE_DROPS };
}

/** Tracks one bucket per socket; the clock is injected so tests run without timers. */
export class RateLimiter {
  private readonly states = new Map<object, RateState>();

  constructor(private readonly clock: () => number) {}

  admit(socket: object): RateVerdict {
    const now = this.clock();
    let state = this.states.get(socket);
    if (state === undefined) {
      state = createRateState(now);
      this.states.set(socket, state);
    }
    return takeMessage(state, now);
  }

  forget(socket: object): void {
    this.states.delete(socket);
  }

  clear(): void {
    this.states.clear();
  }
}
