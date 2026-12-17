import type { Coord } from "../../../shared/types";
import { rotateCoord } from "../rotate";
import { MOTION } from "./config";

export interface Point {
  x: number;
  y: number;
}

export interface WalkTimeline {
  cells: Coord[];
  stepMs: number;
  totalMs: number;
}

export function walkTimeline(path: Coord[], turns: number): WalkTimeline {
  const cells = path.map((coord) => rotateCoord(coord, turns));
  const steps = Math.max(0, path.length - 1);
  const stepMs = steps <= 0 ? 0 : Math.min(MOTION.STEP_MS, MOTION.MAX_WALK_MS / steps);
  return { cells, stepMs, totalMs: stepMs * steps };
}

function cellCenter(cell: Coord, cellPx: number): { x: number; y: number } {
  return { x: (cell[1] + 0.5) * cellPx, y: (cell[0] + 0.5) * cellPx };
}

function pointPx(cell: Coord, point: Point, cellPx: number): { x: number; y: number } {
  return { x: (cell[1] + point.x / 100) * cellPx, y: (cell[0] + point.y / 100) * cellPx };
}

/** Pixel offsets relative to the final resting position (last is {dx:0,dy:0}). */
export function walkOffsets(args: {
  cells: Coord[];
  cellPx: number;
  finalPoint: Point;
  finalCell: Coord;
  startPoint: Point | null;
  hopPx: number;
}): { translate: Array<{ dx: number; dy: number }>; hop: number[] } {
  const { cells, cellPx, finalPoint, finalCell, startPoint, hopPx } = args;
  if (cells.length === 0) return { translate: [], hop: [] };
  const final = pointPx(finalCell, finalPoint, cellPx);

  const translate = cells.map((cell, index) => {
    const at =
      index === 0 && startPoint !== null
        ? pointPx(cell, startPoint, cellPx)
        : index === cells.length - 1
          ? pointPx(cell, finalPoint, cellPx)
          : cellCenter(cell, cellPx);
    return { dx: at.x - final.x, dy: at.y - final.y };
  });

  // Last offset must be exact.
  if (translate.length > 0) {
    translate[translate.length - 1] = { dx: 0, dy: 0 };
  }

  const hop = cells.map((_, index) => (index === cells.length - 1 ? 0 : hopPx));
  return { translate, hop };
}

export function doubleDelayMs(index: number): number {
  return index * MOTION.DOUBLE_STAGGER_MS;
}
