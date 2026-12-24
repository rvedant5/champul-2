import { SEAT_NAMES } from "../../shared/board";
import type { EventBatch, PublicState } from "../../shared/room/protocol";
import type { Seat } from "../../shared/types";
import { MOTION } from "../board/motion/config";

export type ColorKey = "red" | "blue" | "yellow" | "green";
export const COLOR_KEYS: readonly ColorKey[] = ["red", "blue", "yellow", "green"];

export interface KillVictim {
  seat: Seat;
  name: string;
  color: ColorKey;
  count: number;
}

export interface KillScene {
  id: string;
  seq: number;
  killerSeat: Seat;
  killerName: string;
  killerColor: ColorKey;
  victims: KillVictim[];
  totalVictims: number;
  /** Sorted mover token ids of the walk that must land before this scene plays. */
  moverKey?: string;
}

export interface SceneQueue {
  current: KillScene | null;
  waiting: KillScene[];
  toasts: KillScene[];
}

export const emptySceneQueue = (): SceneQueue => ({ current: null, waiting: [], toasts: [] });
export const MAX_TOASTS = 2;

const nameOf = (state: PublicState, seat: Seat): string => {
  const name = state.players[seat]?.name?.trim();
  return name && name.length > 0 ? name : SEAT_NAMES[seat];
};

/** One scene per capture event, victims grouped by seat (a killed double = count 2). */
export function scenesFromBatch(batch: EventBatch | null, state: PublicState): KillScene[] {
  if (batch === null) return [];
  const out: KillScene[] = [];
  let lastMoverKey: string | undefined;
  let captureIndex = 0;

  for (const event of batch.events) {
    if (event.type === "move") {
      lastMoverKey = [...event.tokenIds].sort().join("|");
      continue;
    }
    if (event.type !== "capture") continue;

    const groups = new Map<Seat, number>();
    for (const victimSeat of event.victimSeats) {
      groups.set(victimSeat, (groups.get(victimSeat) ?? 0) + 1);
    }
    const victims: KillVictim[] = [...groups.entries()].map(([seat, count]) => ({
      seat,
      name: nameOf(state, seat),
      color: COLOR_KEYS[seat],
      count,
    }));
    out.push({
      id: `${batch.seq}:${captureIndex++}`,
      seq: batch.seq,
      killerSeat: event.seat,
      killerName: nameOf(state, event.seat),
      killerColor: COLOR_KEYS[event.seat],
      victims,
      totalVictims: event.victimIds.length,
      moverKey: lastMoverKey,
    });
  }
  return out;
}

/** At most current + 1 waiting full scene; later scenes collapse to toasts. */
export function enqueueScene(q: SceneQueue, scene: KillScene): SceneQueue {
  if (q.current === null) return { ...q, current: scene };
  if (q.waiting.length < 1) return { ...q, waiting: [...q.waiting, scene] };
  return { ...q, toasts: [...q.toasts, scene].slice(-MAX_TOASTS) };
}

export function startNext(q: SceneQueue): SceneQueue {
  if (q.current !== null || q.waiting.length === 0) return q;
  const [next, ...waiting] = q.waiting;
  return { ...q, current: next, waiting };
}

export function finishCurrent(q: SceneQueue): SceneQueue {
  if (q.current === null) return q;
  return startNext({ ...q, current: null });
}

export function skipCurrent(q: SceneQueue): SceneQueue {
  return startNext({ ...q, current: null });
}

/** Drop scenes on catch-up, hidden tab, or snap so a reconnect never replays old kills. */
export function shouldSkipAll(batchesBehind: number, hidden: boolean, snap: boolean): boolean {
  return batchesBehind > MOTION.SNAP_IF_BATCHES_BEHIND || hidden || snap;
}

const victimPhrase = (victim: KillVictim): string => `${victim.name}${victim.count > 1 ? ` x${victim.count}` : ""}`;

/** "Ann killed Ben", "Ann killed Ben x2", or "Ann killed Ben and Cara". */
export function sceneBanner(scene: KillScene): string {
  if (scene.victims.length === 0) return `${scene.killerName} killed someone`;
  const parts = scene.victims.slice(0, 2).map(victimPhrase);
  return `${scene.killerName} killed ${parts.length === 2 ? `${parts[0]} and ${parts[1]}` : parts[0]}`;
}

/** One-line banner for collapsed scenes: "Ann killed Ben's Blue slime". */
export function toastText(scene: KillScene): string {
  const victim = scene.victims[0];
  if (!victim) return `${scene.killerName} killed someone`;
  const colorWord = SEAT_NAMES[victim.seat];
  const noun = victim.count > 1 ? `${colorWord} slimes x${victim.count}` : `${colorWord} slime`;
  const suffix = scene.victims.length > 1 ? ` and ${scene.victims.length - 1} more` : "";
  return `${scene.killerName} killed ${victim.name}'s ${noun}${suffix}`;
}
