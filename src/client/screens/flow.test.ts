import { describe, expect, it } from "vitest";
import { initialNet } from "../net/reducer";
import { screenFor, shouldAutoJoin } from "./flow";

const base = {
  route: { name: "room" as const, code: "ABCD" },
  net: initialNet,
  hasSession: false,
  confirmed: false,
};

describe("screenFor", () => {
  it("maps home and notfound", () => {
    expect(screenFor({ ...base, route: { name: "home" } })).toBe("home");
    expect(screenFor({ ...base, route: { name: "notfound" } })).toBe("notfound");
  });

  it("shows choose when entering a room without session/confirm", () => {
    expect(screenFor(base)).toBe("choose");
    expect(screenFor({ ...base, hasSession: true })).toBe("connecting");
    expect(screenFor({ ...base, confirmed: true })).toBe("connecting");
  });

  it("shows terminal and refusal states", () => {
    expect(screenFor({ ...base, net: { ...initialNet, ended: "ended" } })).toBe("ended");
    expect(screenFor({ ...base, net: { ...initialNet, replaced: true } })).toBe("replaced");
    expect(screenFor({ ...base, net: { ...initialNet, removed: true } })).toBe("removed");
    expect(screenFor({ ...base, net: { ...initialNet, refused: "nope" }, confirmed: true })).toBe("choose");
    expect(screenFor({ ...base, net: { ...initialNet, refused: "nope" }, hasSession: true })).toBe("choose");
  });

  it("shows connecting then room then lost", () => {
    expect(screenFor({ ...base, confirmed: true, net: { ...initialNet, conn: "connecting" } })).toBe("connecting");
    const serverNet = { ...initialNet, conn: "open" as const, server: { state: { code: "ABCD" } as never, you: { role: "player" } as never } };
    expect(screenFor({ ...base, confirmed: true, net: serverNet })).toBe("room");
    expect(screenFor({ ...base, confirmed: true, net: { ...initialNet, conn: "closed", gaveUp: true } })).toBe("lost");
  });
});

describe("shouldAutoJoin", () => {
  const ok = { roomCode: "ABCD", hasSession: true, confirmed: false, conn: "idle" as const, autoJoinedFor: null };

  it("allows refresh/reconnect with session when idle", () => {
    expect(shouldAutoJoin(ok)).toBe(true);
  });

  it("blocks manual confirm, missing session, missing room, and already-joined room", () => {
    expect(shouldAutoJoin({ ...ok, confirmed: true })).toBe(false);
    expect(shouldAutoJoin({ ...ok, hasSession: false })).toBe(false);
    expect(shouldAutoJoin({ ...ok, roomCode: null })).toBe(false);
    expect(shouldAutoJoin({ ...ok, autoJoinedFor: "ABCD" })).toBe(false);
  });

  it("blocks while connecting/open/reconnecting/closed and allows a different room once", () => {
    expect(shouldAutoJoin({ ...ok, conn: "connecting" })).toBe(false);
    expect(shouldAutoJoin({ ...ok, conn: "open" })).toBe(false);
    expect(shouldAutoJoin({ ...ok, conn: "reconnecting" })).toBe(false);
    expect(shouldAutoJoin({ ...ok, conn: "closed" })).toBe(false);
    expect(shouldAutoJoin({ ...ok, autoJoinedFor: "WXYZ" })).toBe(true);
  });
});
