import { describe, expect, it } from "vitest";

import { CONFIG } from "../config";
import { startGame } from "../engine/game";
import type { JoinRequest } from "./membership";
import {
  joinRoom,
  leaveRoom,
  shouldEndRoom,
  sweep,
  syncPresence,
  touch,
} from "./membership";
import type { RoomState } from "./model";
import { createRoomState } from "./model";

const NOW = 1_000_000;

const joined = (room: RoomState, req: JoinRequest, now = NOW) => {
  const result = joinRoom(room, req, now, () => 0);
  if (!result.ok) throw new Error(result.error);
  return { room: result.room, session: result.session };
};

const memberOf = (room: RoomState, session: string) => {
  const member = room.members.find((candidate) => candidate.session === session);
  if (member === undefined) throw new Error(`Session ${session} is missing.`);
  return member;
};

/** Red seat 0 and Green seat 3 in a running game, already synced. */
const started = (): RoomState => {
  let room = createRoomState("ABCD");
  room = joined(room, { name: "Red", seat: 0 }).room;
  room = joined(room, { name: "Green", seat: 3 }).room;

  const result = startGame(room.game, () => 0);
  if (!result.ok) throw new Error(result.error);
  return syncPresence({ ...room, game: result.game }, NOW);
};

describe("joinRoom", () => {
  it("fills seats in join order 0, 2, 1, 3 and makes the fifth person a spectator", () => {
    const first = joined(createRoomState("ABCD"), { name: "P1" });
    expect(first.room.game.host).toBe(0);

    let room = first.room;
    const sessions = [first.session];
    for (const name of ["P2", "P3", "P4"]) {
      const result = joined(room, { name });
      room = result.room;
      sessions.push(result.session);
    }

    const fifth = joined(room, { name: "P5" });
    room = fifth.room;
    sessions.push(fifth.session);

    expect(room.members.map((member) => member.seat)).toEqual([0, 2, 1, 3, null]);
    expect(room.members[4]?.role).toBe("spectator");
    expect(room.game.players.map((player) => player.seat)).toEqual([0, 2, 1, 3]);
    expect(new Set(sessions).size).toBe(5);
  });

  it("seats an explicit free colour, refuses a taken one and refuses seats after the start", () => {
    let room = createRoomState("ABCD");
    room = joined(room, { name: "Red", seat: 0 }).room;
    const green = joined(room, { name: "Green", seat: 3 });
    room = green.room;

    expect(memberOf(room, green.session).seat).toBe(3);

    expect(joinRoom(room, { name: "Blue", seat: 0 }, NOW, () => 0)).toEqual({
      ok: false,
      error: "Red is already taken. Choose another color or spectate.",
    });

    const game = startGame(room.game, () => 0);
    if (!game.ok) throw new Error(game.error);
    room = syncPresence({ ...room, game: game.game }, NOW);

    expect(joinRoom(room, { name: "Late", seat: 1 }, NOW, () => 0)).toEqual({
      ok: false,
      error: "This match has already started. Join as a spectator.",
    });

    const late = joined(room, { name: "Late" });
    expect(memberOf(late.room, late.session)).toMatchObject({ role: "spectator", seat: null });
  });

  it("caps spectators at two, lets the spectator choice beat a seat, and frees a slot on leave", () => {
    let room = started();
    const first = joined(room, { name: "S1", role: "spectator", seat: 0 });
    room = first.room;
    expect(memberOf(room, first.session)).toMatchObject({ role: "spectator", seat: null });

    const second = joined(room, { name: "S2", role: "spectator" });
    room = second.room;

    expect(joinRoom(room, { name: "S3", role: "spectator" }, NOW, () => 0)).toEqual({
      ok: false,
      error: "The spectator area is full.",
    });

    room = leaveRoom(room, first.session, NOW);
    expect(room.members.some((member) => member.session === first.session)).toBe(false);

    const replacement = joined(room, { name: "S3", role: "spectator" });
    expect(
      replacement.room.members
        .filter((member) => member.role === "spectator")
        .map((member) => member.name),
    ).toEqual(["S2", "S3"]);
  });

  it("sanitises names and gives every member a unique session", () => {
    let room = createRoomState("ABCD");
    room = joined(room, { name: "  A\u0000lice  " }).room;
    room = joined(room, { name: "   " }).room;

    expect(room.members.map((member) => member.name)).toEqual(["Alice", "Guest"]);
    expect(new Set(room.members.map((member) => member.session)).size).toBe(2);
  });

  it("restores seat and role on reconnect, clears away/wait and keeps the new host", () => {
    let room = started();
    const red = room.members.find((member) => member.seat === 0);
    if (red === undefined) throw new Error("Red is missing.");

    room = leaveRoom(room, red.session, NOW);
    expect(memberOf(room, red.session).connected).toBe(false);
    expect(room.game.host).toBe(3);

    room = {
      ...room,
      members: room.members.map((member) =>
        member.session === red.session
          ? { ...member, lastSeenAt: NOW - 60_000, awayAt: NOW - 60_000, waitUntil: NOW + 5000, lastEmojiAt: null }
          : member,
      ),
    };

    const result = joinRoom(room, { session: red.session, name: "Not Red" }, NOW + 1000, () => 0);
    if (!result.ok) throw new Error(result.error);

    expect(result.session).toBe(red.session);
    expect(memberOf(result.room, red.session)).toMatchObject({
      name: "Red",
      role: "player",
      seat: 0,
      connected: true,
      lastSeenAt: NOW + 1000,
      awayAt: null,
      waitUntil: null,
  lastEmojiAt: null,
    });
    expect(result.room.game.host).toBe(3);
    expect(result.room.game.players.find((player) => player.seat === 0)?.connected).toBe(true);
  });
});

describe("presence", () => {
  it("clears a silence-based away on touch but keeps a wait deadline", () => {
    let room = started();
    const red = room.members.find((member) => member.seat === 0);
    if (red === undefined) throw new Error("Red is missing.");

    room = {
      ...room,
      members: room.members.map((member) =>
        member.session === red.session
          ? { ...member, lastSeenAt: NOW - 60_000, awayAt: NOW - 60_000, waitUntil: NOW + 5000, lastEmojiAt: null }
          : member,
      ),
    };

    const synced = syncPresence(room, NOW);
    expect(synced.game.players.find((player) => player.seat === 0)?.connected).toBe(false);
    expect(memberOf(synced, red.session).awayAt).toBe(NOW - 60_000);

    const touched = touch(synced, red.session, NOW);
    expect(memberOf(touched, red.session)).toMatchObject({
      lastSeenAt: NOW,
      awayAt: null,
      waitUntil: NOW + 5000, lastEmojiAt: null,
    });
    expect(touched.game.players.find((player) => player.seat === 0)?.connected).toBe(true);
  });

  it("sweeps a silent lobby player after thirty seconds and frees the seat", () => {
    let room = createRoomState("ABCD");
    room = joined(room, { name: "Red", seat: 0 }).room;
    const green = joined(room, { name: "Green", seat: 3 });
    room = green.room;

    const red = room.members.find((member) => member.seat === 0);
    if (red === undefined) throw new Error("Red is missing.");
    room = leaveRoom(room, red.session, NOW);

    const early = sweep(room, NOW + CONFIG.AWAY_AFTER_MS - 1);
    expect(early.changed).toBe(false);
    expect(early.removedSeats).toEqual([]);
    expect(early.room.game.players.map((player) => player.seat)).toEqual([0, 3]);

    const lateAt = NOW + CONFIG.AWAY_AFTER_MS;
    room = touch(room, green.session, lateAt);
    const late = sweep(room, lateAt);
    expect(late.changed).toBe(true);
    expect(late.removedSeats).toEqual([0]);
    expect(late.room.members.some((member) => member.session === red.session)).toBe(false);
    expect(late.room.game.players.map((player) => player.seat)).toEqual([3]);
    expect(late.room.game.host).toBe(3);

    const rejoin = joined(late.room, { name: "New" });
    expect(memberOf(rejoin.room, rejoin.session).seat).toBe(0);
  });

  it("keeps all-away lobby players for the room grace period instead of sweeping them", () => {
    let room = createRoomState("ABCD");
    room = joined(room, { name: "Red", seat: 0 }).room;
    room = joined(room, { name: "Blue", seat: 1 }).room;

    const red = room.members.find((member) => member.seat === 0);
    const blue = room.members.find((member) => member.seat === 1);
    if (red === undefined || blue === undefined) throw new Error("Players are missing.");

    room = leaveRoom(room, red.session, NOW);
    room = leaveRoom(room, blue.session, NOW);

    const afterAway = sweep(room, NOW + CONFIG.AWAY_AFTER_MS);
    expect(afterAway.removedSeats).toEqual([]);
    expect(afterAway.room.members.map((member) => member.seat)).toEqual([0, 1]);
    expect(shouldEndRoom(afterAway.room, NOW + CONFIG.ROOM_GRACE_MS - 1)).toBe(false);

    const atGrace = sweep(room, NOW + CONFIG.ROOM_GRACE_MS);
    expect(atGrace.removedSeats).toEqual([]);
    expect(atGrace.room.members).toHaveLength(2);
    expect(shouldEndRoom(atGrace.room, NOW + CONFIG.ROOM_GRACE_MS)).toBe(true);
  });

  it("never removes anybody automatically in a running game", () => {
    const room = started();
    const red = room.members.find((member) => member.seat === 0);
    if (red === undefined) throw new Error("Red is missing.");

    const result = sweep(leaveRoom(room, red.session, NOW), NOW + CONFIG.REMOVE_PROMPT_AFTER_MS * 10);

    expect(result.removedSeats).toEqual([]);
    expect(result.room.game.players).toHaveLength(2);
    expect(result.room.members.some((member) => member.session === red.session)).toBe(true);
    expect(result.room.game.phase).toBe("playing");
  });
});

describe("shouldEndRoom", () => {
  it("keeps a disconnected room for the grace period, then ends it", () => {
    const room = started();
    const red = room.members.find((member) => member.seat === 0);
    const green = room.members.find((member) => member.seat === 3);
    if (red === undefined || green === undefined) throw new Error("Players are missing.");

    let next = leaveRoom(room, red.session, NOW);
    next = leaveRoom(next, green.session, NOW);

    expect(shouldEndRoom(next, NOW + CONFIG.ROOM_GRACE_MS - 1)).toBe(false);
    expect(shouldEndRoom(next, NOW + CONFIG.ROOM_GRACE_MS)).toBe(true);
  });

  it("keeps the room when a lone player reconnects inside the grace period", () => {
    const room = started();
    const red = room.members.find((member) => member.seat === 0);
    const green = room.members.find((member) => member.seat === 3);
    if (red === undefined || green === undefined) throw new Error("Players are missing.");

    let next = leaveRoom(room, red.session, NOW);
    next = leaveRoom(next, green.session, NOW);
    expect(shouldEndRoom(next, NOW + 20000)).toBe(false);

    const rejoined = joined(next, { session: red.session, name: "Red" }, NOW + 20000);
    expect(shouldEndRoom(rejoined.room, NOW + 20000)).toBe(false);
    expect(rejoined.room.game.players.find((player) => player.seat === 0)?.connected).toBe(true);
  });

  it("ends when only spectators stay after the remove delay", () => {
    const room = started();
    const red = room.members.find((member) => member.seat === 0);
    const green = room.members.find((member) => member.seat === 3);
    if (red === undefined || green === undefined) throw new Error("Players are missing.");

    const spectator = joined(room, { name: "Watcher", role: "spectator" });
    let next = leaveRoom(spectator.room, red.session, NOW);
    next = leaveRoom(next, green.session, NOW);

    expect(shouldEndRoom(next, NOW + CONFIG.REMOVE_PROMPT_AFTER_MS - 1)).toBe(false);
    expect(shouldEndRoom(next, NOW + CONFIG.REMOVE_PROMPT_AFTER_MS)).toBe(true);

    const noSpectator = leaveRoom(next, spectator.session, NOW);
    expect(shouldEndRoom(noSpectator, NOW + CONFIG.ROOM_GRACE_MS - 1)).toBe(false);
    expect(shouldEndRoom(noSpectator, NOW + CONFIG.ROOM_GRACE_MS)).toBe(true);
  });
});

describe("purity", () => {
  it("never mutates the room passed in", () => {
    const room = started();
    const before = structuredClone(room);
    const red = room.members.find((member) => member.seat === 0);
    if (red === undefined) throw new Error("Red is missing.");

    joined(room, { name: "Late" });
    leaveRoom(room, red.session, NOW);
    touch(room, red.session, NOW + 1);
    syncPresence(room, NOW + CONFIG.AWAY_AFTER_MS + 1);
    sweep(room, NOW + CONFIG.REMOVE_PROMPT_AFTER_MS);
    shouldEndRoom(room, NOW + CONFIG.REMOVE_PROMPT_AFTER_MS);

    expect(room).toEqual(before);
  });
});



