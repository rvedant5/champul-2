import type { Seat } from "../types";
import type { ClientMessage } from "./protocol";

type Frame = Record<string, unknown>;

const MAX_FRAME_CHARS = 2000;
const MAX_TOKEN_ID_CHARS = 8;

const isFrame = (value: unknown): value is Frame =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isInteger = (value: unknown): value is number =>
  typeof value === "number" && Number.isInteger(value);

const isIndex = (value: unknown): value is number => isInteger(value) && value >= 0;

const isSeat = (value: unknown): value is Seat =>
  value === 0 || value === 1 || value === 2 || value === 3;

const isTokenIds = (value: unknown): value is string[] =>
  Array.isArray(value) &&
  value.length >= 1 &&
  value.length <= 2 &&
  value.every((id) => typeof id === "string" && id.length <= MAX_TOKEN_ID_CHARS);

/**
 * Validate an already parsed frame. Unknown fields are ignored; a known field
 * of the wrong type rejects the whole message.
 */
export function parseClientMessage(raw: unknown): ClientMessage | null {
  if (!isFrame(raw) || typeof raw.type !== "string") return null;

  switch (raw.type) {
    case "start":
      return { type: "start" };
    case "roll":
      return { type: "roll" };
    case "declineMerge":
      return { type: "declineMerge" };
    case "rematch":
      return { type: "rematch" };
    case "ping":
      return { type: "ping" };
    case "move": {
      if (!isIndex(raw.bankIndex) || !isTokenIds(raw.tokenIds)) return null;
      if (raw.captureSeat !== undefined && !isSeat(raw.captureSeat)) return null;

      return raw.captureSeat === undefined
        ? { type: "move", bankIndex: raw.bankIndex, tokenIds: raw.tokenIds }
        : {
            type: "move",
            bankIndex: raw.bankIndex,
            tokenIds: raw.tokenIds,
            captureSeat: raw.captureSeat,
          };
    }
    case "merge":
      return isTokenIds(raw.tokenIds) ? { type: "merge", tokenIds: raw.tokenIds } : null;
    case "split":
      return isTokenIds(raw.tokenIds) ? { type: "split", tokenIds: raw.tokenIds } : null;
    case "remove":
      return isSeat(raw.seat) ? { type: "remove", seat: raw.seat } : null;
    case "waitMore":
      return isSeat(raw.seat) ? { type: "waitMore", seat: raw.seat } : null;
    case "emoji":
      return isInteger(raw.id) ? { type: "emoji", id: raw.id } : null;
    default:
      return null;
  }
}

/** Reject oversize or malformed JSON frames before validating their shape. */
export function parseFrame(text: string): ClientMessage | null {
  if (text.length > MAX_FRAME_CHARS) return null;

  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    // Bad JSON is a normal client error; the caller turns null into a refusal.
    return null;
  }

  return parseClientMessage(raw);
}
