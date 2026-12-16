import type { GameEvent } from "../../shared/engine/events";
import type { EventBatch, PublicState } from "../../shared/room/protocol";
import type { Seat } from "../../shared/types";
import { SEAT_NAMES } from "../../shared/board";

const seatName = (state: PublicState, seat: Seat): string => {
  const player = state.players[seat];
  const name = player?.name?.trim();
  return name && name.length > 0 ? name : SEAT_NAMES[seat];
};

const colorWord = (seat: Seat): string => SEAT_NAMES[seat];

const slimeWord = (seat: Seat, tokenIds: string[]): string => {
  const color = colorWord(seat);
  return tokenIds.length > 1 ? `${color} double` : `${color} slime`;
};

const placeWord = (place: number): string => {
  if (place === 1) return "1st";
  if (place === 2) return "2nd";
  if (place === 3) return "3rd";
  return "4th";
};

export function describeEvent(event: GameEvent, state: PublicState): string | null {
  switch (event.type) {
    case "roll": {
      const name = seatName(state, event.seat);
      if (event.wiped) return `${name}'s three ${event.roll.value}s were wiped.`;
      if (event.roll.value === 4 || event.roll.value === 8) {
        return `${name} rolled ${event.roll.value} and gets an extra roll.`;
      }
      return `${name} rolled ${event.roll.value}.`;
    }
    case "move":
      return `${seatName(state, event.seat)} moved a ${slimeWord(event.seat, event.tokenIds)}.`;
    case "capture": {
      const victimSeat = event.victimSeats[0];
      const victimName = victimSeat === undefined ? "an opponent" : seatName(state, victimSeat);
      const count = event.victimIds.length;
      const victimColor = victimSeat === undefined ? colorWord(event.seat) : colorWord(victimSeat);
      const noun = count > 1 ? `${count} ${victimColor} slimes` : `${victimColor} slime`;
      return `${seatName(state, event.seat)} cut ${victimName}'s ${noun}!`;
    }
    case "goal":
      return `${seatName(state, event.seat)}'s ${slimeWord(event.seat, event.tokenIds)} reached the goal.`;
    case "discard": {
      const name = seatName(state, event.seat);
      if (event.values.length === 1) return `${name}'s unusable roll ${event.values[0]} was dropped.`;
      return `${name}'s unusable rolls ${event.values.join(", ")} were dropped.`;
    }
    case "turn":
      return `It is ${seatName(state, event.seat)}'s turn.`;
    case "merge":
      return `${seatName(state, event.seat)} merged two slimes.`;
    case "split":
      if (event.auto) return `${seatName(state, event.seat)}'s double split on a home square.`;
      return `${seatName(state, event.seat)} split a double.`;
    case "remove":
      return `${seatName(state, event.seat)} was removed from the match.`;
    case "finish":
      return `${seatName(state, event.seat)} finished ${placeWord(event.place)}.`;
    case "gameEnd":
      return "Game over.";
    default: {
      const _never: never = event;
      void _never;
      return null;
    }
  }
}

export function describeBatch(batch: EventBatch | null, state: PublicState): string[] {
  if (batch === null) return [];
  const out: string[] = [];
  for (const event of batch.events) {
    const line = describeEvent(event, state);
    if (line !== null) out.push(line);
  }
  return out;
}

