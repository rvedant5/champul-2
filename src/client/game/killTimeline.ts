/** Pure kill-cutscene timeline (ms from scene mount), shared by UI and sound timing. */
import { MOTION } from "../board/motion/config";

export interface KillTimelineOpts {
  victimCount: number;
  reduced: boolean;
}

export interface KillTimeline {
  lungeFrom: number;
  lungeTo: number;
  impactAt: number;
  dieAt: number;
  dieStagger: number;
  endAt: number;
}

export function killTimeline(opts: KillTimelineOpts): KillTimeline {
  if (opts.reduced) {
    return {
      lungeFrom: 0,
      lungeTo: 0,
      impactAt: 0,
      dieAt: 0,
      dieStagger: 0,
      endAt: MOTION.KILL_REDUCED_MS,
    };
  }
  const impactAt = MOTION.KILL_ZOOM_MS + MOTION.KILL_LUNGE_MS;
  return {
    lungeFrom: MOTION.KILL_ZOOM_MS,
    lungeTo: impactAt,
    impactAt,
    dieAt: impactAt,
    dieStagger: opts.victimCount > 1 ? MOTION.KILL_DIE_STAGGER_MS : 0,
    endAt: MOTION.KILL_SCENE_MS,
  };
}
