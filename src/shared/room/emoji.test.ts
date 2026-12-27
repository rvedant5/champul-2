import { describe, expect, it } from "vitest";

import { CONFIG } from "../config";
import type { RandomBits } from "../engine/dice";
import { addPlayer, createGame, startGame } from "../engine/game";
import type { Seat } from "../types";
import { handleMessage } from "./handle";
import type { HandleContext } from "./result";
import type { Member, RoomState } from "./model";

const NOW = 1_000_000;
const seatMember = (seat: Seat): Member => ({ session: `s-${seat}`, name: `P${seat}`, role: "player", seat, connected: true, lastSeenAt: NOW, awayAt: null, waitUntil: null, lastEmojiAt: null });
const spectator: Member = { session: "s-spec", name: "Watcher", role: "spectator", seat: null, connected: true, lastSeenAt: NOW, awayAt: null, waitUntil: null, lastEmojiAt: null };

const playing = (seats: readonly Seat[]): RoomState => {
  let game = createGame("ABCD");
  for (const seat of seats) {
    const added = addPlayer(game, seat);
    if (!added.ok) throw new Error(added.error);
    game = added.game;
  }
  const base: RoomState = { code: "ABCD", game: { ...game, host: seats[0] ?? null }, members: seats.map(seatMember), removedNames: {}, eventSeq: 0, lastEvents: null, lastRoll: null };
  const started = startGame(base.game, () => 0);
  if (!started.ok) throw new Error(started.error);
  return { ...base, game: started.game };
};

const ctx = (overrides: Partial<HandleContext> = {}): HandleContext => ({ now: NOW, bits: { bit: () => false } as RandomBits, int: () => 0, ...overrides });

describe("emoji", () => {
  it("returns the sender seat and id for a player", () => {
    const room = playing([0, 1]);
    const result = handleMessage(room, "s-0", { type: "emoji", id: 3 }, ctx());

    expect(result.error).toBeNull();
    expect(result.broadcast).toBe(false);
    expect(result.emoji).toEqual({ seat: 0, id: 3 });
    expect(result.room.eventSeq).toBe(0);
    expect(result.room.members.find((m) => m.session === "s-0")?.lastEmojiAt).toBe(NOW);
  });

  it("drops a second emoji within 2 seconds silently", () => {
    const room = playing([0, 1]);
    const first = handleMessage(room, "s-0", { type: "emoji", id: 1 }, ctx());
    const second = handleMessage(first.room, "s-0", { type: "emoji", id: 2 }, ctx({ now: NOW + 1999 }));

    expect(second.error).toBeNull();
    expect(second.broadcast).toBe(false);
    expect(second.emoji).toBeNull();
    expect(second.room.eventSeq).toBe(0);
    expect(second.room.members.find((m) => m.session === "s-0")?.lastEmojiAt).toBe(NOW);
  });

  it("accepts an emoji after the gap", () => {
    const room = playing([0, 1]);
    const first = handleMessage(room, "s-0", { type: "emoji", id: 1 }, ctx());
    const later = handleMessage(first.room, "s-0", { type: "emoji", id: 5 }, ctx({ now: NOW + CONFIG.EMOJI_MIN_GAP_MS }));

    expect(later.error).toBeNull();
    expect(later.emoji).toEqual({ seat: 0, id: 5 });
    expect(later.room.members.find((m) => m.session === "s-0")?.lastEmojiAt).toBe(NOW + CONFIG.EMOJI_MIN_GAP_MS);
  });

  it("refuses invalid ids and spectators with exact texts", () => {
    const room = { ...playing([0, 1]), members: [...playing([0, 1]).members, spectator] };

    expect(handleMessage(room, "s-0", { type: "emoji", id: -1 }, ctx()).error?.message).toBe("Unknown emoji.");
    expect(handleMessage(room, "s-0", { type: "emoji", id: 6 }, ctx()).error?.message).toBe("Unknown emoji.");
    expect(handleMessage(room, "s-spec", { type: "emoji", id: 0 }, ctx()).error?.message).toBe("Spectators cannot send emojis.");
  });

  it("never mutates the input room", () => {
    const room = playing([0, 1]);
    const before = structuredClone(room);
    handleMessage(room, "s-0", { type: "emoji", id: 2 }, ctx());
    expect(room).toEqual(before);
  });
});
