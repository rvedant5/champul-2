import type { EventBatch, PublicState, ServerMessage, Viewer } from "../../shared/room/protocol";
import type { Seat } from "../../shared/types";

export type ConnState = "idle" | "connecting" | "open" | "reconnecting" | "closed";

export interface NetServer {
  state: PublicState;
  you: Viewer;
}

export interface NetEmoji {
  id: number;
  seat: Seat;
  emoji: number;
  at: number;
}

export interface NetError {
  id: number;
  message: string;
  choiceSeats?: Seat[];
}

export interface ClientNet {
  conn: ConnState;
  server: NetServer | null;
  events: EventBatch | null;
  snap: boolean;
  error: NetError | null;
  ended: string | null;
  refused: string | null;
  replaced: boolean;
  removed: boolean;
  gaveUp: boolean;
  emojis: NetEmoji[];
  lastSeq: number;
  errorSeq: number;
  emojiSeq: number;
}

export type NetAction =
  | { type: "socket_connecting" }
  | { type: "socket_opened" }
  | { type: "socket_closed"; code: number; reason: string; hasSession: boolean }
  | { type: "socket_gave_up" }
  | { type: "server_message"; message: ServerMessage; now: number }
  | { type: "error_dismissed" }
  | { type: "emoji_expired"; id: number }
  | { type: "reset" };

export const initialNet: ClientNet = {
  conn: "idle",
  server: null,
  events: null,
  snap: false,
  error: null,
  ended: null,
  refused: null,
  replaced: false,
  removed: false,
  gaveUp: false,
  emojis: [],
  lastSeq: 0,
  errorSeq: 0,
  emojiSeq: 0,
};

function endedFallback(): string {
  return "This game has ended. Create a new room.";
}

export function reduce(state: ClientNet, action: NetAction): ClientNet {
  switch (action.type) {
    case "socket_connecting":
      return {
        ...state,
        conn: "connecting",
        error: null,
        ended: null,
        refused: null,
        replaced: false,
        removed: false,
        gaveUp: false,
      };
    case "socket_opened":
      return { ...state, conn: "open" };
    case "error_dismissed":
      return { ...state, error: null };
    case "emoji_expired":
      return { ...state, emojis: state.emojis.filter((e) => e.id !== action.id) };
    case "reset":
      return { ...initialNet };
    case "socket_gave_up":
      return { ...state, conn: "closed", gaveUp: true };
    case "socket_closed": {
      if (action.code === 4001) {
        return { ...state, conn: "closed", ended: state.ended ?? endedFallback() };
      }
      if (action.code === 4002) {
        return { ...state, conn: "closed", refused: state.error?.message ?? "Could not join this room." };
      }
      if (action.code === 4003) {
        return { ...state, conn: "closed", replaced: true };
      }
      if (action.code === 1000 && action.reason === "left") {
        return { ...state, conn: "closed", removed: true };
      }
      if (action.hasSession) {
        return { ...state, conn: "reconnecting", gaveUp: false };
      }
      return { ...state, conn: "closed" };
    }
    case "server_message": {
      const msg = action.message;
      if (msg.type === "state") {
        const seq = msg.events?.seq ?? null;
        const snap = seq === null ? state.server === null : seq > state.lastSeq + 1 || (state.server === null && seq > 0);
        return {
          ...state,
          conn: "open",
          server: { state: msg.state, you: msg.you },
          events: msg.events,
          snap,
          lastSeq: seq ?? state.lastSeq,
          ended: null,
        };
      }
      if (msg.type === "error") {
        const id = state.errorSeq + 1;
        return {
          ...state,
          error: { id, message: msg.message, choiceSeats: msg.choiceSeats },
          errorSeq: id,
        };
      }
      if (msg.type === "emoji") {
        const id = state.emojiSeq + 1;
        return {
          ...state,
          emojis: [...state.emojis, { id, seat: msg.seat, emoji: msg.id, at: action.now }],
          emojiSeq: id,
        };
      }
      return { ...state, conn: "closed", ended: msg.reason };
    }
  }
}
