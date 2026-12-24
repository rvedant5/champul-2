import type { EventBatch } from "../../shared/room/protocol";
import type { Seat } from "../../shared/types";
import { MOTION } from "../board/motion/config";
import type { SoundId } from "./sounds";

export interface SoundCue {
  sound: SoundId;
  atMs: number;
  variant?: number;
}

export interface ScheduleCtx {
  viewerSeat: Seat | null;
  reducedMotion: boolean;
}

/** One hop per square after the first, starting at 0 and spaced by stepMs. */
export function hopTimes(steps: number, stepMs: number): number[] {
  const n = Number.isFinite(steps) ? Math.max(0, Math.floor(steps)) : 0;
  const dt = Number.isFinite(stepMs) ? Math.max(0, stepMs) : 0;
  return Array.from({ length: n }, (_, i) => i * dt);
}

export const walkEndMs = (steps: number): number => Math.min(Math.max(0, steps) * MOTION.STEP_MS, MOTION.MAX_WALK_MS);

/** `droppedCaptureIds` holds scene ids (`seq:index`) whose cutscene was dropped or collapsed to a toast. */
export function soundsForBatch(
  batch: EventBatch | null,
  ctx: ScheduleCtx,
  droppedCaptureIds?: ReadonlySet<string>,
): SoundCue[] {
  if (batch === null) return [];
  const out: SoundCue[] = [];
  let lastWalkSteps = 0;
  let captureIndex = 0;

  for (const event of batch.events) {
    switch (event.type) {
      case "roll":
        out.push({ sound: "roll", atMs: 0 });
        break;
      case "move": {
        const steps = Math.max(0, event.path.length - 1);
        lastWalkSteps = steps;
        if (ctx.reducedMotion) break;
        hopTimes(steps, MOTION.STEP_MS).forEach((atMs, variant) => {
          out.push({ sound: "hop", atMs, variant });
        });
        break;
      }
      case "turn":
        if (ctx.viewerSeat !== null && event.seat === ctx.viewerSeat) out.push({ sound: "turn", atMs: 0 });
        break;
      case "capture": {
        // Played at impact by KillScene; only fall back here when the scene was dropped/toast.
        const sceneId = `${batch.seq}:${captureIndex++}`;
        if (droppedCaptureIds?.has(sceneId)) out.push({ sound: "capture", atMs: walkEndMs(lastWalkSteps) });
        break;
      }
      case "goal":
        out.push({ sound: "goal", atMs: walkEndMs(lastWalkSteps) });
        break;
      case "merge":
        out.push({ sound: "merge", atMs: 0 });
        break;
      case "split":
        out.push({ sound: "split", atMs: 0 });
        break;
      case "finish":
        out.push({ sound: "finish", atMs: 0 });
        break;
      default:
        break;
    }
  }
  return out;
}
