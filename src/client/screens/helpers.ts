import { SEAT_COLOR_KEYS, SEAT_NAMES } from "../../shared/board";
import type { Seat } from "../../shared/types";

export type SeatColorKey = (typeof SEAT_COLOR_KEYS)[number];

export interface SeatOption {
  seat: Seat;
  label: string;
  colorKey: SeatColorKey;
}

export function seatOptions(): SeatOption[] {
  return ([0, 1, 2, 3] as Seat[]).map((seat) => ({
    seat,
    label: SEAT_NAMES[seat],
    colorKey: SEAT_COLOR_KEYS[seat],
  }));
}

export function normalizeCode(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4);
}

export function urlWithoutCreate(search: string): string {
  const params = new URLSearchParams(search);
  params.delete("create");
  const next = params.toString();
  return next ? `?${next}` : "";
}
