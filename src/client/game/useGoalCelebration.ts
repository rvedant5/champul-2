import { useEffect, useRef, useState } from "react";
import type { EventBatch } from "../../shared/room/protocol";
import { walkEndMs } from "../audio/schedule";
import { MOTION } from "../board/motion/config";
import { prefersReducedMotion } from "../board/motion/reducedMotion";
import { sparkleSpec, type SparkleSpec } from "../board/sparkle";

export interface GoalCelebration {
  key: number;
  sparkles: SparkleSpec[] | null;
  popBadge: boolean;
}

const none = (key: number): GoalCelebration => ({ key, sparkles: null, popBadge: false });

/** Fires once per goal batch, after the capturing walk lands (reduced motion: badge change only). */
export function useGoalCelebration(events: EventBatch | null, snap: boolean): GoalCelebration {
  const [celebration, setCelebration] = useState<GoalCelebration>(() => none(0));
  const lastSeqRef = useRef(0);

  useEffect(() => {
    if (events === null) {
      lastSeqRef.current = 0;
      setCelebration((c) => none(c.key));
      return;
    }
    if (events.seq <= lastSeqRef.current) return;
    lastSeqRef.current = events.seq;
    if (snap) return;

    let steps = 0;
    let goals = 0;
    for (const event of events.events) {
      if (event.type === "move") steps = Math.max(0, event.path.length - 1);
      if (event.type === "goal") goals += 1;
    }
    if (goals === 0) return;

    const reduced = prefersReducedMotion(typeof window !== "undefined" ? window : undefined);
    const delay = reduced ? 0 : walkEndMs(steps);
    let endTimer: number | null = null;
    const startTimer = window.setTimeout(() => {
      setCelebration((c) => ({ key: c.key + 1, sparkles: reduced ? null : sparkleSpec(events.seq), popBadge: true }));
      endTimer = window.setTimeout(() => {
        setCelebration((c) => none(c.key));
      }, reduced ? MOTION.GOAL_POP_MS : MOTION.GOAL_SPARKLE_MS);
    }, delay);

    return () => {
      window.clearTimeout(startTimer);
      if (endTimer !== null) window.clearTimeout(endTimer);
    };
  }, [events, snap]);

  return celebration;
}
