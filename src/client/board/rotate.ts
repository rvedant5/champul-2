import type { Coord, Seat } from "../../shared/types";

const normalize = (turns: number): number => ((turns % 4) + 4) % 4;

/** Clockwise quarter turns that put the viewer's home at the bottom. */
export function viewTurns(seat: Seat | null): number {
  if (seat === null) return 0;
  return normalize(2 - seat);
}

const clockwise = ([row, col]: Coord): Coord => [col, 4 - row];

export function rotateCoord(coord: Coord, turns: number): Coord {
  let [row, col] = coord;
  for (let i = 0; i < normalize(turns); i += 1) {
    [row, col] = clockwise([row, col]);
  }
  return [row, col];
}

export function unrotateCoord(coord: Coord, turns: number): Coord {
  return rotateCoord(coord, 4 - normalize(turns));
}
