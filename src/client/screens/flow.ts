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
