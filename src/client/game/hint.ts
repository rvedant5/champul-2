import type { LegalView, PublicState, Viewer } from "../../shared/room/protocol";
import { SEAT_NAMES } from "../../shared/board";
import type { Seat } from "../../shared/types";
import { autoBankIndex } from "./choose";

const nameOf = (state: PublicState, seat: Seat): string => {
  const name = state.players[seat]?.name?.trim();
  return name && name.length > 0 ? name : SEAT_NAMES[seat];
};

export function turnHint(state: PublicState, you: Viewer): string {
  if (state.phase === "finished") return "The match is over.";
  if (state.phase === "lobby") return "Waiting in the lobby.";
  if (you.role === "spectator") return "You are spectating.";
  if (state.turn === null || you.seat === null || state.turn !== you.seat) {
    if (state.turn !== null) {
      const away = state.players[state.turn]?.away === true;
      return away ? `Waiting for ${nameOf(state, state.turn)} (away)...` : `Waiting for ${nameOf(state, state.turn)}...`;
    }
    return "Waiting...";
  }

  const legal: LegalView | null = state.legal;
  if (legal?.mustMergeOrDecline) return "Merge your slimes or choose Keep apart.";
  if (legal?.canRoll) return "Roll the shells.";

  const bankValues = state.players[you.seat]?.rollBank.map((entry) => entry.value) ?? [];
  if (bankValues.length === 0) return "Roll the shells.";
  const usable = autoBankIndex(legal, bankValues);
  if (usable === null) return "No moves for these rolls.";
  if (legal?.mergePair !== null && legal?.mergePair !== undefined) return "Land on your slime to merge, or tap a slime to move.";
  return "Tap a slime to move it.";
}
