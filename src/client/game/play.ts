import { HOME_OUTER_INDEX, coordKey, innerCoord, outerCoord, sameCoord } from "../../shared/board";
import type { ClientMessage, LegalView, PublicState, Viewer } from "../../shared/room/protocol";
import type { Coord, Seat } from "../../shared/types";
import { boardUnits, type BoardUnit } from "../board/units";
import { autoBankIndex, moveMessage } from "./choose";
import {
  candidatesByCell,
  emptySelection,
  infoForMove,
  movesForUnit,
  outcome,
  pickMoveToCell,
  resolveMoveForUnit,
  sameIds,
  sortedIds,
  type BankChip,
  type CaptureAsk,
  type CellSelection,
  type CellTapResult,
  type DestinationInfo,
} from "./playModel";
import { bankIsSelectable } from "./select";

export type { BankChip, CaptureAsk, CellSelection, CellTapResult, DestinationInfo } from "./playModel";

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
