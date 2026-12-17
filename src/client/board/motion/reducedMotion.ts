export interface MatchMediaLike {
  matchMedia?: (query: string) => { matches: boolean };
}

export function prefersReducedMotion(win: MatchMediaLike | undefined): boolean {
  if (!win || typeof win.matchMedia !== "function") return false;
  try {
    return win.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}
