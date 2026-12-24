/** Pure hold-gating rules: a victim waits for BOTH the capturing walk and its cutscene. */
import { MOTION } from "./config";

export const HOLD_TIMEOUT_MS = MOTION.HOLD_TIMEOUT_MS;

export interface HoldGate {
  until?: string;
  scenes?: string[];
  walkDone?: boolean;
}

export function readyToRelease(hold: HoldGate): boolean {
  return hold.walkDone === true && (hold.scenes?.length ?? 0) === 0;
}

/** Attach a scene id to holds belonging to the captured tokens. */
export function withScene<T extends HoldGate>(
  held: Record<string, T>,
  tokenIds: readonly string[],
  sceneId: string | null,
): Record<string, T> {
  if (!sceneId || tokenIds.length === 0) return held;
  let changed = false;
  const out: Record<string, T> = { ...held };
  for (const id of tokenIds) {
    const hold = out[id];
    if (!hold) continue;
    const scenes = hold.scenes ?? [];
    if (scenes.includes(sceneId)) continue;
    changed = true;
    out[id] = { ...hold, scenes: [...scenes, sceneId], walkDone: false };
  }
  return changed ? out : held;
}

/** Mark holds waiting on `untilKey` as landed; only release those with no scene left. */
export function withWalkDone<T extends HoldGate>(held: Record<string, T>, untilKey: string): Record<string, T> {
  let changed = false;
  const out: Record<string, T> = {};
  for (const [tokenId, hold] of Object.entries(held)) {
    if (hold.until !== untilKey) {
      out[tokenId] = hold;
      continue;
    }
    changed = true;
    const updated = { ...hold, walkDone: true };
    if (!readyToRelease(updated)) out[tokenId] = updated;
  }
  return changed ? out : held;
}

/** A scene ended or was skipped: release only holds whose walk has also landed. */
export function releaseSceneHolds<T extends HoldGate>(held: Record<string, T>, sceneId: string): Record<string, T> {
  let changed = false;
  const out: Record<string, T> = {};
  for (const [tokenId, hold] of Object.entries(held)) {
    const scenes = hold.scenes ?? [];
    if (!scenes.includes(sceneId)) {
      out[tokenId] = hold;
      continue;
    }
    changed = true;
    const updated = { ...hold, scenes: scenes.filter((id) => id !== sceneId) };
    if (!readyToRelease(updated)) out[tokenId] = updated;
  }
  return changed ? out : held;
}

/** A scene was dropped (snap, hidden, collapsed to toast): release its holds immediately. */
export function dropSceneHolds<T extends HoldGate>(held: Record<string, T>, sceneId: string): Record<string, T> {
  let changed = false;
  const out: Record<string, T> = {};
  for (const [tokenId, hold] of Object.entries(held)) {
    if ((hold.scenes ?? []).includes(sceneId)) {
      changed = true;
      continue;
    }
    out[tokenId] = hold;
  }
  return changed ? out : held;
}

export function releaseAllHolds<T extends HoldGate>(held: Record<string, T>): Record<string, T> {
  return Object.keys(held).length === 0 ? held : {};
}

export function hasHolds(held: Record<string, HoldGate>): boolean {
  return Object.keys(held).length > 0;
}
