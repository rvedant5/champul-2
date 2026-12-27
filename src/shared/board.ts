import type { Coord, Seat } from "./types";

/** Outer ring, 16 squares, movement order is anti-clockwise. */
export const OUTER_RING: readonly Coord[] = [
  [0, 2],
  [0, 1],
  [0, 0],
  [1, 0],
  [2, 0],
  [3, 0],
  [4, 0],
  [4, 1],
  [4, 2],
  [4, 3],
  [4, 4],
  [3, 4],
  [2, 4],
  [1, 4],
  [0, 4],
  [0, 3],
];

/** Inner ring, 8 squares, movement order is clockwise. */
export const INNER_RING: readonly Coord[] = [
  [1, 1],
  [1, 2],
  [1, 3],
  [2, 3],
  [3, 3],
  [3, 2],
  [3, 1],
  [2, 1],
];

/** Centre lotus. */
export const GOAL: Coord = [2, 2];

/** Outer-ring index of each seat's home square: seat 0-3. */
export const HOME_OUTER_INDEX: readonly [number, number, number, number] = [0, 12, 8, 4];

/** Inner-ring index a seat lands on when stepping in from its gateway: seat 0-3. */
export const INNER_ENTRY_INDEX: readonly [number, number, number, number] = [2, 4, 6, 0];

/** Inner-ring index from which the last step enters the goal: seat 0-3. */
export const GOAL_ENTRY_INDEX: readonly [number, number, number, number] = [1, 3, 5, 7];

export const SEAT_NAMES: readonly [string, string, string, string] = ["Red", "Blue", "Yellow", "Green"];

export const SEAT_COLOR_KEYS: readonly ["red", "blue", "yellow", "green"] = [
  "red",
  "blue",
  "yellow",
  "green",
];

const wrap = (index: number, size: number): number => ((index % size) + size) % size;

/** Outer-ring square at `index`, wrapping both directions. */
export function outerCoord(index: number): Coord {
  return OUTER_RING[wrap(index, OUTER_RING.length)];
}

/** Inner-ring square at `index`, wrapping both directions. */
export function innerCoord(index: number): Coord {
  return INNER_RING[wrap(index, INNER_RING.length)];
}

const HOME_COORDS: readonly Coord[] = HOME_OUTER_INDEX.map((index) => OUTER_RING[index]);

/** Same board square, the one coordinate comparison used outside the engine. */
export function sameCoord(a: Coord, b: Coord): boolean {
  return a[0] === b[0] && a[1] === b[1];
}

/** Stable string key for a board square. */
export function coordKey(coord: Coord): string {
  return `${coord[0]},${coord[1]}`;
}

/** Only the four seat home squares are safe. */
export function isSafeCoord(coord: Coord): boolean {
  return HOME_COORDS.some((home) => sameCoord(home, coord));
}

/** Steps left from `innerPos` to the goal for `seat` (1 means the next step enters). */
export function distanceToGoal(seat: Seat, innerPos: number): number {
  return ((GOAL_ENTRY_INDEX[seat] - innerPos + 8) % 8) + 1;
}
