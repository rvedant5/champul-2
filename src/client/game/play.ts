import { HOME_OUTER_INDEX, innerCoord, outerCoord } from "../../shared/board";
import type { LegalMove } from "../../shared/engine/moves";
import type { ClientMessage, LegalView, PublicState, Viewer } from "../../shared/room/protocol";
import type { Coord, Seat } from "../../shared/types";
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

const movesForUnit = (state: PublicState, bankIndex: number | null, unit: readonly string[] | null): LegalMove[] =>
  selectedMoves(state, bankIndex).filter((move) => sameIds(move.tokenIds, unit));

const endOf = (move: LegalMove): Coord | null => move.path[move.path.length - 1] ?? null;

/** One square holds a single and/or a double; singles come first for cycling. */
const candidatesByCell = (
  state: PublicState,
  bankIndex: number,
  units: readonly BoardUnit[],
): Map<string, CellCandidate[]> => {
  const byId = new Map(units.map((unit) => [idKey(unit.tokenIds), unit]));
  const groups = new Map<string, CellCandidate[]>();

  for (const move of selectedMoves(state, bankIndex)) {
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

/** Source-space cells holding at least one movable unit for the chosen roll. */
export function selectableCells(state: PublicState, bankIndex: number | null): Coord[] {
  if (bankIndex === null) return [];
  return [...candidatesByCell(state, bankIndex, boardUnits(state)).values()].map((group) => group[0].coord);
}

/** Legal destinations of one selected unit, read straight from `state.legal`. */
export function destinationInfo(state: PublicState, bankIndex: number | null, unit: string[] | null): DestinationInfo[] {
  return movesForUnit(state, bankIndex, unit).flatMap((move) => {
    const cell = endOf(move);
    if (cell === null) return [];
    const kind: DestinationInfo["kind"] = move.entersGoal
      ? "goal"
      : move.capture.kind === "needs_choice"
        ? "choice"
        : move.capture.kind === "captured"
          ? "capture"
          : "move";
    return [{ cell, path: move.path, kind }];
  });
}

const outcome = (sel: CellSelection, move: LegalMove): CellTapResult => {
  const seats = captureAsk(move);
  if (seats !== null) {
    return { sel: emptySelection(sel.bankIndex), send: null, ask: { seats, move }, hint: null };
  }
  return { sel: emptySelection(sel.bankIndex), send: moveMessage(move), ask: null, hint: null };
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
  if (sel.bankIndex === null) {
    return { sel, send: null, ask: null, hint: "Choose a roll first." };
  }

  const group = candidatesByCell(state, sel.bankIndex, units).get(coordKey(cell)) ?? [];
  const current = group.findIndex((candidate) => sameIds(candidate.unit.tokenIds, sel.unit));

  // Tap the selected cell again: cycle single/double, or confirm a single destination.
  if (current >= 0) {
    if (group.length > 1) {
      const cycle = (sel.cycle + 1) % group.length;
      return {
        sel: { bankIndex: sel.bankIndex, unit: sortedIds(group[cycle].unit.tokenIds), cycle },
        send: null,
        ask: null,
        hint: null,
      };
    }
    const moves = movesForUnit(state, sel.bankIndex, sel.unit);
    if (moves.length === 1) return outcome(sel, moves[0]);
    return { sel, send: null, ask: null, hint: null };
  }

  // Tap a highlighted destination: send that move.
  const moves = movesForUnit(state, sel.bankIndex, sel.unit);
  const move = moves.find((candidate) => {
    const end = endOf(candidate);
    return end !== null && sameCoord(end, cell);
  });
  if (move !== undefined) return outcome(sel, move);

  // Tap another movable square: select its first (single) unit.
  const first = group[0];
  if (first !== undefined) {
    return {
      sel: { bankIndex: sel.bankIndex, unit: sortedIds(first.unit.tokenIds), cycle: 0 },
      send: null,
      ask: null,
      hint: null,
    };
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
