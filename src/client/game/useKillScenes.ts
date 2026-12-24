import { useCallback, useEffect, useRef, useState } from "react";
import type { PublicState } from "../../shared/room/protocol";
import { MOTION } from "../board/motion/config";
import { idKey } from "../board/motion/plan";
import type { RunningJob } from "../board/motion/queue";
import { prefersReducedMotion } from "../board/motion/reducedMotion";
import type { MotionControls } from "../board/motion/useBoardMotion";
import type { ClientNet } from "../net/reducer";
import {
  emptySceneQueue,
  enqueueScene,
  finishCurrent,
  scenesFromBatch,
  shouldSkipAll,
  skipCurrent,
  type KillScene,
  type SceneQueue,
} from "./killScene";

export interface KillSceneView {
  current: KillScene | null;
  toasts: KillScene[];
  skip: () => void;
  dismissToast: (id: string) => void;
  onWalkFinished: (job: RunningJob) => void;
  /** Scene ids whose impact sound belongs to soundsForBatch (dropped/toast/reduced). */
  droppedCaptureIds: { current: Set<string> };
}

/** Turns net event batches into cutscenes once per seq, gated on the capturing walk. */
export function useKillScenes(
  net: ClientNet,
  state: PublicState | null,
  motion: { current: MotionControls | null },
  timeScale = 1,
): KillSceneView {
  const [queue, setQueue] = useState<SceneQueue>(emptySceneQueue);
  const [pendingTick, setPendingTick] = useState(0);
  const queueRef = useRef(queue);
  queueRef.current = queue;
  const lastSeqRef = useRef(0);
  const pendingRef = useRef<Set<string>>(new Set());
  const droppedRef = useRef<Set<string>>(new Set());
  const events = net.events;
  const snap = net.snap;

  const closeScene = useCallback((scene: KillScene) => {
    motion.current?.releaseHold(scene.id);
    setQueue((q) => (q.current?.id === scene.id ? finishCurrent(q) : q));
  }, [motion]);

  const skip = useCallback(() => {
    const scene = queueRef.current.current;
    if (!scene) return;
    motion.current?.releaseHold(scene.id);
    setQueue(skipCurrent);
  }, [motion]);

  const dismissToast = useCallback((id: string) => {
    setQueue((q) => ({ ...q, toasts: q.toasts.filter((t) => t.id !== id) }));
  }, []);

  const onWalkFinished = useCallback((job: RunningJob) => {
    if (pendingRef.current.delete(idKey(job.unitTokenIds))) setPendingTick((t) => t + 1);
  }, []);

  useEffect(() => {
    const onVisibility = () => {
      if (typeof document === "undefined" || document.visibilityState !== "hidden") return;
      const scene = queueRef.current.current;
      if (scene) droppedRef.current.add(scene.id);
      pendingRef.current.clear();
      motion.current?.releaseAllHolds();
      setQueue(emptySceneQueue());
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [motion]);

  useEffect(() => {
    if (events === null) {
      if (lastSeqRef.current !== 0) {
        lastSeqRef.current = 0;
        pendingRef.current.clear();
        droppedRef.current.clear();
        motion.current?.releaseAllHolds();
        setQueue(emptySceneQueue());
      }
      return;
    }
    if (events.seq <= lastSeqRef.current) return;
    const prevSeq = lastSeqRef.current;
    lastSeqRef.current = events.seq;
    if (!state) return;

    const scenes = scenesFromBatch(events, state);
    const behind = Math.max(0, events.seq - prevSeq - 1);
    const hidden = typeof document !== "undefined" && document.visibilityState === "hidden";
    const reduced = prefersReducedMotion(typeof window !== "undefined" ? window : undefined);
    if (shouldSkipAll(behind, hidden, snap)) {
      for (const scene of scenes) droppedRef.current.add(scene.id);
      motion.current?.releaseAllHolds();
      pendingRef.current.clear();
      setQueue(emptySceneQueue());
      return;
    }

    let next = queueRef.current;
    let addedPending = false;
    for (const scene of scenes) {
      const before = next;
      next = enqueueScene(next, scene);
      if (next.toasts.length > before.toasts.length || reduced) {
        // No scene impact sound for toast/reduced: soundsForBatch plays it at walk end.
        droppedRef.current.add(scene.id);
      } else if (scene.moverKey) {
        pendingRef.current.add(scene.moverKey);
        addedPending = true;
      }
    }
    if (addedPending) setPendingTick((t) => t + 1);
    setQueue(next);
  }, [events, snap, state, motion]);

  const current = queue.current;
  const waitingForWalk = !!current?.moverKey && pendingRef.current.has(current.moverKey);

  useEffect(() => {
    if (!current || waitingForWalk) return;
    const duration = (prefersReducedMotion(typeof window !== "undefined" ? window : undefined)
      ? MOTION.KILL_REDUCED_MS
      : MOTION.KILL_SCENE_MS) * timeScale;
    const scene = queueRef.current.current;
    if (!scene) return;
    const timer = window.setTimeout(() => closeScene(scene), duration);
    return () => window.clearTimeout(timer);
  }, [current?.id, waitingForWalk, pendingTick, closeScene, timeScale]);

  return { current, toasts: queue.toasts, skip, dismissToast, onWalkFinished, droppedCaptureIds: droppedRef };
}
