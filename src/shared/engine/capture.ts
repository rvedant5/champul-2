import { GOAL, HOME_OUTER_INDEX, isSafeCoord } from "../board";
import type { Coord, Game, Seat } from "../types";
import { tokensAt } from "./occupancy";

export interface Mover {
  seat: Seat;
  /** Two ids means the mover is a double. */
  tokenIds: string[];
}

export type CaptureOutcome =
  | { kind: "none" }
  | { kind: "captured"; victimIds: string[] }
  | { kind: "needs_choice"; seats: Seat[] };

const sameCoord = (left: Coord, right: Coord): boolean => left[0] === right[0] && left[1] === right[1];

const distinctSeats = (tokens: readonly { seat: Seat }[]): Seat[] => {
  const seats: Seat[] = [];

  for (const token of tokens) {
    if (!seats.includes(token.seat)) seats.push(token.seat);
  }

  return seats;
};

/**
 * What happens when `mover` lands on `destination`. The mover is not moved and
 * no roll is spent; the caller applies the outcome. Own tokens never count.
 */
export function resolveCapture(
  game: Game,
  mover: Mover,
  destination: Coord,
  captureSeat?: Seat,
): CaptureOutcome {
  if (sameCoord(destination, GOAL) || isSafeCoord(destination)) return { kind: "none" };

  const atDestination = tokensAt(game, destination);
  const opponents = atDestination.filter((token) => token.seat !== mover.seat);

  if (mover.tokenIds.length === 2) {
    const victims = opponents.filter((token) => token.unitId !== null);

    if (victims.length === 0) return { kind: "none" };

    return { kind: "captured", victimIds: victims.map((token) => token.id) };
  }

  if (atDestination.some((token) => token.unitId !== null)) return { kind: "none" };
  if (opponents.length === 0) return { kind: "none" };

  const seats = distinctSeats(opponents);
  if (seats.length === 1) return { kind: "captured", victimIds: [opponents[0].id] };

  if (captureSeat !== undefined && seats.includes(captureSeat)) {
    const victim = opponents.find((token) => token.seat === captureSeat);

    if (victim !== undefined) return { kind: "captured", victimIds: [victim.id] };
  }

  return { kind: "needs_choice", seats };
}

/** Send the victims home and reward the captor. Returns a new game. */
export function applyCapture(game: Game, moverSeat: Seat, victimIds: string[]): Game {
  const victims = new Set(victimIds);

  const players = game.players.map((player) => {
    const tokens = player.tokens.map((token) => {
      if (!victims.has(token.id)) return token;

      return {
        ...token,
        zone: "home" as const,
        pos: HOME_OUTER_INDEX[token.seat],
        unitId: null,
      };
    });

    if (player.seat !== moverSeat) return { ...player, tokens };

    return {
      ...player,
      tokens,
      unlockedGate: true,
      pendingRolls: player.pendingRolls + 1,
    };
  });

  return { ...game, players };
}
