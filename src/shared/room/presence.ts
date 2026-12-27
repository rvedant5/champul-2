import { CONFIG } from "../config";
import type { Member } from "./model";

/** Present means the socket is open and the last message/ping is still fresh. */
export function isPresent(member: Member, now: number): boolean {
  return member.connected && now - member.lastSeenAt < CONFIG.AWAY_AFTER_MS;
}

/** Away when not present or when presence sync already marked the member away. */
export function isAway(member: Member, now: number): boolean {
  return !isPresent(member, now) || member.awayAt !== null;
}
