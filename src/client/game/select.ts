import type { LegalMove } from "../../shared/engine/moves";
import type { LegalView, PublicState, Viewer } from "../../shared/room/protocol";
import type { Coord, Seat } from "../../shared/types";

const sameCoord = (a: Coord, b: Coord): boolean => a[0] === b[0] && a[1] === b[1];

/** Spectators watch only: the Roll control is never rendered for them. */
export function rollButtonVisible(role: Viewer["role"]): boolean {
  return role !== "spectator";
}

export function rollDisabled(state: PublicState, youSeat: Seat | null): boolean {
  if (state.phase !== "playing") return true;
  if (youSeat === null || state.turn !== youSeat) return true;
  const legal = state.legal;
  if (legal === null) return true;
  return !legal.canRoll;
}

export function selectedMoves(state: PublicState, bankIndex: number | null): LegalMove[] {
  const legal = state.legal;
  if (legal === null || bankIndex === null) return [];
  return legal.moves.filter((move) => move.bankIndex === bankIndex);
}

export function moveForToken(state: PublicState, bankIndex: number | null, tokenId: string): LegalMove | null {
  if (bankIndex === null) return null;
  return selectedMoves(state, bankIndex).find((move) => move.tokenIds.includes(tokenId)) ?? null;
}

export function bankIsSelectable(state: PublicState, bankIndex: number): boolean {
  const legal = state.legal;
  if (legal === null) return false;
  if (legal.mustMergeOrDecline) return false;
  return legal.moves.some((move) => move.bankIndex === bankIndex);
}

/** Board cells that are destinations of any selected-bank legal move (source coords). */
export function highlightCells(state: PublicState, bankIndex: number | null): Coord[] {
  const out: Coord[] = [];
  for (const move of selectedMoves(state, bankIndex)) {
    const coord = move.path[move.path.length - 1];
    if (coord === undefined) continue;
    if (!out.some((c) => sameCoord(c, coord))) out.push(coord);
  }
  return out;
}

export function tokenIsSelectable(state: PublicState, bankIndex: number | null, tokenId: string): boolean {
  return moveForToken(state, bankIndex, tokenId) !== null;
}

export function mergePairs(state: PublicState): [string, string][] {
  return state.legal?.mergePairs ?? [];
}

export function splitPairs(state: PublicState): [string, string][] {
  return state.legal?.splitPairs ?? [];
}

export function canSplitPair(state: PublicState, pair: [string, string]): boolean {
  return splitPairs(state).some((p) => p[0] === pair[0] && p[1] === pair[1]);
}

export function mergeRequired(state: PublicState): boolean {
  return state.legal?.mustMergeOrDecline === true;
}

export interface StatusLine {
  text: string;
  kind: "turn" | "wait" | "done";
}

export function statusFor(state: PublicState, youSeat: Seat | null): StatusLine {
  if (state.phase === "finished") {
    const winner = state.places.find((p) => p.place === 1);
    if (winner) {
      const name = state.players[winner.seat]?.name ?? `Seat ${winner.seat}`;
      return { text: `${name} wins`, kind: "done" };
    }
    return { text: "Game over", kind: "done" };
  }
  if (state.phase === "lobby") return { text: "Waiting in lobby", kind: "wait" };
  if (state.turn === null) return { text: "Waiting...", kind: "wait" };
  const turnName = state.players[state.turn]?.name ?? "Player";
  if (youSeat !== null && state.turn === youSeat) return { text: "Your turn", kind: "turn" };
  return { text: `${turnName}'s turn`, kind: "wait" };
}

export function pickBankIndex(current: number | null, clicked: number, legal: LegalView | null): number | null {
  if (legal === null) return null;
  if (legal.mustMergeOrDecline) return current;
  const selectable = legal.moves.some((move) => move.bankIndex === clicked);
  if (!selectable) return current;
  return current === clicked ? null : clicked;
}

export function legalForViewer(state: PublicState, youSeat: Seat | null): LegalView | null {
  if (state.phase !== "playing" || youSeat === null || state.turn !== youSeat) return null;
  return state.legal;
}
