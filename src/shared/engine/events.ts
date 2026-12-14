import type { Coord, Roll, Seat } from "../types";
import type { Destination } from "./path";

/** Something that happened and should be broadcast, then animated by the client. */
export type GameEvent =
  | { type: "roll"; seat: Seat; roll: Roll; wiped: boolean }
  | {
      type: "move";
      seat: Seat;
      tokenIds: string[];
      from: { zone: string; pos: number };
      to: Destination;
      path: Coord[];
    }
  | { type: "capture"; seat: Seat; victimIds: string[]; victimSeats: Seat[] }
  | { type: "goal"; seat: Seat; tokenIds: string[] }
  | { type: "discard"; seat: Seat; values: number[] }
  | { type: "turn"; seat: Seat }
  | { type: "merge"; seat: Seat; tokenIds: string[]; unitId: string }
  | { type: "split"; seat: Seat; tokenIds: string[]; auto: boolean }
  | { type: "remove"; seat: Seat }
  | { type: "finish"; seat: Seat; place: number }
  | { type: "gameEnd"; places: Array<{ seat: Seat; place: number }> };
