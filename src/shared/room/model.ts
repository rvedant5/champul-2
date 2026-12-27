import { createGame } from "../engine/game";
import type { Game, Roll, Seat } from "../types";
import type { EventBatch } from "./protocol";

/** A connected or reconnecting person at room level; sessions live only here. */
export interface Member {
  session: string;
  name: string;
  role: "player" | "spectator";
  seat: Seat | null;
  connected: boolean;
  lastSeenAt: number;
  /** When the member was first seen away, or null while never away. */
  awayAt: number | null;
  /** "Keep waiting" deadline; the remove prompt is measured from here. */
  waitUntil: number | null;
  /** Last accepted emoji, used to enforce the per-player gap. */
  lastEmojiAt: number | null;
}

/** Authoritative room record: the pure engine game plus connection members. */
export interface RoomState {
  code: string;
  game: Game;
  members: Member[];
  /** Names of seats removed mid-game, so their cards keep showing who they were. */
  removedNames: Partial<Record<Seat, string>>;
  eventSeq: number;
  lastEvents: EventBatch | null;
  lastRoll: Roll | null;
}

/** A fresh room with an empty lobby game and nobody in it. */
export function createRoomState(code: string): RoomState {
  return { code, game: createGame(code), members: [], removedNames: {}, eventSeq: 0, lastEvents: null, lastRoll: null };
}
