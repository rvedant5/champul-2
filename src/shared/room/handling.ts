import type { GameEvent } from "../engine/events";
import type { Seat } from "../types";
import { recordBatch } from "./batch";
import { syncPresence } from "./membership";
import type { RoomState } from "./model";
import type { HandleResult } from "./result";

/** Refusal keeps the room untouched; optional choice seats ride along for capture choices. */
export function refuse(
  room: RoomState,
  message: string,
  broadcast = false,
  choiceSeats?: Seat[],
): HandleResult {
  return {
    room,
    error: choiceSeats === undefined ? { message } : { message, choiceSeats },
    broadcast,
    emoji: null,
  };
}

/** Store one accepted action's game, events and refreshed presence. */
export function accept(
  touched: RoomState,
  game: RoomState["game"],
  events: GameEvent[],
  now: number,
): HandleResult {
  return {
    room: syncPresence(recordBatch({ ...touched, game }, events), now),
    error: null,
    broadcast: true,
    emoji: null,
  };
}
