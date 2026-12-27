import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ServerMessage } from "../shared/room/protocol";
import { RoomDO, type Env } from "./room-do";

const NOW = 1_000_000;

class FakeSocket extends EventTarget {
  readyState = 0;
  closed: { code?: number; reason?: string } | null = null;
  private readonly sent: string[] = [];

  accept(): void {
    this.readyState = 1;
  }

  send(data: string): void {
    this.sent.push(data);
  }

  close(code?: number, reason?: string): void {
    this.closed = { code, reason };
    this.readyState = 3;
    this.dispatchEvent(new Event("close"));
  }

  receive(data: unknown): void {
    this.dispatchEvent(new MessageEvent("message", { data }));
  }

  messages(): ServerMessage[] {
    return this.sent.map((raw) => JSON.parse(raw) as ServerMessage);
  }

  errors(): Array<Extract<ServerMessage, { type: "error" }>> {
    return this.messages().filter(
      (message): message is Extract<ServerMessage, { type: "error" }> => message.type === "error",
    );
  }

  lastState(): Extract<ServerMessage, { type: "state" }> | undefined {
    const states = this.messages().filter(
      (message): message is Extract<ServerMessage, { type: "state" }> => message.type === "state",
    );
    return states[states.length - 1];
  }
}

class FakeSocketPair {
  readonly 0 = new FakeSocket();
  readonly 1 = new FakeSocket();
}

class FakeResponse {
  readonly status: number;

  constructor(_body?: unknown, init?: { status?: number }) {
    this.status = init?.status ?? 200;
  }
}

let pairs: FakeSocketPair[] = [];

const makeRoom = (): RoomDO => new RoomDO({} as DurableObjectState, {} as Env);

const open = async (room: RoomDO, query: string): Promise<FakeSocket> => {
  const request = {
    url: `https://example.test/ws/ABCD${query}`,
    headers: { get: (name: string) => (name.toLowerCase() === "upgrade" ? "websocket" : null) },
  } as unknown as Request;

  await room.fetch(request);
  const pair = pairs[pairs.length - 1];
  if (pair === undefined) throw new Error("No socket pair was created.");
  return pair[1];
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  pairs = [];
  vi.stubGlobal(
    "WebSocketPair",
    class extends FakeSocketPair {
      constructor() {
        super();
        pairs.push(this);
      }
    },
  );
  vi.stubGlobal("Response", FakeResponse);
});

afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("RoomDO rate limit", () => {
  it("lets a burst of 20 through, drops the 21st with one warning, and leaves other sockets alone", async () => {
    const room = makeRoom();
    const ann = await open(room, "?create=1&name=Ann&seat=0");
    const ben = await open(room, "?name=Ben&seat=1");

    for (let i = 0; i < 20; i += 1) ann.receive(JSON.stringify({ type: "ping" }));
    expect(ann.errors()).toEqual([]);
    expect(ann.closed).toBeNull();

    ann.receive(JSON.stringify({ type: "ping" }));
    expect(ann.errors()).toEqual([{ type: "error", message: "Slow down." }]);

    // The flood is dropped before parsing, so even malformed frames only warn once per second.
    ann.receive("not json");
    ann.receive(JSON.stringify({ type: "ping" }));
    expect(ann.errors()).toHaveLength(1);

    // Ben's bucket is untouched and the room still accepts his actions.
    ben.receive(JSON.stringify({ type: "ping" }));
    ben.receive(JSON.stringify({ type: "emoji", id: 1 }));
    expect(ben.errors()).toEqual([]);
    expect(ben.messages().some((message) => message.type === "emoji" && message.id === 1)).toBe(true);
    expect(ann.messages().some((message) => message.type === "emoji" && message.id === 1)).toBe(true);
  });

  it("closes a socket that drops 200 messages in 10 seconds with code 4004", async () => {
    const room = makeRoom();
    const ann = await open(room, "?create=1&name=Ann&seat=0");
    const ben = await open(room, "?name=Ben&seat=1");

    for (let i = 0; i < 20; i += 1) ann.receive(JSON.stringify({ type: "ping" }));
    for (let i = 0; i < 200; i += 1) ann.receive(JSON.stringify({ type: "ping" }));

    expect(ann.closed).toEqual({ code: 4004, reason: "Too many messages" });
    expect(ann.errors()).toEqual([{ type: "error", message: "Slow down." }]);

    const last = ben.lastState();
    expect(last).toBeDefined();
    if (last === undefined) return;
    expect(last.state.hostSeat).toBe(1);
    expect(last.state.players[0]).toMatchObject({ name: "Ann", away: true, removed: false });
    expect(last.you.seat).toBe(1);
  });

  it("never trips for a player sending a message every 250 ms", async () => {
    const room = makeRoom();
    const ann = await open(room, "?create=1&name=Ann&seat=0");

    for (let i = 0; i < 60; i += 1) {
      vi.advanceTimersByTime(250);
      ann.receive(JSON.stringify({ type: "ping" }));
      if (i === 10) ann.receive(JSON.stringify({ type: "emoji", id: 0 }));
    }

    expect(ann.errors()).toEqual([]);
    expect(ann.closed).toBeNull();
    expect(ann.messages().some((message) => message.type === "emoji")).toBe(true);
  });
});
