import type { PublicState } from "../../../shared/room/protocol";
import type { Token } from "../../../shared/types";
import type { WalkJob } from "./plan";
import { idKey } from "./plan";

export interface MatchedWalk {
  key: string;
  unitTokenIds: string[];
  job: WalkJob;
}

/** Match a walk job to current units by token ids (handles auto-split on landing). */
export function matchUnits(
  units: readonly { tokenIds: readonly string[] }[],
  job: WalkJob,
): MatchedWalk[] {
  const wanted = new Set(job.unitTokenIds);
  const matches = units.filter((unit) => unit.tokenIds.some((id) => wanted.has(id)));
  if (matches.length === 0) return [];

  // Exact match preferred (normal case).
  const exact = matches.find((unit) => idKey(unit.tokenIds) === idKey(job.unitTokenIds));
  if (exact) {
    return [{ key: idKey(exact.tokenIds), unitTokenIds: [...exact.tokenIds].sort(), job }];
  }

  // Fallback: split/changed units that still contain mover ids.
  return matches.map((unit) => ({ key: idKey(unit.tokenIds), unitTokenIds: [...unit.tokenIds].sort(), job }));
}

export interface HoldEntry {
  until: string;
  prev: Pick<Token, "zone" | "pos" | "unitId">;
}

/** Restore held victim tokens to their previous positions until capture lands. */
export function applyHolds(
  state: PublicState,
  prev: PublicState | null,
  held: Record<string, HoldEntry | { until: string }>,
): PublicState {
  const heldIds = Object.keys(held);
  if (heldIds.length === 0) return state;

  const prevById = new Map<string, Token>();
  for (const token of (prev?.tokens ?? [])) prevById.set(token.id, token);

  let changed = false;
  const tokens = state.tokens.map((token) => {
    const hold = held[token.id] as HoldEntry | { until: string } | undefined;
    if (!hold) return token;
    const before = "prev" in hold ? hold.prev : prevById.get(token.id);
    if (!before) return token;
    if (before.zone === token.zone && before.pos === token.pos && before.unitId === token.unitId) return token;
    changed = true;
    return { ...token, zone: before.zone, pos: before.pos, unitId: before.unitId };
  });

  return changed ? { ...state, tokens } : state;
}
