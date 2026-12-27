import { describe, expect, it } from "vitest";
import { CONFIG } from "../../shared/config";
import { initialNet, reduce } from "./reducer";
import type { ServerMessage } from "../../shared/room/protocol";

const stateMsg = (seq: number | null): ServerMessage => ({
  type: "state",
  state: {
    code: "ABCD",
    phase: "lobby",
    players: [null, null, null, null],
    spectators: [],
    tokens: [],
    landedThisTurn: [],
    turn: 0,
    hostSeat: 0,
    lastRoll: null,
    places: [],
    removePrompt: null,
    legal: null,
  },
  you: { role: "player", seat: 0, name: "Rv", session: "s1", isHost: true },
  events: seq === null ? null : { seq, events: [] },
});

describe("net reducer", () => {
  it("handles state and snap detection", () => {
    let s = reduce(initialNet, { type: "socket_connecting" });
    expect(s.conn).toBe("connecting");
    s = reduce(s, { type: "socket_opened" });
    s = reduce(s, { type: "server_message", message: stateMsg(1), now: 10 });
    expect(s.server?.you.session).toBe("s1");
    expect(s.snap).toBe(true); // first state for this client: safe to snap
    s = reduce(s, { type: "server_message", message: stateMsg(3), now: 11 });
    expect(s.snap).toBe(true);
    s = reduce(s, { type: "server_message", message: stateMsg(4), now: 12 });
    expect(s.snap).toBe(false);
  });

  it("stores errors and prunes expired emoji on arrival", () => {
    let s = reduce(initialNet, { type: "server_message", message: { type: "error", message: "Nope" }, now: 1 });
    expect(s.error?.message).toBe("Nope");
    s = reduce(s, { type: "error_dismissed" });
    expect(s.error).toBeNull();
    s = reduce(s, { type: "server_message", message: { type: "emoji", seat: 0, id: 2 }, now: 1000 });
    expect(s.emojis).toHaveLength(1);
    const ttl = CONFIG.EMOJI_BUBBLE_MS;
    const kept = reduce(s, { type: "server_message", message: { type: "emoji", seat: 1, id: 3 }, now: 1000 + ttl - 1 });
    expect(kept.emojis.map((e) => e.seat)).toEqual([0, 1]);
    const pruned = reduce(kept, { type: "server_message", message: { type: "emoji", seat: 0, id: 4 }, now: 1000 + ttl });
    expect(pruned.emojis.map((e) => e.emoji)).toEqual([3, 4]);
    expect(pruned.emojis[0]?.at).toBe(1000 + ttl - 1);
    expect(pruned.emojiSeq).toBe(3);
  });

  it("maps close codes to terminal/refused/replaced/reconnecting", () => {
    const ended = reduce(initialNet, { type: "socket_closed", code: 4001, reason: "ended", hasSession: true });
    expect(ended.ended).toContain("ended");
    const replaced = reduce(initialNet, { type: "socket_closed", code: 4003, reason: "replaced", hasSession: true });
    expect(replaced.replaced).toBe(true);
    const refused = reduce({ ...initialNet, error: { id: 1, message: "Bad seat." } }, { type: "socket_closed", code: 4002, reason: "refused", hasSession: false });
    expect(refused.refused).toBe("Bad seat.");
    const reconnecting = reduce(initialNet, { type: "socket_closed", code: 1006, reason: "", hasSession: true });
    expect(reconnecting.conn).toBe("reconnecting");
  });
});

