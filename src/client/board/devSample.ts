import type { PublicPlayer, PublicState } from "../../shared/room/protocol";
import type { Seat, Token } from "../../shared/types";

const player = (seat: Seat, name: string): PublicPlayer => ({
  seat,
  name,
  away: false,
  unlockedGate: seat === 0,
  rollBank: [],
  pendingRolls: 0,
  place: null,
  removed: false,
});

const tok = (id: string, seat: Seat, zone: Token["zone"], pos: number, unitId: string | null = null): Token => ({
  id,
  seat,
  zone,
  pos,
  unitId,
});

/** Fixed sample for /dev/board. Includes stacks, a double, mixed seats, inner ring, and goal. */
export function buildDevBoardState(): PublicState {
  return {
    code: "DEV1",
    phase: "playing",
    players: [player(0, "Red"), player(1, "Blue"), player(2, "Yellow"), player(3, "Green")],
    spectators: [{ id: "spectator-1", name: "Watcher", connected: true }],
    tokens: [
      // Four red tokens on red home square (stack).
      tok("0-0", 0, "home", 0),
      tok("0-1", 0, "home", 0),
      tok("0-2", 0, "home", 0),
      tok("0-3", 0, "home", 0),
      // Blue and yellow sharing one outer square.
      tok("1-0", 1, "outer", 12),
      tok("2-0", 2, "outer", 12),
      // Blue double on outer ring.
      tok("1-1", 1, "outer", 3, "b-double"),
      tok("1-2", 1, "outer", 3, "b-double"),
      // Yellow on inner ring.
      tok("2-1", 2, "inner", 6),
      // Green spread on outer/inner.
      tok("3-0", 3, "outer", 5),
      tok("3-1", 3, "inner", 0),
      // Two seats in goal (one pile shows a count).
      tok("0-g0", 0, "goal", 0),
      tok("0-g1", 0, "goal", 0),
      tok("1-g0", 1, "goal", 0),
      // Remaining tokens placed legally elsewhere.
      tok("1-3", 1, "outer", 9),
      tok("2-2", 2, "home", 8),
      tok("2-3", 2, "outer", 15),
      tok("3-2", 3, "home", 4),
      tok("3-3", 3, "outer", 1),
    ],
    landedThisTurn: [],
    turn: 0,
    hostSeat: 0,
    lastRoll: null,
    places: [],
    removePrompt: null,
    legal: null,
  };
}
