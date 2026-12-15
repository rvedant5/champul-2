export const MAX_RECONNECTS = 8;

export function nextDelayMs(attempt: number): number {
  const step = Math.max(0, Math.floor(attempt));
  const delays = [1000, 2000, 4000, 8000, 10000];
  return delays[Math.min(step, delays.length - 1)];
}
