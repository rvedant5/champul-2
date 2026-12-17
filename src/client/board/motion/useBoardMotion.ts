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
import { prefersReducedMotion } from "./reducedMotion";

export interface WalkSpec {
  key: string; // unit lookup key
  jobKey: string; // queue/running key
  unitTokenIds: string[];
  cells: Coord[];
  translate: Array<{ dx: number; dy: number }>;
  hop: number[];
  stepMs: number;
  totalMs: number;
  delayMs: number;
  onDone: (jobKey: string) => void;
}

export interface BoardMotion {
  displayState: PublicState;
  walks: Map<string, WalkSpec>;
  busy: boolean;
}

interface ActiveWalk {
  job: RunningJob;
  specBase: Omit<WalkSpec, "onDone">;
}

interface StartOverride {
  point: { x: number; y: number };
}

const keyOf = (ids: readonly string[]): string => [...ids].sort().join("|");

export function makeWalkSpec(
  job: RunningJob,
  turns: number,
  cellPx: number,
  prevState: PublicState | null,
  nextState: PublicState,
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
  return { key: keyOf(ids), jobKey, unitTokenIds: ids, cells: timeline.cells, translate, hop, stepMs: timeline.stepMs, totalMs: timeline.totalMs, delayMs };
}

export function specsForJobs(
  jobs: RunningJob[],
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
      const specBase = makeWalkSpec(job, turns, cellPx, prevState, nextState, 0, target.unitTokenIds, startOverrides?.[keyOf(job.unitTokenIds)] ?? null);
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
  onJobFinished?: (job: RunningJob) => void;
}): BoardMotion {
  const { state, events, snap, turns, cellPx, onJobFinished } = args;
  const prevRef = useRef<PublicState | null>(null);
  const batchPrevRef = useRef<PublicState | null>(null);
  const queueRef = useRef<QueueState>(clear());
  const activeRef = useRef<Map<string, ActiveWalk>>(new Map());
  const seenSeqRef = useRef<number>(0);
  const endRef = useRef<Record<string, StartOverride>>({});
  const [tick, setTick] = useState(0);

  const specsForRunning = useCallback((jobs: RunningJob[], prev: PublicState | null, next: PublicState) => {
    return specsForJobs(jobs, turns, cellPx, prev, next, endRef.current);
  }, [turns, cellPx]);

  useEffect(() => {
    if (!state) return;
    try {
      const batch = events;
      const seq = batch?.seq ?? 0;
      if (seq > 0 && seq === seenSeqRef.current) {
        // layout changed: recompute only if not currently animating; if animating, keep specs to avoid restart
        if (activeRef.current.size === 0) {
          // nothing running
        }
        setTick((t) => t + 1);
        return;
      }

      const prev = prevRef.current;
      const behind = seq > 0 ? Math.max(0, seq - (seenSeqRef.current || 0) - 1) : 0;
      const hidden = typeof document !== "undefined" && document.visibilityState === "hidden";
      const reduced = prefersReducedMotion(typeof window !== "undefined" ? window : undefined);
      const jobs = prev && batch ? planMotion(prev, state, batch) : [];
      const noMotion = snap || prev === null || batch === null || cellPx <= 0 || shouldSnap(queueRef.current, behind, hidden, reduced) || jobs.length === 0;

      if (noMotion) {
        queueRef.current = clear();
        activeRef.current = new Map();
        endRef.current = {};
        seenSeqRef.current = seq || seenSeqRef.current;
        batchPrevRef.current = prev;
        prevRef.current = state;
        setTick((t) => t + 1);
        return;
      }

      const prevToken = (id: string) => {
        const t = prev?.tokens.find((tok) => tok.id === id);
        return t ? { zone: t.zone, pos: t.pos, unitId: t.unitId } : null;
      };
      let q = queueRef.current;
      const beforeRunning = new Set(Object.keys(q.running).filter((k) => q.running[k]));
      for (const job of jobs) q = enqueue(q, job, prevToken);
      if (q.dropped) {
        q = clear();
        activeRef.current = new Map();
        endRef.current = {};
      } else {
        const running = Object.values(q.running).filter((j): j is RunningJob => j !== null);
        const newRunning = running.filter((j) => !beforeRunning.has(keyOf(j.unitTokenIds)));
        const newSpecs = specsForRunning(newRunning, prev, state);
        // keep existing specs for already-running jobs
        const merged = new Map<string, ActiveWalk>(activeRef.current);
        // drop specs whose jobs no longer running
        for (const [k, v] of merged.entries()) {
          if (!q.running[v.specBase.jobKey]) merged.delete(k);
        }
        for (const [k, v] of newSpecs.entries()) merged.set(k, v);
        activeRef.current = merged;
        batchPrevRef.current = prev; // prev for this batch (used for holds)
      }
      queueRef.current = q;
      seenSeqRef.current = seq;
      prevRef.current = state;
      setTick((t) => t + 1);
    } catch (err) {
      console.error("motion plan failed", err);
      queueRef.current = clear();
      activeRef.current = new Map();
      endRef.current = {};
      batchPrevRef.current = prevRef.current;
      prevRef.current = state;
      seenSeqRef.current = events?.seq ?? seenSeqRef.current;
      setTick((t) => t + 1);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, events?.seq, snap, cellPx, turns, specsForRunning]);

  const onDone = useCallback((jobKey: string) => {
    try {
      if (!queueRef.current.running[jobKey]) return;
      const finishedJob = queueRef.current.running[jobKey] ?? null;
      // remember end position for chained next job
      for (const [, a] of activeRef.current.entries()) {
        if (a.specBase.jobKey === jobKey) {
          endRef.current[jobKey] = { point: { x: 50, y: 50 } };
          break;
        }
      }
      const res = finish(queueRef.current, jobKey);
      queueRef.current = res.queue;
      if (finishedJob && onJobFinished) onJobFinished(finishedJob);

      // remove finished spec(s) for this jobKey, add next job spec if any
      const merged = new Map<string, ActiveWalk>();
      for (const [k, v] of activeRef.current.entries()) {
        if (v.specBase.jobKey !== jobKey) merged.set(k, v);
      }
      const nextJob = queueRef.current.running[jobKey];
      if (nextJob && state) {
        const nextSpecs = specsForRunning([nextJob], batchPrevRef.current, state);
        for (const [k, v] of nextSpecs.entries()) merged.set(k, v);
      }
      // if no running jobs remain, clear batchPrevRef hold context
      const anyRunning = Object.values(queueRef.current.running).some(Boolean);
      if (!anyRunning) {
        endRef.current = {};
        // keep batchPrevRef as-is; holds cleared by finish()
      }
      activeRef.current = merged;
      setTick((t) => t + 1);
    } catch (err) {
      console.error("motion finish failed", err);
      queueRef.current = clear();
      activeRef.current = new Map();
      endRef.current = {};
      setTick((t) => t + 1);
    }
  }, [state, onJobFinished, specsForRunning]);

  if (!state) {
    return { displayState: { code: "", phase: "lobby", players: [null, null, null, null], spectators: [], tokens: [], landedThisTurn: [], turn: null, hostSeat: null, lastRoll: null, places: [], removePrompt: null, legal: null }, walks: new Map(), busy: false };
  }

  const displayState = applyHolds(state, batchPrevRef.current, queueRef.current.held);
  const walks = new Map<string, WalkSpec>();
  for (const [key, active] of activeRef.current.entries()) {
    walks.set(key, { ...active.specBase, onDone });
  }
  void tick;
  return { displayState, walks, busy: walks.size > 0 };
}
