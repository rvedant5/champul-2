import { describe, expect, it } from "vitest";

import { CONFIG } from "../config";
import { startGame } from "../engine/game";
import type { JoinRequest } from "./membership";
import { joinRoom, leaveRoom, shouldEndRoom, sweep, syncPresence, touch } from "./membership";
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
      waitUntil: NOW + 5000,
      lastEmojiAt: null,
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
