import { SEAT_NAMES } from "../../shared/board";
import type { Seat } from "../../shared/types";

export interface SeatOption {
  seat: Seat;
  label: string;
  colorKey: "red" | "blue" | "yellow" | "green";
}

const COLOR_KEYS: Record<Seat, SeatOption["colorKey"]> = {
  0: "red",
  1: "blue",
  2: "yellow",
  3: "green",
};

export function seatOptions(): SeatOption[] {
  return ([0, 1, 2, 3] as Seat[]).map((seat) => ({
    seat,
    label: SEAT_NAMES[seat],
    colorKey: COLOR_KEYS[seat],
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
