import type { LegalMove } from "../../shared/engine/moves";
import type { ClientMessage, LegalView, PublicState, Viewer } from "../../shared/room/protocol";
import type { Coord, Seat } from "../../shared/types";
import { HOME_OUTER_INDEX, innerCoord, outerCoord } from "../../shared/board";
import { boardUnits, type BoardUnit } from "../board/units";
import { autoBankIndex, captureAsk, moveMessage } from "./choose";
import { bankIsSelectable, selectedMoves } from "./select";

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

const emptySelection = (bankIndex: number | null): CellSelection => ({ bankIndex, unit: null, cycle: 0 });
const coordKey = (coord: Coord): string => `${coord[0]},${coord[1]}`;
const sameCoord = (a: Coord, b: Coord): boolean => a[0] === b[0] && a[1] === b[1];
const idKey = (ids: readonly string[]): string => [...ids].sort().join("|");
const sameIds = (a: readonly string[], b: readonly string[] | null): boolean =>
  b !== null && a.length === b.length && idKey(a) === idKey(b);
const sortedIds = (ids: readonly string[]): string[] => [...ids].sort();

const bankEntry = (state: PublicState, bankIndex: number): { value: number; bonus: boolean } | null => {
  const turn = state.turn;
  if (turn === null) return null;
  return state.players[turn]?.rollBank[bankIndex] ?? null;
};

const movesForUnitAll = (state: PublicState, unit: readonly string[] | null): LegalMove[] =>
  (state.legal?.moves ?? []).filter((move) => sameIds(move.tokenIds, unit));

const movesForUnit = (state: PublicState, bankIndex: number | null, unit: readonly string[] | null): LegalMove[] =>
  bankIndex === null ? movesForUnitAll(state, unit) : selectedMoves(state, bankIndex).filter((move) => sameIds(move.tokenIds, unit));

const endOf = (move: LegalMove): Coord | null => move.path[move.path.length - 1] ?? null;

const infoForMove = (state: PublicState, move: LegalMove): DestinationInfo | null => {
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
const candidatesByCell = (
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

export function bankChips(state: PublicState, you: Viewer, selectedIndex: number | null): BankChip[] {
  const turnSeat = state.turn;
  if (state.phase !== "playing" || turnSeat === null) return [];
  const player = state.players[turnSeat];
  if (!player) return [];
  const viewerCanSelect = you.role === "player" && you.seat === turnSeat;
  return player.rollBank.map((entry, index) => ({
    index,
    value: entry.value,
    bonus: entry.bonus,
    selectable: viewerCanSelect && bankIsSelectable(state, index),
    selected: viewerCanSelect && selectedIndex === index,
  }));
}

export function autoSelectBankIndex(
  legal: LegalView | null,
  bankValues: number[],
  current: number | null,
): number | null {
  if (current !== null) {
    const stillUsable = legal?.moves.some((m) => m.bankIndex === current) ?? false;
    if (stillUsable) return current;
  }
  return autoBankIndex(legal, bankValues);
}

export function rollerFromBatch(batch: { events: { type: string; seat?: Seat }[] } | null): Seat | null {
  if (batch === null) return null;
  for (let i = batch.events.length - 1; i >= 0; i -= 1) {
    const event = batch.events[i];
    if (event.type === "roll" && event.seat !== undefined) return event.seat;
  }
  return null;
}

/** Source-space cells holding at least one movable unit for the chosen roll (or any roll when null). */
export function selectableCells(state: PublicState, bankIndex: number | null): Coord[] {
  return [...candidatesByCell(state, bankIndex, boardUnits(state)).values()].map((group) => group[0].coord);
}

/** Legal destinations of one selected unit, read straight from `state.legal`. */
export function destinationInfo(state: PublicState, bankIndex: number | null, unit: string[] | null): DestinationInfo[] {
  const infos = movesForUnit(state, bankIndex, unit).flatMap((move) => {
    const info = infoForMove(state, move);
    return info ? [info] : [];
  });
  // dedupe by cell+bankIndex
  const seen = new Set<string>();
  return infos.filter((i) => {
    const k = `${coordKey(i.cell)}|${i.bankIndex}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

const outcome = (sel: CellSelection, move: LegalMove): CellTapResult => {
  const seats = captureAsk(move);
  if (seats !== null) {
    return { sel: emptySelection(sel.bankIndex), send: null, ask: { seats, move }, hint: null };
  }
  return { sel: emptySelection(sel.bankIndex), send: moveMessage(move), ask: null, hint: null };
};

const pickMoveToCell = (moves: readonly LegalMove[], cell: Coord): LegalMove | null => {
  const matches = moves.filter((candidate) => {
    const end = endOf(candidate);
    return end !== null && sameCoord(end, cell);
  });
  if (matches.length === 0) return null;
  // prefer lowest bankIndex (stable, deterministic)
  return matches.slice().sort((a, b) => a.bankIndex - b.bankIndex)[0] ?? null;
};

const resolveMoveForUnit = (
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

/** One board cell tap. Everything legal comes from `state.legal`; cell is in SOURCE space. */
export function reduceCellTap(
  sel: CellSelection,
  cell: Coord,
  state: PublicState,
  you: Viewer,
  units: readonly BoardUnit[],
): CellTapResult {
  const canAct =
    state.phase === "playing" &&
    you.role === "player" &&
    you.seat !== null &&
    state.turn === you.seat &&
    state.legal !== null &&
    !state.legal.mustMergeOrDecline;
  if (!canAct) return { sel, send: null, ask: null, hint: null };

  const group = candidatesByCell(state, sel.bankIndex, units).get(coordKey(cell)) ?? [];
  const current = group.findIndex((candidate) => sameIds(candidate.unit.tokenIds, sel.unit));

  // Tap the selected cell again: cycle single/double when stacked.
  if (current >= 0) {
    if (group.length > 1) {
      const nextCycle = (sel.cycle + 1) % group.length;
      const nextUnit = group[nextCycle].unit;
      // cycle selects the next unit; do not auto-move while cycling.
      return { sel: { bankIndex: sel.bankIndex, unit: sortedIds(nextUnit.tokenIds), cycle: nextCycle }, send: null, ask: null, hint: null };
    }
    const moves = movesForUnit(state, sel.bankIndex, sel.unit);
    if (moves.length === 1) {
      return outcome(sel, moves[0]);
    }
    // Multiple destinations (multi-value no-bank case): tapping slime again does nothing harmful.
    return { sel, send: null, ask: null, hint: null };
  }

  // Tap a highlighted destination: send that move.
  const moves = movesForUnit(state, sel.bankIndex, sel.unit);
  const move = pickMoveToCell(moves, cell);
  if (move !== null) return outcome(sel, move);

  // Tap another movable square.
  const first = group[0];
  if (first !== undefined) {
    return resolveMoveForUnit(state, { ...sel, unit: sortedIds(first.unit.tokenIds), cycle: 0 }, first.unit.tokenIds, group.length);
  }

  // Anything else clears the selection.
  return { sel: emptySelection(sel.bankIndex), send: null, ask: null, hint: null };
}

/** Complete a pending capture choice with the chosen victim seat. */
export function captureMessage(ask: CaptureAsk, seat: Seat): ClientMessage {
  return moveMessage(ask.move, seat);
}

export const playSelectionStart = (bankIndex: number | null): CellSelection => emptySelection(bankIndex);

export const sameBoardCoord = sameCoord;

/** Source coordinate of a token group (used by tests and board fixtures). */
export function unitSourceCoord(state: PublicState, unit: readonly string[]): Coord | null {
  const token = state.tokens.find((candidate) => unit.includes(candidate.id));
  if (token === undefined) return null;
  if (token.zone === "home") return outerCoord(HOME_OUTER_INDEX[token.seat]);
  if (token.zone === "outer") return outerCoord(token.pos);
  if (token.zone === "inner") return innerCoord(token.pos);
  return null;
}
