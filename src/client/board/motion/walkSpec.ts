import { idKey } from "../../../shared/ids";
import type { PublicState } from "../../../shared/room/protocol";
import type { Coord } from "../../../shared/types";
import { clusterLayout } from "../cluster";
import { boardUnits, placeUnits } from "../units";
import { matchUnits } from "./apply";
import { MOTION } from "./config";
import { walkOffsets, walkTimeline } from "./keyframes";
import type { RunningJob } from "./queue";

export interface WalkSpec {
  key: string; // unit lookup key
  jobKey: string; // queue/running key
  runId: string; // unique per walk
  unitTokenIds: string[];
  cells: Coord[];
  translate: Array<{ dx: number; dy: number }>;
  hop: number[];
  stepMs: number;
  totalMs: number;
  delayMs: number;
  onDone: (runId: string) => void;
}

export interface StartOverride {
  point: { x: number; y: number };
}

export interface ActiveWalk {
  job: RunningJob;
  specBase: Omit<WalkSpec, "onDone">;
}

export function stableCellPx(px: number, prev: number): number {
  if (px <= 0) return prev;
  const rounded = Math.round(px);
  if (prev > 0 && Math.abs(rounded - prev) < 2) return prev;
  return rounded;
}

export function makeWalkSpec(
  job: RunningJob,
  turns: number,
  cellPx: number,
  prevState: PublicState | null,
  nextState: PublicState,
  runId: string,
  delayMs = 0,
  targetIds?: string[],
  startOverride?: StartOverride | null,
): Omit<WalkSpec, "onDone"> | null {
  if (cellPx <= 0 || job.path.length < 2) return null;
  const ids = [...(targetIds ?? job.unitTokenIds)].sort();
  const jobKey = idKey(job.unitTokenIds);
  const timeline = walkTimeline(job.path, turns);
  const prevUnits = prevState ? placeUnits(boardUnits(prevState), turns) : [];
  const nextUnits = placeUnits(boardUnits(nextState), turns);
  const finalUnit =
    nextUnits.find((u) => idKey(u.tokenIds) === idKey(ids)) ??
    nextUnits.find((u) => u.tokenIds.some((id) => ids.includes(id)));
  const finalCell = finalUnit?.cell ?? timeline.cells[timeline.cells.length - 1];
  const finalPoint = finalUnit ? (clusterLayout(finalUnit.slotCount)[finalUnit.slot] ?? { x: 50, y: 50 }) : { x: 50, y: 50 };
  const prevUnit =
    prevUnits.find((u) => idKey(u.tokenIds) === idKey(job.unitTokenIds)) ??
    prevUnits.find((u) => u.tokenIds.some((id) => job.unitTokenIds.includes(id)));
  const startPoint = startOverride?.point ?? (prevUnit ? (clusterLayout(prevUnit.slotCount)[prevUnit.slot] ?? null) : null);
  const { translate, hop } = walkOffsets({
    cells: timeline.cells,
    cellPx,
    finalPoint,
    finalCell,
    startPoint,
    hopPx: cellPx * MOTION.HOP_RATIO,
  });
  return { key: idKey(ids), jobKey, runId, unitTokenIds: ids, cells: timeline.cells, translate, hop, stepMs: timeline.stepMs, totalMs: timeline.totalMs, delayMs };
}

export function specsForJobs(
  jobs: Array<RunningJob & { runId: string }>,
  turns: number,
  cellPx: number,
  prevState: PublicState | null,
  nextState: PublicState,
  startOverrides?: Record<string, StartOverride>,
): Map<string, ActiveWalk> {
  const out = new Map<string, ActiveWalk>();
  for (const job of jobs) {
    const nextUnits = boardUnits(nextState).map((u) => ({ tokenIds: u.tokenIds }));
    const matches = matchUnits(nextUnits, job);
    const targets = matches.length > 0 ? matches : [{ key: idKey(job.unitTokenIds), unitTokenIds: [...job.unitTokenIds].sort(), job }];
    for (const target of targets) {
      const specBase = makeWalkSpec(job, turns, cellPx, prevState, nextState, job.runId, 0, target.unitTokenIds, startOverrides?.[idKey(job.unitTokenIds)] ?? null);
      if (specBase) out.set(specBase.key, { job, specBase });
    }
  }
  return out;
}
