import { coordKey, sameCoord } from "../../shared/board";
import type { LegalMove } from "../../shared/engine/moves";
import { idKey } from "../../shared/ids";
import type { ClientMessage, PublicState } from "../../shared/room/protocol";
import type { Coord, Seat } from "../../shared/types";
import type { BoardUnit } from "../board/units";
import { captureAsk, moveMessage } from "./choose";
import { selectedMoves } from "./select";

export interface BankChip {
  index: number;
  value: number;
  bonus: boolean;
  selectable: boolean;
  selected: boolean;
}

export interface CellSelection {
  bankIndex: number | null;
  unit: string[] | null;
  cycle: number;
}

export interface CaptureAsk {
  seats: Seat[];
  move: LegalMove;
}

export interface DestinationInfo {
  cell: Coord;
  path: Coord[];
  kind: "move" | "capture" | "goal" | "choice";
  bankIndex: number;
  rollValue: number;
  bonus: boolean;
}

export interface CellTapResult {
  sel: CellSelection;
  send: ClientMessage | null;
  ask: CaptureAsk | null;
  hint: string | null;
}

interface CellCandidate {
  coord: Coord;
  unit: BoardUnit;
}

export const emptySelection = (bankIndex: number | null): CellSelection => ({ bankIndex, unit: null, cycle: 0 });

export const sameIds = (a: readonly string[], b: readonly string[] | null): boolean =>
  b !== null && a.length === b.length && idKey(a) === idKey(b);

export const sortedIds = (ids: readonly string[]): string[] => [...ids].sort();

export const bankEntry = (state: PublicState, bankIndex: number): { value: number; bonus: boolean } | null => {
  const turn = state.turn;
  if (turn === null) return null;
  return state.players[turn]?.rollBank[bankIndex] ?? null;
};

const movesForUnitAll = (state: PublicState, unit: readonly string[] | null): LegalMove[] =>
  (state.legal?.moves ?? []).filter((move) => sameIds(move.tokenIds, unit));

export const movesForUnit = (state: PublicState, bankIndex: number | null, unit: readonly string[] | null): LegalMove[] =>
  bankIndex === null ? movesForUnitAll(state, unit) : selectedMoves(state, bankIndex).filter((move) => sameIds(move.tokenIds, unit));

const endOf = (move: LegalMove): Coord | null => move.path[move.path.length - 1] ?? null;

export const infoForMove = (state: PublicState, move: LegalMove): DestinationInfo | null => {
  const cell = endOf(move);
  if (cell === null) return null;
  const bank = bankEntry(state, move.bankIndex);
  const kind: DestinationInfo["kind"] = move.entersGoal
    ? "goal"
    : move.capture.kind === "needs_choice"
      ? "choice"
      : move.capture.kind === "captured"
        ? "capture"
        : "move";
  return { cell, path: move.path, kind, bankIndex: move.bankIndex, rollValue: bank?.value ?? 0, bonus: bank?.bonus ?? false };
};

const distinctValues = (state: PublicState, moves: readonly LegalMove[]): number[] => {
  const out: number[] = [];
  for (const move of moves) {
    const v = bankEntry(state, move.bankIndex)?.value;
    if (v !== undefined && !out.includes(v)) out.push(v);
  }
  return out;
};

const lowestIndexForValue = (state: PublicState, moves: readonly LegalMove[], value: number): number | null => {
  let best: number | null = null;
  for (const move of moves) {
    const b = bankEntry(state, move.bankIndex);
    if (b?.value !== value) continue;
    if (best === null || move.bankIndex < best) best = move.bankIndex;
  }
  return best;
};

const moveForBankIndex = (moves: readonly LegalMove[], bankIndex: number): LegalMove | null =>
  moves.find((m) => m.bankIndex === bankIndex) ?? null;

/** One square holds a single and/or a double; singles come first for cycling. */
export const candidatesByCell = (
  state: PublicState,
  bankIndex: number | null,
  units: readonly BoardUnit[],
): Map<string, CellCandidate[]> => {
  const byId = new Map(units.map((unit) => [idKey(unit.tokenIds), unit]));
  const groups = new Map<string, CellCandidate[]>();
  const moves = bankIndex === null ? (state.legal?.moves ?? []) : selectedMoves(state, bankIndex);

  for (const move of moves) {
    const unit = byId.get(idKey(move.tokenIds));
    if (unit === undefined) continue;
    const key = coordKey(unit.coord);
    const group = groups.get(key) ?? [];
    if (!group.some((candidate) => candidate.unit.isDouble === unit.isDouble)) {
      group.push({ coord: unit.coord, unit });
    }
    groups.set(key, group);
  }

  for (const group of groups.values()) {
    group.sort((a, b) => Number(a.unit.isDouble) - Number(b.unit.isDouble) || idKey(a.unit.tokenIds).localeCompare(idKey(b.unit.tokenIds)));
  }
  return groups;
};

export const outcome = (sel: CellSelection, move: LegalMove): CellTapResult => {
  const seats = captureAsk(move);
  if (seats !== null) {
    return { sel: emptySelection(sel.bankIndex), send: null, ask: { seats, move }, hint: null };
  }
  return { sel: emptySelection(sel.bankIndex), send: moveMessage(move), ask: null, hint: null };
};

export const pickMoveToCell = (moves: readonly LegalMove[], cell: Coord): LegalMove | null => {
  const matches = moves.filter((candidate) => {
    const end = endOf(candidate);
    return end !== null && sameCoord(end, cell);
  });
  if (matches.length === 0) return null;
  // prefer lowest bankIndex (stable, deterministic)
  return matches.slice().sort((a, b) => a.bankIndex - b.bankIndex)[0] ?? null;
};

export const resolveMoveForUnit = (
  state: PublicState,
  sel: CellSelection,
  unitIds: readonly string[],
  groupSize: number,
): CellTapResult => {
  const unitMoves = (state.legal?.moves ?? []).filter((m) => sameIds(m.tokenIds, unitIds));
  if (unitMoves.length === 0) return { sel: emptySelection(sel.bankIndex), send: null, ask: null, hint: null };

  // If a roll is chosen, only that roll applies.
  if (sel.bankIndex !== null) {
    const move = moveForBankIndex(unitMoves, sel.bankIndex);
    if (move === null) return { sel: emptySelection(sel.bankIndex), send: null, ask: null, hint: null };
    // When stack cycling is possible, first tap selects; second tap (same selected) moves.
    if (groupSize > 1 && !sameIds(unitIds, sel.unit)) {
      return { sel: { bankIndex: sel.bankIndex, unit: sortedIds(unitIds), cycle: sel.cycle }, send: null, ask: null, hint: null };
    }
    return outcome(sel, move);
  }

  // No roll chosen.
  const values = distinctValues(state, unitMoves);
  if (values.length <= 1) {
    const value = values[0];
    const bankIndex = value === undefined ? null : lowestIndexForValue(state, unitMoves, value);
    const move = bankIndex === null ? null : moveForBankIndex(unitMoves, bankIndex);
    if (move === null) return { sel, send: null, ask: null, hint: null };
    if (groupSize > 1) {
      // Stacked units: select first so user can cycle/confirm.
      return { sel: { bankIndex, unit: sortedIds(unitIds), cycle: sel.cycle }, send: null, ask: null, hint: null };
    }
    // Unambiguous: roll+slime is enough.
    return outcome({ ...sel, bankIndex }, move);
  }

  // Several different roll values: select and show badge destinations.
  return { sel: { bankIndex: null, unit: sortedIds(unitIds), cycle: sel.cycle }, send: null, ask: null, hint: null };
};
