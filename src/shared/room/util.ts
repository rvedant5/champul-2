import type { RandomInt } from "../engine/game";

/** Generated codes and session ids avoid I, O, 0 and 1. */
export const ROOM_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** One character picked from the room alphabet with an injected rng. */
const pick = (rng: RandomInt, size: number): string => {
  const index = ((Math.trunc(rng(size)) % size) + size) % size;
  return ROOM_CODE_ALPHABET[index];
};

/** Accept [A-Z0-9]{4} case-insensitively and return it upper case, or null. */
export function isValidRoomCode(input: string): string | null {
  const code = input.toUpperCase();
  return /^[A-Z0-9]{4}$/.test(code) ? code : null;
}

/** A random four-character room code from the unambiguous alphabet. */
export function generateRoomCode(rng: RandomInt): string {
  return Array.from({ length: 4 }, () => pick(rng, ROOM_CODE_ALPHABET.length)).join("");
}

/** Strip control characters, trim, cap at 20 characters and fall back to Guest. */
export function sanitizeName(raw: unknown): string {
  if (typeof raw !== "string") return "Guest";

  const cleaned = raw.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 20).trim();
  return cleaned === "" ? "Guest" : cleaned;
}

/** A random 16-character reconnect token from the room alphabet. */
export function newSessionId(rng: RandomInt): string {
  return Array.from({ length: 16 }, () => pick(rng, ROOM_CODE_ALPHABET.length)).join("");
}
