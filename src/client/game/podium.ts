import { SEAT_NAMES } from "../../shared/board";
import type { PublicState, Viewer } from "../../shared/room/protocol";
import type { Seat } from "../../shared/types";
import type { ColorKey } from "../board/units";

export interface PodiumRow {
  seat: Seat;
  name: string;
  color: ColorKey;
  place: number | null;
  removed: boolean;
}

const COLOR_WORDS: readonly ColorKey[] = ["red", "blue", "yellow", "green"];

export const placeLabel = (n: number): string => {
  if (n === 1) return "1st";
  if (n === 2) return "2nd";
  if (n === 3) return "3rd";
  return "4th";
};

const fallbackName = (seat: Seat): string => SEAT_NAMES[seat] ?? COLOR_WORDS[seat];

export function podiumRows(state: PublicState): PodiumRow[] {
  const rows: PodiumRow[] = [];
  for (const [index, player] of state.players.entries()) {
    if (player === null) continue;
    const seat = index as Seat;
    rows.push({
      seat,
      name: player.name?.trim() || fallbackName(seat),
      color: COLOR_WORDS[seat],
      place: player.place,
      removed: player.removed,
    });
  }
  return rows.sort((a, b) => {
    if (a.place !== null && b.place !== null) return a.place - b.place;
    if (a.place !== null) return -1;
    if (b.place !== null) return 1;
    if (a.removed !== b.removed) return a.removed ? 1 : -1;
    return a.seat - b.seat;
  });
}

export interface RemovePromptView {
  seat: Seat;
  name: string;
  color: ColorKey;
}

export function removePromptView(state: PublicState, you: Viewer): RemovePromptView | null {
  if (state.phase !== "playing") return null;
  if (!you.isHost) return null;
  if (state.removePrompt === null) return null;
  const seat = state.removePrompt;
  const player = state.players[seat];
  if (!player) return null;
  return { seat, name: player.name?.trim() || fallbackName(seat), color: COLOR_WORDS[seat] };
}

export function hostChange(
  prevHost: Seat | null,
  next: PublicState | null,
  hadState: boolean,
): string | null {
  if (!hadState || next === null) return null;
  const after = next.hostSeat;
  if (after === null || prevHost === after) return null;
  const name = next.players[after]?.name?.trim() || fallbackName(after);
  return `${name} is now the host.`;
}
