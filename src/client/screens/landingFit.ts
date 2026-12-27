export interface ViewportSize {
  width: number;
  height: number;
}

export interface ViewportLike {
  innerWidth: number;
  innerHeight: number;
  visualViewport?: { width: number; height: number } | null;
}

function pickSize(preferred: number | undefined, fallback: number): number {
  const raw = preferred !== undefined && Number.isFinite(preferred) && preferred > 0 ? preferred : fallback;
  return Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 0;
}

/** Visual viewport when available (tracks mobile URL bar/keyboard), else window size; floored to avoid overflow. */
export function viewportSize(source: ViewportLike): ViewportSize {
  const visual = source.visualViewport;
  return {
    width: pickSize(visual?.width, source.innerWidth),
    height: pickSize(visual?.height, source.innerHeight),
  };
}

/** Largest uniform scale <= 1 that keeps natural content inside the available box. */
export function computeLandingScale(
  availableWidth: number,
  availableHeight: number,
  naturalWidth: number,
  naturalHeight: number,
): number {
  if (!Number.isFinite(availableWidth) || !Number.isFinite(availableHeight)) return 1;
  if (!Number.isFinite(naturalWidth) || !Number.isFinite(naturalHeight)) return 1;
  if (naturalWidth <= 0 || naturalHeight <= 0) return 1;
  if (availableWidth <= 0 || availableHeight <= 0) return 0;
  return Math.min(1, availableWidth / naturalWidth, availableHeight / naturalHeight);
}
