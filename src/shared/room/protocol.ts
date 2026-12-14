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

/** A seated player as every client may see them; no session or streak marks. */
export interface PublicPlayer {
  seat: Seat;
  name: string;
  away: boolean;
  unlockedGate: boolean;
  rollBank: Array<{ value: number; bonus: boolean }>;
  pendingRolls: number;
  place: number | null;
  removed: boolean;
}

/** Everything the seat whose turn it is may do right now. */
export interface LegalView {
  moves: LegalMove[];
  merges: Array<[string, string]>;
  canRoll: boolean;
  mustMergeOrDecline: boolean;
}

/** The sanitised room state every client receives. */
export interface PublicState {
  code: string;
  phase: "lobby" | "playing" | "finished";
  players: Array<PublicPlayer | null>;
  spectators: Array<{ id: string; name: string; connected: boolean }>;
  tokens: Token[];
  landedThisTurn: string[];
  turn: Seat | null;
  hostSeat: Seat | null;
  lastRoll: Roll | null;
  places: Array<{ seat: Seat; place: number }>;
  removePrompt: Seat | null;
  legal: LegalView | null;
}

/** Every frame the server sends to one socket. */
export type ServerMessage =
  | { type: "state"; state: PublicState; you: Viewer; events: EventBatch | null }
  | { type: "error"; message: string; choiceSeats?: Seat[] }
  | { type: "emoji"; seat: Seat; id: number }
  | { type: "ended"; reason: string };
