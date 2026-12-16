import type { GameEvent } from "../engine/events";
import type { LegalMove } from "../engine/moves";
import type { Roll, Seat, Token } from "../types";

/** Every intent a client may send over the socket. */
export type ClientMessage =
  | { type: "start" }
  | { type: "roll" }
  | { type: "move"; bankIndex: number; tokenIds: string[]; captureSeat?: Seat }
  | { type: "merge"; tokenIds: string[] }
  | { type: "split"; tokenIds: string[] }
  | { type: "declineMerge" }
  | { type: "remove"; seat: Seat }
  | { type: "waitMore"; seat: Seat }
  | { type: "rematch" }
  | { type: "emoji"; id: number }
  | { type: "ping" };

/** The events of one accepted action; `seq` increases by one per batch. */
export interface EventBatch {
  seq: number;
  events: GameEvent[];
}

/** The viewer-specific half of a state message. */
export interface Viewer {
  role: "player" | "spectator";
  seat: Seat | null;
  name: string;
  session: string;
  isHost: boolean;
}

/** A seated player as every client may see them; no session or secret fields. */
export interface PublicPlayer {
  seat: Seat;
  name: string;
  away: boolean;
  unlockedGate: boolean;
  rollBank: { value: number; bonus: boolean }[];
  pendingRolls: number;
  place: number | null;
  removed: boolean;
}

/** A spectator as clients may see them; `id` is a stable per-member tag, never the session. */
export interface PublicSpectator {
  id: string;
  name: string;
  connected: boolean;
}

/** The legal actions for the seat whose turn it is, or null when none apply. */
export interface LegalView {
  canRoll: boolean;
  moves: LegalMove[];
  mergePairs: [string, string][];
  splitPairs: [string, string][];
  mustMergeOrDecline: boolean;
}

/** The game state every connected client receives. */
export interface PublicState {
  code: string;
  phase: "lobby" | "playing" | "finished";
  players: Array<PublicPlayer | null>;
  spectators: PublicSpectator[];
  tokens: Token[];
  landedThisTurn: string[];
  turn: Seat | null;
  hostSeat: Seat | null;
  lastRoll: Roll | null;
  places: { seat: Seat; place: number }[];
  removePrompt: Seat | null;
  legal: LegalView | null;
}

/** Every frame the server may send over the socket. */
export type ServerMessage =
  | { type: "state"; state: PublicState; you: Viewer; events: EventBatch | null }
  | { type: "error"; message: string; choiceSeats?: Seat[] }
  | { type: "ended"; reason: string }
  | { type: "emoji"; seat: Seat; id: number };
