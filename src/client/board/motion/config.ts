export const MOTION = {
  STEP_MS: 420,
  MAX_WALK_MS: 2500,
  HOP_RATIO: 0.28, // hop height as a fraction of a cell
  DOUBLE_STAGGER_MS: 90,
  MAX_QUEUED_PER_UNIT: 2,
  SNAP_IF_BATCHES_BEHIND: 2,
} as const;
