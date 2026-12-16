import type { LegalMove } from "../../shared/engine/moves";
import type { ClientMessage, LegalView } from "../../shared/room/protocol";
import type { Seat } from "../../shared/types";

export function autoBankIndex(legal: LegalView | null, bankValues: number[]): number | null {
  if (legal === null) return null;
  const usable = new Map<number, number>(); // value -> lowest bankIndex
  for (const move of legal.moves) {
    const value = bankValues[move.bankIndex];
    if (value === undefined) continue;
    const prev = usable.get(value);
    if (prev === undefined || move.bankIndex < prev) usable.set(value, move.bankIndex);
  }
  if (usable.size !== 1) return null;
  const only = [...usable.values()][0];
  return only ?? null;
}

export function captureAsk(move: LegalMove): Seat[] | null {
  return move.capture.kind === "needs_choice" ? [...move.capture.seats] : null;
}

export function moveMessage(move: LegalMove, captureSeat?: Seat): ClientMessage {
  if (captureSeat === undefined) {
    return { type: "move", bankIndex: move.bankIndex, tokenIds: [...move.tokenIds] };
  }
  return { type: "move", bankIndex: move.bankIndex, tokenIds: [...move.tokenIds], captureSeat };
}

export function mergeMessage(pair: [string, string]): ClientMessage {
  return { type: "merge", tokenIds: [pair[0], pair[1]] };
}

export function splitMessage(pair: [string, string]): ClientMessage {
  return { type: "split", tokenIds: [pair[0], pair[1]] };
}
