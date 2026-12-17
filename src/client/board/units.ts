import { GOAL, SEAT_COLOR_KEYS } from "../../shared/board";
import { tokenCoord } from "../../shared/engine/occupancy";
import type { PublicState } from "../../shared/room/protocol";
import type { Coord, Seat, Token } from "../../shared/types";
import { rotateCoord } from "./rotate";

export type ColorKey = (typeof SEAT_COLOR_KEYS)[number];

export interface BoardUnit {
  key: string;
  seat: Token["seat"];
  color: ColorKey;
  tokenIds: string[];
  isDouble: boolean;
  coord: Coord;
  inGoal: boolean;
}

export interface PlacedUnit extends BoardUnit {
  cell: Coord;
  slot: number;
  slotCount: number;
}

export interface GoalPile {
  seat: Seat;
  color: ColorKey;
  count: number;
}

interface Candidate extends BoardUnit {
  cell: Coord;
}

const cellKey = (coord: Coord): string => `${coord[0]},${coord[1]}`;

function makeUnit(tokens: Token[], key: string, isDouble: boolean): BoardUnit | null {
  const first = tokens[0];
  if (first === undefined) return null;
  const inGoal = first.zone === "goal";
  const coord = inGoal ? GOAL : tokenCoord(first);
  if (coord === null) return null;

  return {
    key,
    seat: first.seat,
    color: SEAT_COLOR_KEYS[first.seat],
    tokenIds: tokens.map((token) => token.id).sort((a, b) => a.localeCompare(b)),
    isDouble,
    coord: [coord[0], coord[1]],
    inGoal,
  };
}

/** Singles are separate units; tokens sharing a unitId form one double. */
export function boardUnits(state: PublicState): BoardUnit[] {
  const merged = new Map<string, Token[]>();

  for (const token of state.tokens) {
    if (token.zone === "removed" || token.unitId === null) continue;
    const group = merged.get(token.unitId) ?? [];
    group.push(token);
    merged.set(token.unitId, group);
  }

  const units: BoardUnit[] = [];
  for (const token of state.tokens) {
    if (token.zone === "removed" || token.unitId !== null) continue;
    const unit = makeUnit([token], `single:${token.id}`, false);
    if (unit !== null) units.push(unit);
  }

  for (const [unitId, tokens] of merged) {
    const sorted = [...tokens].sort((a, b) => a.id.localeCompare(b.id));
    const isDouble = sorted.length >= 2;
    const key = isDouble ? `unit:${unitId}` : `single:${sorted[0].id}`;
    const unit = makeUnit(sorted, key, isDouble);
    if (unit !== null) units.push(unit);
  }

  return units.sort((a, b) => a.seat - b.seat || a.key.localeCompare(b.key));
}

function compareUnits(a: BoardUnit, b: BoardUnit): number {
  if (a.inGoal !== b.inGoal) return a.inGoal ? -1 : 1;
  if (a.seat !== b.seat) return a.seat - b.seat;
  return a.tokenIds.join(",").localeCompare(b.tokenIds.join(","));
}

function compareCells(a: string, b: string): number {
  const [aRow, aCol] = a.split(",").map(Number);
  const [bRow, bCol] = b.split(",").map(Number);
  return aRow - bRow || aCol - bCol;
}

/** Goal tokens are drawn as seat piles, not normal movable units. */
export function goalPiles(units: readonly BoardUnit[]): GoalPile[] {
  const counts = new Map<Seat, GoalPile>();
  for (const unit of units) {
    if (!unit.inGoal) continue;
    const existing = counts.get(unit.seat);
    const count = unit.tokenIds.length;
    if (existing === undefined) {
      counts.set(unit.seat, { seat: unit.seat, color: unit.color, count });
    } else {
      existing.count += count;
    }
  }
  return [...counts.values()].sort((a, b) => a.seat - b.seat);
}

/** Count of a seat's tokens that have reached the goal. */
export function goalCount(state: PublicState, seat: Seat): number {
  let count = 0;
  for (const token of state.tokens) {
    if (token.seat === seat && token.zone === "goal") count += 1;
  }
  return count;
}

/** Rotate on-board cells, then assign stable slots; goal units are excluded. */
export function placeUnits(units: readonly BoardUnit[], turns: number): PlacedUnit[] {
  const groups = new Map<string, Candidate[]>();

  for (const unit of units) {
    if (unit.inGoal) continue;
    const cell = rotateCoord(unit.coord, turns);
    const key = cellKey(cell);
    const group = groups.get(key) ?? [];
    group.push({ ...unit, cell });
    groups.set(key, group);
  }

  const placed: PlacedUnit[] = [];
  for (const key of [...groups.keys()].sort(compareCells)) {
    const group = (groups.get(key) ?? []).sort(compareUnits);
    group.forEach((candidate, slot) => {
      placed.push({ ...candidate, slot, slotCount: group.length });
    });
  }

  return placed;
}
