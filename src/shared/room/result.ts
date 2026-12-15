import type { RandomBits } from "../engine/dice";
import type { RandomInt } from "../engine/game";
import type { Seat } from "../types";
import type { RoomState } from "./model";

export interface HandleContext {
  now: number;
  bits: RandomBits;
  int: RandomInt;
}

export interface HandleError {
  message: string;
  choiceSeats?: Seat[];
}

export interface HandleResult {
  room: RoomState;
  error: HandleError | null;
  broadcast: boolean;
  emoji: { seat: Seat; id: number } | null;
}
