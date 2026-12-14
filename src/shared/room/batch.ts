import type { GameEvent } from "../engine/events";
import type { RoomState } from "./model";

/**
 * Store the events of one accepted action. The sequence grows by one and the
 * newest roll survives batches that contain no roll event.
 */
export function recordBatch(room: RoomState, events: GameEvent[]): RoomState {
  const seq = room.eventSeq + 1;
  let lastRoll = room.lastRoll;

  for (const event of events) {
    if (event.type === "roll") lastRoll = event.roll;
  }

  return { ...room, eventSeq: seq, lastEvents: { seq, events }, lastRoll };
}
