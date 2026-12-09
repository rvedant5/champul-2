import type { Player, Seat } from "../types";

/** Seats are handed out in this order: Red, Yellow, Blue, Green (2 players sit opposite). */
export const JOIN_SEAT_ORDER: readonly Seat[] = [0, 2, 1, 3];

/** Turns go anti-clockwise by seat, independent of the join order. */
export const TURN_ORDER: readonly Seat[] = [0, 3, 2, 1];

/** First seat of the join order that nobody is sitting on, or null when the room is full. */
export function nextFreeSeat(taken: readonly Seat[]): Seat | null {
  const free = JOIN_SEAT_ORDER.find((seat) => !taken.includes(seat));
  return free === undefined ? null : free;
}

/** Host duty: the connected player who joined earliest. */
export function pickHost(players: readonly Player[]): Seat | null {
  const connected = players.filter((player) => player.connected);
  if (connected.length === 0) return null;

  return connected.reduce((best, player) => (player.joinIndex < best.joinIndex ? player : best)).seat;
}

/**
 * Who takes over when the host is gone: the next connected player in join order.
 * The current host keeps the duty while connected, so a returning old host does not take it back.
 */
export function nextHost(players: readonly Player[], currentHost: Seat | null): Seat | null {
  const connected = players.filter((player) => player.connected);
  if (connected.length === 0) return null;

  const ordered = connected.slice().sort((a, b) => a.joinIndex - b.joinIndex);
  const current = players.find((player) => player.seat === currentHost);
  if (current === undefined) return ordered[0].seat;

  const fromCurrent = ordered.find((player) => player.joinIndex >= current.joinIndex);
  return fromCurrent === undefined ? ordered[0].seat : fromCurrent.seat;
}
