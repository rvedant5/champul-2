import type { Seat } from "../../shared/types";

export interface WsJoinOptions {
  name: string;
  seat?: Seat;
  role?: "spectator";
  session?: string;
  create?: boolean;
}

export function buildWsUrl(origin: string, code: string, opts: WsJoinOptions): string {
  const url = new URL(origin);
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  url.pathname = `/ws/${code}`;
  url.search = "";
  url.searchParams.set("name", opts.name);
  if (opts.seat !== undefined) url.searchParams.set("seat", String(opts.seat));
  if (opts.role === "spectator") url.searchParams.set("role", "spectator");
  if (opts.session) url.searchParams.set("session", opts.session);
  if (opts.create) url.searchParams.set("create", "1");
  return url.toString();
}
