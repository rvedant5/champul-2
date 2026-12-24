import { CONFIG } from "../config";
import { SEAT_NAMES } from "../board";
import { addPlayer, removePlayer, type RandomInt } from "../engine/game";
import { nextFreeSeat, nextHost } from "../engine/seats";
import type { Seat } from "../types";
import type { Member, RoomState } from "./model";
import { newSessionId, sanitizeName } from "./util";

export interface JoinRequest {
  session?: string;
  name: unknown;
  seat?: Seat;
  role?: "spectator";
}

export type JoinResult =
  | { ok: true; room: RoomState; session: string }
  | { ok: false; error: string };

export interface SweepResult {
  room: RoomState;
  changed: boolean;
  removedSeats: Seat[];
}

/** Present means the socket is open and the last message/ping is still fresh. */
const isPresent = (member: Member, now: number): boolean =>
  member.connected && now - member.lastSeenAt < CONFIG.AWAY_AFTER_MS;

const memberAt = (room: RoomState, seat: Seat): Member | undefined =>
  room.members.find((member) => member.role === "player" && member.seat === seat);

/** A fresh session id that cannot collide with any member already in the room. */
const uniqueSession = (room: RoomState, rng: RandomInt): string => {
  const taken = new Set(room.members.map((member) => member.session));

  for (let attempt = 0; attempt < 32; attempt += 1) {
    const session = newSessionId((size) => (rng(size) + attempt) % size);
    if (!taken.has(session)) return session;
  }

  throw new Error("Could not allocate a unique session id.");
};

const newMember = (
  session: string,
  name: string,
  role: Member["role"],
  seat: Seat | null,
  now: number,
): Member => ({
  session,
  name,
  role,
  seat,
  connected: true,
  lastSeenAt: now,
  awayAt: null,
  waitUntil: null,
  lastEmojiAt: null,
});

const addSeated = (
  room: RoomState,
  name: string,
  seat: Seat,
  now: number,
  rng: RandomInt,
): JoinResult => {
  const added = addPlayer(room.game, seat);
  if (!added.ok) return { ok: false, error: added.error };

  const session = uniqueSession(room, rng);
  const next: RoomState = {
    ...room,
    game: added.game,
    members: [...room.members, newMember(session, name, "player", seat, now)],
  };

  return { ok: true, room: syncPresence(next, now), session };
};

const addSpectator = (room: RoomState, name: string, now: number, rng: RandomInt): JoinResult => {
  const count = room.members.filter((member) => member.role === "spectator").length;
  if (count >= CONFIG.SPECTATOR_MAX) {
    return { ok: false, error: "The spectator area is full." };
  }

  const session = uniqueSession(room, rng);
  const next: RoomState = {
    ...room,
    members: [...room.members, newMember(session, name, "spectator", null, now)],
  };

  return { ok: true, room: syncPresence(next, now), session };
};

/**
 * Join or reconnect. A known session always comes back into its old role and
 * seat; everybody else is seated by preference or the room's join order. The
 * spectator choice wins over a requested seat.
 */
export function joinRoom(room: RoomState, req: JoinRequest, now: number, rng: RandomInt): JoinResult {
  if (req.session !== undefined) {
    const known = room.members.find((member) => member.session === req.session);
    if (known !== undefined) {
      const members = room.members.map((member) =>
        member.session === known.session
          ? { ...member, connected: true, lastSeenAt: now, awayAt: null, waitUntil: null }
          : member,
      );

      return { ok: true, room: syncPresence({ ...room, members }, now), session: known.session };
    }
  }

  const name = sanitizeName(req.name);

  if (req.role === "spectator") return addSpectator(room, name, now, rng);

  if (req.seat !== undefined) {
    if (room.game.phase !== "lobby") {
      return { ok: false, error: "This match has already started. Join as a spectator." };
    }
    if (room.game.players.some((player) => player.seat === req.seat)) {
      return {
        ok: false,
        error: `${SEAT_NAMES[req.seat]} is already taken. Choose another color or spectate.`,
      };
    }

    return addSeated(room, name, req.seat, now, rng);
  }

  if (room.game.phase !== "lobby") return addSpectator(room, name, now, rng);

  const seat = nextFreeSeat(room.game.players.map((player) => player.seat));
  if (seat === null) return addSpectator(room, name, now, rng);

  return addSeated(room, name, seat, now, rng);
}

/** A socket closed: spectators leave at once, players stay seated and wait. */
export function leaveRoom(room: RoomState, session: string, now: number): RoomState {
  const member = room.members.find((candidate) => candidate.session === session);
  if (member === undefined) return room;

  if (member.role === "spectator") {
    const members = room.members.filter((candidate) => candidate.session !== session);
    return syncPresence({ ...room, members }, now);
  }

  const members = room.members.map((candidate) =>
    candidate.session === session
      ? { ...candidate, connected: false, awayAt: candidate.awayAt ?? now }
      : candidate,
  );

  return syncPresence({ ...room, members }, now);
}

/** Any message or ping: refresh liveness and clear a silence-based away mark. */
export function touch(room: RoomState, session: string, now: number): RoomState {
  const member = room.members.find((candidate) => candidate.session === session);
  if (member === undefined) return room;

  const members = room.members.map((candidate) =>
    candidate.session === session
      ? { ...candidate, lastSeenAt: now, awayAt: candidate.connected ? null : candidate.awayAt }
      : candidate,
  );

  return syncPresence({ ...room, members }, now);
}

/**
 * Mirror member liveness into the engine and hand host duty on when the host is
 * not present. A returning old host never takes the duty back.
 */
export function syncPresence(room: RoomState, now: number): RoomState {
  let changed = false;

  const players = room.game.players.map((player) => {
    const member = memberAt(room, player.seat);
    const connected = member !== undefined && isPresent(member, now);
    if (player.connected === connected) return player;

    changed = true;
    return { ...player, connected };
  });

  const members = room.members.map((member) => {
    const present = isPresent(member, now);
    if (present) {
      if (member.awayAt === null) return member;
      changed = true;
      return { ...member, awayAt: null };
    }

    if (member.awayAt !== null) return member;
    changed = true;
    return { ...member, awayAt: now };
  });

  const hostPresent =
    room.game.host !== null &&
    players.some((player) => player.seat === room.game.host && player.connected);
  const host = hostPresent ? room.game.host : nextHost(players, room.game.host);

  if (!changed && host === room.game.host) return room;

  return { ...room, game: { ...room.game, players, host }, members };
}

/**
 * Drop silent lobby players. A running or finished match never removes anybody
 * automatically; the host decision belongs to M5c.
 */
export function sweep(room: RoomState, now: number): SweepResult {
  const synced = syncPresence(room, now);

  if (synced.game.phase !== "lobby") {
    return { room: synced, changed: synced !== room, removedSeats: [] };
  }

  let game = synced.game;
  let members = synced.members;
  const removedSeats: Seat[] = [];
  const anyonePresent = synced.members.some((member) => isPresent(member, now));

  if (!anyonePresent) {
    // Keep the lobby intact for the room grace period so a returning player can reclaim a seat.
    return { room: synced, changed: synced !== room, removedSeats };
  }

  for (const member of synced.members) {
    if (member.role !== "player" || member.seat === null) continue;
    if (member.awayAt === null) continue;
    if (now - member.awayAt < CONFIG.AWAY_AFTER_MS) continue;

    const removed = removePlayer(game, member.seat);
    if (!removed.ok) continue;

    game = removed.game;
    members = members.filter((candidate) => candidate.session !== member.session);
    removedSeats.push(member.seat);
  }

  if (removedSeats.length === 0) {
    return { room: synced, changed: synced !== room, removedSeats };
  }

  return {
    room: syncPresence({ ...synced, game, members }, now),
    changed: true,
    removedSeats,
  };
}

/**
 * The room is dead when every socket has been closed long enough (grace for
 * refresh / phone lock / app switch), or when only spectators are connected and
 * no player has been present for the remove-prompt delay.
 */
export function shouldEndRoom(room: RoomState, now: number): boolean {
  if (room.members.length === 0) return true;

  const players = room.members.filter((member) => member.role === "player");
  if (players.length === 0) return false;

  if (room.members.every((member) => !member.connected)) {
    const goneSince = Math.max(...room.members.map((member) => Math.max(member.lastSeenAt, member.awayAt ?? 0)));
    return now - goneSince >= CONFIG.ROOM_GRACE_MS;
  }

  if (players.some((member) => isPresent(member, now))) return false;

  const watching = room.members.some((member) => member.role === "spectator" && member.connected);
  if (!watching) return false;

  const absentSince = Math.max(...players.map((member) => member.awayAt ?? now));
  return now - absentSince >= CONFIG.REMOVE_PROMPT_AFTER_MS;
}
