import { describe, expect, it } from "vitest";

import type { GameEvent } from "../engine/events";
import type { Roll } from "../types";
import { recordBatch } from "./batch";
import type { Member } from "./model";
import { createRoomState } from "./model";
import { projectState } from "./projection";

const roll: Roll = {
  shells: [true, false, false, false],
  up: 1,
  value: 1,
  bonus: false,
  seq: 1,
};

const rollEvent: GameEvent = { type: "roll", seat: 0, roll, wiped: false };
const turnEvent: GameEvent = { type: "turn", seat: 0 };

const watcher: Member = {
  session: "s1",
  name: "Watcher",
  role: "spectator",
  seat: null,
  connected: true,
  lastSeenAt: 0,
  awayAt: null,
  waitUntil: null,
  lastEmojiAt: null,
};

const roomWithMember = () => {
  const room = createRoomState("ABCD");
  room.members.push(watcher);
  return room;
};

describe("recordBatch", () => {
  it("increments eventSeq and stores the batch", () => {
    const room = createRoomState("ABCD");
    const next = recordBatch(room, [turnEvent]);

    expect(next.eventSeq).toBe(1);
    expect(next.lastEvents).toEqual({ seq: 1, events: [turnEvent] });
    expect(next.lastRoll).toBeNull();
  });

  it("updates lastRoll from a roll event and keeps it afterwards", () => {
    const room = createRoomState("ABCD");
    const rolled = recordBatch(room, [rollEvent]);

    expect(rolled.lastRoll).toEqual(roll);

    const moved = recordBatch(rolled, [turnEvent]);
    expect(moved.lastRoll).toEqual(roll);
    expect(moved.eventSeq).toBe(2);
  });

  it("uses the last roll when a batch has several", () => {
    const later: Roll = {
      shells: [false, true, false, false],
      up: 2,
      value: 2,
      bonus: false,
      seq: 2,
    };
    const next = recordBatch(createRoomState("ABCD"), [
      rollEvent,
      { type: "roll", seat: 1, roll: later, wiped: false },
    ]);

    expect(next.lastRoll).toEqual(later);
  });

  it("never mutates the input and projection keeps showing the roll", () => {
    const room = roomWithMember();
    const before = structuredClone(room);
    const rolled = recordBatch(room, [rollEvent]);
    const moved = recordBatch(rolled, [turnEvent]);
    const projected = projectState(moved, "s1", 0);

    expect(room).toEqual(before);
    expect(rolled).not.toBe(room);
    expect(projected?.state.lastRoll).toEqual(roll);
  });
});
