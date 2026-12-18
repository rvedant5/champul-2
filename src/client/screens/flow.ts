import type { ClientNet } from "../net/reducer";
import type { Route } from "../router";

export type ScreenName =
  | "home"
  | "notfound"
  | "choose"
  | "connecting"
  | "room"
  | "ended"
  | "refused"
  | "replaced"
  | "removed"
  | "lost";

export interface ScreenInput {
  route: Route;
  net: ClientNet;
  hasSession: boolean;
  confirmed: boolean;
}

export function screenFor(input: ScreenInput): ScreenName {
  const { route, net, hasSession, confirmed } = input;

  if (route.name === "notfound") return "notfound";
  if (route.name === "home") return "home";

  if (net.ended) return "ended";
  if (net.replaced) return "replaced";
  if (net.removed) return "removed";
  if (net.refused) return "choose";

  if (!hasSession && !confirmed) return "choose";

  if (net.server === null && (net.conn === "connecting" || net.conn === "reconnecting" || net.conn === "idle")) {
    return "connecting";
  }

  if (net.conn === "closed" && net.gaveUp) {
    return "lost";
  }

  return "room";
}

export interface AutoJoinInput {
  roomCode: string | null;
  hasSession: boolean;
  confirmed: boolean;
  conn: ClientNet["conn"];
  autoJoinedFor: string | null;
}

/** True only for a session-backed auto-rejoin (refresh/reconnect), never after manual confirm. */
export function shouldAutoJoin(input: AutoJoinInput): boolean {
  return (
    input.roomCode !== null &&
    input.hasSession &&
    !input.confirmed &&
    input.conn === "idle" &&
    input.autoJoinedFor !== input.roomCode
  );
}
