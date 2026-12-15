import { CONFIG } from "../config";
import type { Seat } from "../types";
import type { Member, RoomState } from "./model";
import type { HandleResult } from "./result";

const refuse = (room: RoomState, message: string, broadcast = false): HandleResult => ({
  room,
  error: { message },
  broadcast,
  emoji: null,
});

/** Handle an emoji request: only seated players, fixed id range, 2 s gap. */
export function handleEmoji(
  room: RoomState,
  member: Member,
  touched: RoomState,
  id: number,
  now: number,
  endedAway: boolean,
): HandleResult {
  if (member.role !== "player" || member.seat === null) {
    return refuse(touched, "Spectators cannot send emojis.", endedAway);
  }

  if (!Number.isInteger(id) || id < 0 || id >= CONFIG.EMOJI_COUNT) {
    return refuse(touched, "Unknown emoji.", endedAway);
  }

  const seat: Seat = member.seat;
  const last = member.lastEmojiAt;
  if (last !== null && now - last < CONFIG.EMOJI_MIN_GAP_MS) {
    // Dropped silently: keep the touch but do not broadcast or change the gap.
    return { room: touched, error: null, broadcast: false, emoji: null };
  }

  const members = touched.members.map((candidate) =>
    candidate.session === member.session ? { ...candidate, lastEmojiAt: now } : candidate,
  );

  return { room: { ...touched, members }, error: null, broadcast: false, emoji: { seat, id } };
}
