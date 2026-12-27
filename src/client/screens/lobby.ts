import { SEAT_COLOR_KEYS } from "../../shared/board";
import { CONFIG } from "../../shared/config";
import type { PublicState, Viewer } from "../../shared/room/protocol";
import type { Seat } from "../../shared/types";

export type SeatColorKey = (typeof SEAT_COLOR_KEYS)[number];

export interface SeatCard {
  seat: Seat;
  colorKey: SeatColorKey;
  name: string;
  isYou: boolean;
  isHost: boolean;
  away: boolean;
  place: number | null;
  removed: boolean;
  empty: boolean;
}

export interface Bubble {
  id: number;
  seat: Seat;
  emoji: number;
  at: number;
}

const SEATS: readonly Seat[] = [0, 1, 2, 3];
const NEED_PLAYERS = "Need at least 2 players.";
const WAIT_FOR_HOST = "Waiting for the host to start the match...";

const filledSeats = (state: PublicState): number =>
  state.players.filter((player) => player !== null && !player.removed).length;

export function canStart(state: PublicState, you: Viewer): boolean {
  return you.isHost && state.phase === "lobby" && filledSeats(state) >= 2;
}

export function startHint(state: PublicState, you: Viewer): string {
  if (!you.isHost) return WAIT_FOR_HOST;
  if (state.phase !== "lobby") return "";
  return filledSeats(state) >= 2 ? "" : NEED_PLAYERS;
}

export function seatCards(state: PublicState, you: Viewer): SeatCard[] {
  return SEATS.map((seat) => {
    const player = state.players[seat] ?? null;
    return {
      seat,
      colorKey: SEAT_COLOR_KEYS[seat],
      name: player === null ? "Waiting for a player" : player.name,
      isYou: player !== null && you.role === "player" && you.seat === seat,
      isHost: state.hostSeat === seat,
      away: player !== null && player.away,
      place: player?.place ?? null,
      removed: player?.removed ?? false,
      empty: player === null,
    };
  });
}

export function canRemove(state: PublicState, you: Viewer, seat: Seat): boolean {
  if (!you.isHost || state.phase !== "lobby" || you.seat === seat) return false;
  const target = state.players[seat];
  return target !== null && target !== undefined && target.away && !target.removed;
}

export function pruneBubbles<T extends Bubble>(list: readonly T[], now: number, ttlMs: number): T[] {
  return list.filter((bubble) => now - bubble.at < ttlMs);
}

/** Milliseconds until the first live bubble expires, or null when none are live. */
export function nextBubbleDelay(list: readonly Bubble[], now: number, ttlMs: number): number | null {
  let soonest: number | null = null;
  for (const bubble of list) {
    const left = bubble.at + ttlMs - now;
    if (left <= 0) continue;
    if (soonest === null || left < soonest) soonest = left;
  }
  return soonest;
}

export function emojiCooldownLeft(lastSentAt: number | null | undefined, now: number): number {
  if (lastSentAt === null || lastSentAt === undefined) return 0;
  return Math.max(0, CONFIG.EMOJI_MIN_GAP_MS - (now - lastSentAt));
}
