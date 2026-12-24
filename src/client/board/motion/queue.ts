import type { MotionJob, UnitKey } from "./plan";
import { idKey } from "./plan";
import { MOTION } from "./config";
import { withWalkDone } from "./holds";

export type RunningJob = Extract<MotionJob, { kind: "walk" }>;

export interface HeldToken {
  until: UnitKey;
  prev?: { zone: string; pos: number; unitId: string | null };
  /** Cutscene ids that must also end before the victim returns to its new square. */
  scenes?: string[];
  walkDone?: boolean;
}

export interface QueueState {
  running: Record<UnitKey, RunningJob | null>;
  waiting: Record<UnitKey, RunningJob[]>;
  held: Record<string, HeldToken>;
  dropped: boolean;
}

export const clear = (): QueueState => ({ running: {}, waiting: {}, held: {}, dropped: false });

/** Enqueue a job. Walks queue per unit; holds register victim -> mover. */
export function enqueue(
  queue: QueueState,
  job: MotionJob,
  prevToken?: (id: string) => { zone: string; pos: number; unitId: string | null } | null,
  sceneIds?: readonly string[],
): QueueState {
  if (job.kind === "hold") {
    const until = idKey(job.capturedBy);
    if (job.tokenIds.length === 0) return queue;
    const held = { ...queue.held };
    for (const tokenId of job.tokenIds) {
      const prev = prevToken?.(tokenId) ?? undefined;
      const hasScenes = !!sceneIds && sceneIds.length > 0;
      held[tokenId] = {
        until,
        ...(prev ? { prev } : {}),
        ...(hasScenes ? { scenes: [...sceneIds!], walkDone: false } : {}),
      };
    }
    return { ...queue, held };
  }

  const key = idKey(job.unitTokenIds);
  const running = queue.running[key] ?? null;
  const waiting = queue.waiting[key] ?? [];

  if (running === null) {
    return {
      ...queue,
      running: { ...queue.running, [key]: job },
      waiting: { ...queue.waiting, [key]: waiting },
    };
  }

  if (waiting.length < MOTION.MAX_QUEUED_PER_UNIT) {
    return {
      ...queue,
      waiting: { ...queue.waiting, [key]: [...waiting, job] },
    };
  }

  return { ...queue, dropped: true };
}

/** Finish a running walk: land its holds (unless a cutscene still gates them) and start next walk. */
export function finish(queue: QueueState, key: UnitKey): { queue: QueueState; next: RunningJob | null } {
  const waiting = [...(queue.waiting[key] ?? [])];
  const next = waiting.shift() ?? null;
  const held = withWalkDone(queue.held, key);

  const running = { ...queue.running, [key]: next };
  const waitingMap = { ...queue.waiting, [key]: waiting };
  return { queue: { ...queue, running, waiting: waitingMap, held }, next };
}

export function shouldSnap(
  queue: QueueState,
  batchesBehind: number,
  hidden: boolean,
  reducedMotion: boolean,
): boolean {
  if (reducedMotion || hidden) return true;
  if (queue.dropped) return true;
  return batchesBehind > MOTION.SNAP_IF_BATCHES_BEHIND;
}
