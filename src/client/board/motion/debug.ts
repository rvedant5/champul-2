export function motionDebugEnabled(): boolean {
  try {
    if (typeof window === "undefined") return false;
    return new URLSearchParams(window.location.search).get("debug") === "motion";
  } catch {
    return false;
  }
}

export function motionDebug(message: string, data?: unknown): void {
  if (!motionDebugEnabled()) return;
  if (data === undefined) console.debug("[motion]", message);
  else console.debug("[motion]", message, data);
}
