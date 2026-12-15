import type { Seat } from "../shared/types";
import type { JoinRequest } from "../shared/room/membership";
import { sanitizeName } from "../shared/room/util";

export type JoinParams =
  | { ok: true; create: boolean; req: JoinRequest }
  | { ok: false; error: string };

const isSeat = (value: number): value is Seat => value === 0 || value === 1 || value === 2 || value === 3;

/** Parse /ws join data from the query string. Never throws. */
export function parseJoinParams(url: URL): JoinParams {
  const create = url.searchParams.get("create") === "1";

  const name = url.searchParams.has("name") ? sanitizeName(url.searchParams.get("name")) : "Guest";

  let seat: Seat | undefined;
  const rawSeat = url.searchParams.get("seat");
  if (rawSeat !== null) {
    if (!/^[0-3]$/.test(rawSeat)) return { ok: false, error: "Bad seat." };
    const value = Number(rawSeat);
    if (!isSeat(value)) return { ok: false, error: "Bad seat." };
    seat = value;
  }

  let role: "spectator" | undefined;
  const rawRole = url.searchParams.get("role");
  if (rawRole !== null) {
    if (rawRole !== "spectator") return { ok: false, error: "Bad role." };
    role = "spectator";
  }

  let session: string | undefined;
  const rawSession = url.searchParams.get("session");
  if (rawSession !== null) {
    if (rawSession.length === 0 || rawSession.length > 32) return { ok: false, error: "Bad session." };
    session = rawSession;
  }

  const req: JoinRequest = { name, seat, role, session };
  return { ok: true, create, req };
}
