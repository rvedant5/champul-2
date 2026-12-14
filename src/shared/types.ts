/** A board square as [row, col] on the 5x5 grid, 0-based. */
export type Coord = readonly [row: number, col: number];

/** Seat index: 0 Red, 1 Blue, 2 Yellow, 3 Green. */
export type Seat = 0 | 1 | 2 | 3;

/** Where a token currently is. */
export type Zone = "home" | "outer" | "inner" | "goal" | "removed";

export interface Token {
  /** `<seat>-<index>`, index 0-3, e.g. `"0-2"`. */
  id: string;
  seat: Seat;
  zone: Zone;
  /** Index inside the current zone (ring index, home slot, goal slot). */
  pos: number;
  /** Unit id while merged on one square, otherwise null. */
  unitId: string | null;
}

export interface Roll {
  /** Mouth-up state of the four shells. */
  shells: [boolean, boolean, boolean, boolean];
  /** Number of mouths up (0-4); 0 counts as 8. */
  up: number;
  /** Steps this roll is worth (1, 2, 3, 4 or 8). */
  value: number;
  /** True when the roll grants an extra roll (value 4 or 8). */
  bonus: boolean;
  /** Monotonic roll id inside the room. */
  seq: number;
}

export interface BankEntry {
  /** Steps of the banked roll. */
  value: number;
  /** Set once this entry counts towards a same-value bonus streak. */
  streakMark: boolean;
}

export interface Player {
  seat: Seat;
  /** Position in the join order, 0 = joined first. */
  joinIndex: number;
  tokens: Token[];
  /** Rolls still to be taken before handing the turn over. */
  pendingRolls: number;
  /** Rolled but unspent rolls, spendable in any order. */
  rollBank: BankEntry[];
  /** Consecutive unspent bonus rolls of the same value. */
  bonusStreak: number;
  /** Inner ring unlocked (granted by a kill). */
  unlockedGate: boolean;
  /** Final placement 1-4, null while still playing. */
  place: number | null;
  connected: boolean;
  /** Removed by the host: no rank, tokens off the board. */
  removed: boolean;
}

/** Room phase. More phases come with later milestones. */
export type GamePhase = "lobby" | "playing" | "finished";

export interface Game {
  code: string;
  phase: GamePhase;
  players: Player[];
  /** Seat whose turn it is, null in the lobby. */
  turn: Seat | null;
  /** Current host seat, null when nobody is connected. */
  host: Seat | null;
  /** Id of the last roll taken in this room, 0 before the first roll. */
  rollSeq: number;
  /** Moved token ids that landed off a safe square this turn and may still merge. */
  landedThisTurn: string[];
}
