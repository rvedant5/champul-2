import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ServerMessage } from "../shared/room/protocol";
import { RoomDO, type Env } from "./room-do";

const NOW = 1_000_000;
const SWEEP_EVERY_MS = 10_000;

class FakeSocket extends EventTarget {
  readyState = 0;
  closed: { code?: number; reason?: string } | null = null;
  failSend = false;
  private readonly sent: string[] = [];

  accept(): void {
    this.readyState = 1;
  }

  send(data: string): void {
    if (this.failSend) throw new Error("send failed");
    this.sent.push(data);
  }

  close(code?: number, reason?: string): void {
    this.closed = { code, reason };
    this.readyState = 3;
    this.dispatchEvent(new Event("close"));
  }

  messages(): ServerMessage[] {
    return this.sent.map((raw) => JSON.parse(raw) as ServerMessage);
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

  const before = pairs.length;
  await room.fetch(request);
  const pair = pairs[pairs.length - 1];
  if (pairs.length !== before + 1 || pair === undefined) throw new Error("No socket pair was created.");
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

describe("RoomDO", () => {
  it("ends a room after its only spectator leaves", async () => {
    const room = makeRoom();
    const spectator = await open(room, "?create=1&name=Watcher&role=spectator");
    spectator.close(1000, "bye");

    vi.advanceTimersByTime(SWEEP_EVERY_MS);

    const probe = await open(room, "?name=Late");
    expect(probe.messages()[0]).toMatchObject({ type: "ended" });
  });

  it("drops and leaves a member when sending to their socket fails", async () => {
    const room = makeRoom();
    const ann = await open(room, "?create=1&name=Ann&seat=0");
    const ben = await open(room, "?name=Ben&seat=1");
    ann.failSend = true;

    await open(room, "?name=Cat&role=spectator");

    expect(ann.closed).toMatchObject({ code: 1011, reason: "error" });
    const last = ben.lastState();
    expect(last).toBeDefined();
    if (last === undefined) return;
    expect(last.state.hostSeat).toBe(1);
    expect(last.state.players[0]).toMatchObject({ name: "Ann", away: true, removed: false });
    expect(last.you.seat).toBe(1);
  });
});
