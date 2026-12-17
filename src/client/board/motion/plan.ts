import type { Coord, Seat } from "../../../shared/types";
import type { EventBatch, PublicState } from "../../../shared/room/protocol";

export type UnitKey = string;

export interface WalkJob {
  kind: "walk";
  unitTokenIds: string[];
  path: Coord[]; // SOURCE coordinates, start..end inclusive
  startSlotFrom: "prev" | "center";
  seat: Seat;
}

export interface HoldJob {
  kind: "hold";
  tokenIds: string[];
  until: "walk-end"; // victims stay where they were until the capturing walk finishes
  capturedBy: string[];
}

export type MotionJob = WalkJob | HoldJob;

export const idKey = (ids: readonly string[]): UnitKey => [...ids].sort().join("|");

export function planMotion(
  prev: PublicState | null,
  _next: PublicState,
  batch: EventBatch | null,
): MotionJob[] {
  if (prev === null || batch === null) return [];

  const jobs: MotionJob[] = [];
  let lastMover: string[] | null = null;

  for (const event of batch.events) {
    if (event.type === "move") {
      if (event.path.length < 2) continue;
      const unitTokenIds = [...event.tokenIds].sort();
      jobs.push({
        kind: "walk",
        unitTokenIds,
        path: event.path.map((coord) => [coord[0], coord[1]] as Coord),
        startSlotFrom: "prev",
        seat: event.seat,
      });
      lastMover = unitTokenIds;
      continue;
    }

    if (event.type === "capture") {
      if (lastMover === null) continue;
      jobs.push({
        kind: "hold",
        tokenIds: [...event.victimIds].sort(),
        until: "walk-end",
        capturedBy: [...lastMover],
      });
    }
  }

  return jobs;
}
