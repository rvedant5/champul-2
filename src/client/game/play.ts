import type { LegalView, PublicState, Viewer } from "../../shared/room/protocol";
import type { Seat } from "../../shared/types";
import { autoBankIndex } from "./choose";
import { bankIsSelectable } from "./select";

export interface BankChip {
  index: number;
  value: number;
  bonus: boolean;
  selectable: boolean;
  selected: boolean;
}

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
