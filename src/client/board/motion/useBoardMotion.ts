import { useCallback, useEffect, useRef, useState } from "react";
import type { EventBatch, PublicState } from "../../../shared/room/protocol";
import type { Coord } from "../../../shared/types";
import { boardUnits, placeUnits } from "../units";
import { clusterLayout } from "../cluster";
import { applyHolds, matchUnits } from "./apply";
import { MOTION } from "./config";
import { walkOffsets, walkTimeline } from "./keyframes";
import { planMotion } from "./plan";
import { clear, enqueue, finish, shouldSnap, type QueueState, type RunningJob } from "./queue";
import { HOLD_TIMEOUT_MS, dropSceneHolds, hasHolds, releaseAllHolds as releaseAllHoldEntries, releaseSceneHolds } from "./holds";
import { prefersReducedMotion } from "./reducedMotion";
import { motionDebug } from "./debug";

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

export interface BoardMotion {
  displayState: PublicState;
  walks: Map<string, WalkSpec>;
  busy: boolean;
  /** Release the hold gating a finished/skipped cutscene. */
  releaseHold: (sceneId: string) => void;
  /** Drop holds immediately when a scene is collapsed or skipped entirely. */
  dropHold: (sceneId: string) => void;
  releaseAllHolds: () => void;
}

export interface MotionControls {
  releaseHold: (sceneId: string) => void;
  dropHold: (sceneId: string) => void;
  releaseAllHolds: () => void;
}

interface ActiveWalk {
  job: RunningJob;
  specBase: Omit<WalkSpec, "onDone">;
}

interface StartOverride { point: { x: number; y: number }; }

const keyOf = (ids: readonly string[]): string => [...ids].sort().join("|");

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
  const jobKey = keyOf(job.unitTokenIds);
  const timeline = walkTimeline(job.path, turns);
  const prevUnits = prevState ? placeUnits(boardUnits(prevState), turns) : [];
  const nextUnits = placeUnits(boardUnits(nextState), turns);
  const finalUnit =
    nextUnits.find((u) => keyOf(u.tokenIds) === keyOf(ids)) ??
    nextUnits.find((u) => u.tokenIds.some((id) => ids.includes(id)));
  const finalCell = finalUnit?.cell ?? timeline.cells[timeline.cells.length - 1];
  const finalPoint = finalUnit ? (clusterLayout(finalUnit.slotCount)[finalUnit.slot] ?? { x: 50, y: 50 }) : { x: 50, y: 50 };
  const prevUnit =
    prevUnits.find((u) => keyOf(u.tokenIds) === keyOf(job.unitTokenIds)) ??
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
  return { key: keyOf(ids), jobKey, runId, unitTokenIds: ids, cells: timeline.cells, translate, hop, stepMs: timeline.stepMs, totalMs: timeline.totalMs, delayMs };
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
    const targets = matches.length > 0 ? matches : [{ key: keyOf(job.unitTokenIds), unitTokenIds: [...job.unitTokenIds].sort(), job }];
    for (const target of targets) {
      const specBase = makeWalkSpec(job, turns, cellPx, prevState, nextState, job.runId, 0, target.unitTokenIds, startOverrides?.[keyOf(job.unitTokenIds)] ?? null);
      if (specBase) out.set(specBase.key, { job, specBase });
    }
  }
  return out;
}

export function useBoardMotion(args: {
  state: PublicState | null;
  events: EventBatch | null;
  snap: boolean;
  turns: number;
  cellPx: number;
  sceneIds?: string[];
  onJobFinished?: (job: RunningJob) => void;
  onControls?: (controls: MotionControls) => void;
}): BoardMotion {
  const { state, events, snap, turns, cellPx, sceneIds, onJobFinished, onControls } = args;
  const prevRef = useRef<PublicState | null>(null);
  const batchPrevRef = useRef<PublicState | null>(null);
  const queueRef = useRef<QueueState>(clear());
  const activeRef = useRef<Map<string, ActiveWalk>>(new Map());
  const seenSeqRef = useRef<number>(0);
  const endRef = useRef<Record<string, StartOverride>>({});
  const cellPxRef = useRef<number>(0);
  const [, force] = useState(0);
  const bump = () => force((t) => t + 1);

  const releaseHold = useCallback((sceneId: string) => {
    const q = queueRef.current;
    const held = releaseSceneHolds(q.held, sceneId);
    if (held !== q.held) {
      queueRef.current = { ...q, held };
      bump();
    }
  }, []);

  const dropHold = useCallback((sceneId: string) => {
    const q = queueRef.current;
    const held = dropSceneHolds(q.held, sceneId);
    if (held !== q.held) {
      queueRef.current = { ...q, held };
      bump();
    }
  }, []);

  const releaseAll = useCallback(() => {
    const q = queueRef.current;
    const held = releaseAllHoldEntries(q.held);
    if (held !== q.held) {
      queueRef.current = { ...q, held };
      bump();
    }
  }, []);

  useEffect(() => {
    onControls?.({ releaseHold, dropHold, releaseAllHolds: releaseAll });
  }, [onControls, releaseHold, dropHold, releaseAll]);

  cellPxRef.current = stableCellPx(cellPx, cellPxRef.current);
  const stablePx = cellPxRef.current;

  const specsForRunning = useCallback((jobs: Array<RunningJob & { runId: string }>, prev: PublicState | null, next: PublicState) => {
    return specsForJobs(jobs, turns, stablePx, prev, next, endRef.current);
  }, [turns, stablePx]);

  // Synchronous planning on first render of a new seq, so walk specs exist before paint.
  if (state) {
    const seq = events?.seq ?? 0;
    const isNewSeq = seq > 0 && seq !== seenSeqRef.current;
    const isStateOnlyRefresh = events === null;
    try {
      if (isNewSeq) {
        const prev = prevRef.current;
        const behind = Math.max(0, seq - (seenSeqRef.current || 0) - 1);
        const hidden = typeof document !== "undefined" && document.visibilityState === "hidden";
        const reduced = prefersReducedMotion(typeof window !== "undefined" ? window : undefined);
        const jobs = prev && events ? planMotion(prev, state, events) : [];
        motionDebug("batch", { seq, behind, planned: jobs.length, hasPrev: prev !== null, stablePx });

        if (stablePx <= 0) {
          // Defer planning until board has a measured size; consuming seq now would snap forever.
          motionDebug("defer:no-cellpx", { seq });
          // keep prevRef as-is so we can plan when layout settles
        } else {
          const noMotion = snap || prev === null || events === null || shouldSnap(queueRef.current, behind, hidden, reduced) || jobs.length === 0;
          if (noMotion) {
            queueRef.current = clear();
            activeRef.current = new Map();
            endRef.current = {};
            seenSeqRef.current = seq;
            batchPrevRef.current = prev;
            prevRef.current = state;
            motionDebug("snap/no-motion", { seq, snap, behind, hidden, reduced, jobs: jobs.length, stablePx, hasPrev: prev !== null, hasEvents: events !== null });
          } else {
            const prevToken = (id: string) => {
              const t = prev?.tokens.find((tok) => tok.id === id);
              return t ? { zone: t.zone, pos: t.pos, unitId: t.unitId } : null;
            };
            let q = queueRef.current;
            const beforeRunning = new Set(Object.keys(q.running).filter((k) => q.running[k]));
            const plannedRuns: Array<RunningJob & { runId: string }> = [];
            let captureIndex = 0;
            jobs.forEach((job, i) => {
              if (job.kind !== "walk") {
                const id = sceneIds?.[captureIndex];
                captureIndex += 1;
                q = enqueue(q, job, prevToken, id ? [id] : undefined);
                return;
              }
              const runJob: RunningJob & { runId: string } = { ...job, runId: `${seq}:${i}` };
              q = enqueue(q, runJob, prevToken);
              plannedRuns.push(runJob);
            });
            // attach runIds to running jobs if missing
            for (const [k, r] of Object.entries(q.running)) {
              if (r && !(r as RunningJob & { runId?: string }).runId) {
                const match = plannedRuns.find((j) => keyOf(j.unitTokenIds) === k);
                q = { ...q, running: { ...q.running, [k]: match ? { ...r, runId: match.runId } as RunningJob : r } };
              }
            }
            if (q.dropped) {
              q = clear();
              activeRef.current = new Map();
              endRef.current = {};
              motionDebug("dropped queue", { seq });
            } else {
              const running = Object.values(q.running).filter((j): j is RunningJob => j !== null).map((j) => {
                const jr = j as RunningJob & { runId?: string };
                return { ...j, runId: jr.runId ?? `${seq}:running:${keyOf(j.unitTokenIds)}` };
              });
              const newRunning = running.filter((j) => !beforeRunning.has(keyOf(j.unitTokenIds)));
              const newSpecs = specsForRunning(newRunning, prev, state);
              const merged = new Map<string, ActiveWalk>(activeRef.current);
              for (const [k, v] of merged.entries()) {
                if (!q.running[v.specBase.jobKey]) merged.delete(k);
              }
              for (const [k, v] of newSpecs.entries()) merged.set(k, v);
              activeRef.current = merged;
              batchPrevRef.current = prev;
              motionDebug("specs created", { seq, newSpecs: newSpecs.size, active: merged.size, keys: [...newSpecs.keys()] });
            }
            queueRef.current = q;
            seenSeqRef.current = seq;
            prevRef.current = state;
          }
        }
      } else if (isStateOnlyRefresh) {
        if (snap) {
          // Reset without remounting the board: clear any in-flight walks and start motion cleanly.
          queueRef.current = clear();
          activeRef.current = new Map();
          endRef.current = {};
          seenSeqRef.current = 0;
          batchPrevRef.current = state;
          motionDebug("snap/state-refresh", { stablePx });
        }
        prevRef.current = state;
      } else {
        // same seq, no-op; keep refs current
        prevRef.current = state;
      }
    } catch (err) {
      console.error("motion plan failed", err);
      queueRef.current = clear();
      activeRef.current = new Map();
      endRef.current = {};
      batchPrevRef.current = prevRef.current;
      prevRef.current = state;
      seenSeqRef.current = events?.seq ?? seenSeqRef.current;
    }
  }

  // Safety net: never leave a victim stuck on its old square for more than 6 s.
  const heldCount = hasHolds(queueRef.current.held) ? Object.keys(queueRef.current.held).length : 0;
  useEffect(() => {
    if (heldCount === 0) return;
    const timer = window.setTimeout(() => {
      if (!hasHolds(queueRef.current.held)) return;
      console.error("kill scene hold timed out; released all holds");
      releaseAll();
    }, HOLD_TIMEOUT_MS);
    return () => window.clearTimeout(timer);
  }, [heldCount, releaseAll]);

  const onDone = useCallback((runId: string) => {
    try {
      // find jobKey by runId
      let jobKey: string | null = null;
      for (const [, a] of activeRef.current.entries()) {
        if (a.specBase.runId === runId) { jobKey = a.specBase.jobKey; break; }
      }
      if (!jobKey) {
        motionDebug("done ignored (unknown runId)", { runId });
        return;
      }
      const running = queueRef.current.running[jobKey] as (RunningJob & { runId?: string }) | null;
      if (!running) {
        motionDebug("done ignored (no running job)", { runId, jobKey });
        return;
      }
      if (running.runId && running.runId !== runId) {
        motionDebug("done ignored (stale runId)", { runId, jobKey, current: running.runId });
        return;
      }
      const finishedJob = queueRef.current.running[jobKey] ?? null;
      for (const [, a] of activeRef.current.entries()) {
        if (a.specBase.jobKey === jobKey) {
          endRef.current[jobKey] = { point: { x: 50, y: 50 } };
          break;
        }
      }
      const res = finish(queueRef.current, jobKey);
      queueRef.current = res.queue;
      if (finishedJob && onJobFinished) onJobFinished(finishedJob);

      const merged = new Map<string, ActiveWalk>();
      for (const [k, v] of activeRef.current.entries()) {
        if (v.specBase.jobKey !== jobKey) merged.set(k, v);
      }
      const nextJob = queueRef.current.running[jobKey] as (RunningJob & { runId?: string }) | null;
      if (nextJob && state) {
        const nextRunId = nextJob.runId ?? `${runId}:next`;
        const nextSpecs = specsForRunning([{ ...nextJob, runId: nextRunId }], batchPrevRef.current, state);
        // ensure running has runId
        queueRef.current = { ...queueRef.current, running: { ...queueRef.current.running, [jobKey]: { ...nextJob, runId: nextRunId } as RunningJob } };
        for (const [k, v] of nextSpecs.entries()) merged.set(k, v);
      }
      const anyRunning = Object.values(queueRef.current.running).some(Boolean);
      if (!anyRunning) {
        endRef.current = {};
        motionDebug("active cleared");
      }
      activeRef.current = merged;
      bump();
    } catch (err) {
      console.error("motion finish failed", err);
      queueRef.current = clear();
      activeRef.current = new Map();
      endRef.current = {};
      bump();
    }
  }, [state, onJobFinished, specsForRunning]);

  if (!state) {
    return { displayState: { code: "", phase: "lobby", players: [null, null, null, null], spectators: [], tokens: [], landedThisTurn: [], turn: null, hostSeat: null, lastRoll: null, places: [], removePrompt: null, legal: null }, walks: new Map(), busy: false, releaseHold, dropHold, releaseAllHolds: releaseAll };
  }

  const displayState = applyHolds(state, batchPrevRef.current, queueRef.current.held);
  const walks = new Map<string, WalkSpec>();
  for (const [key, active] of activeRef.current.entries()) {
    walks.set(key, { ...active.specBase, onDone });
  }
  return { displayState, walks, busy: walks.size > 0, releaseHold, dropHold, releaseAllHolds: releaseAll };
}
