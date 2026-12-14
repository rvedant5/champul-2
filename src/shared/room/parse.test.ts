import { describe, expect, it } from "vitest";

import { parseClientMessage, parseFrame } from "./parse";

describe("parseClientMessage", () => {
  it("accepts every valid message type", () => {
    expect(parseClientMessage({ type: "start" })).toEqual({ type: "start" });
    expect(parseClientMessage({ type: "roll" })).toEqual({ type: "roll" });
    expect(parseClientMessage({ type: "declineMerge" })).toEqual({ type: "declineMerge" });
    expect(parseClientMessage({ type: "rematch" })).toEqual({ type: "rematch" });
    expect(parseClientMessage({ type: "ping" })).toEqual({ type: "ping" });
    expect(parseClientMessage({ type: "move", bankIndex: 0, tokenIds: ["0-0"] })).toEqual({
      type: "move",
      bankIndex: 0,
      tokenIds: ["0-0"],
    });
    expect(
      parseClientMessage({ type: "move", bankIndex: 2, tokenIds: ["0-0", "0-1"], captureSeat: 3 }),
    ).toEqual({
      type: "move",
      bankIndex: 2,
      tokenIds: ["0-0", "0-1"],
      captureSeat: 3,
    });
    expect(parseClientMessage({ type: "merge", tokenIds: ["0-0", "0-1"] })).toEqual({
      type: "merge",
      tokenIds: ["0-0", "0-1"],
    });
    expect(parseClientMessage({ type: "split", tokenIds: ["0-0"] })).toEqual({
      type: "split",
      tokenIds: ["0-0"],
    });
    expect(parseClientMessage({ type: "remove", seat: 2 })).toEqual({ type: "remove", seat: 2 });
    expect(parseClientMessage({ type: "waitMore", seat: 0 })).toEqual({
      type: "waitMore",
      seat: 0,
    });
    expect(parseClientMessage({ type: "emoji", id: 4 })).toEqual({ type: "emoji", id: 4 });
  });

  it("ignores unknown fields of a known type", () => {
    expect(parseClientMessage({ type: "roll", seat: "wrong", extra: true })).toEqual({
      type: "roll",
    });
    expect(parseClientMessage({ type: "start", tokenIds: 42 })).toEqual({ type: "start" });
  });

  it("rejects non-objects, unknown types and wrong field types", () => {
    const bad: unknown[] = [
      null,
      undefined,
      42,
      "start",
      [],
      {},
      { type: "dance" },
      { type: 7 },
      { type: "move", bankIndex: -1, tokenIds: ["0-0"] },
      { type: "move", bankIndex: 1.5, tokenIds: ["0-0"] },
      { type: "move", bankIndex: "0", tokenIds: ["0-0"] },
      { type: "move", tokenIds: ["0-0"] },
      { type: "move", bankIndex: 0 },
      { type: "move", bankIndex: 0, tokenIds: [] },
      { type: "move", bankIndex: 0, tokenIds: ["0-0", "0-1", "0-2"] },
      { type: "move", bankIndex: 0, tokenIds: [0] },
      { type: "move", bankIndex: 0, tokenIds: ["012345678"] },
      { type: "move", bankIndex: 0, tokenIds: ["0-0"], captureSeat: 4 },
      { type: "move", bankIndex: 0, tokenIds: ["0-0"], captureSeat: "1" },
      { type: "merge", tokenIds: "0-0" },
      { type: "split" },
      { type: "remove" },
      { type: "remove", seat: 4 },
      { type: "waitMore", seat: "0" },
      { type: "emoji" },
      { type: "emoji", id: 1.2 },
      { type: "emoji", id: "0" },
    ];

    for (const raw of bad) expect(parseClientMessage(raw)).toBeNull();
  });
});

describe("parseFrame", () => {
  it("parses valid JSON frames", () => {
    expect(parseFrame('{"type":"ping"}')).toEqual({ type: "ping" });
    expect(
      parseFrame('{"type":"move","bankIndex":0,"tokenIds":["0-0"],"captureSeat":2}'),
    ).toEqual({ type: "move", bankIndex: 0, tokenIds: ["0-0"], captureSeat: 2 });
  });

  it("rejects bad JSON, non-object payloads and oversize frames", () => {
    expect(parseFrame("not json")).toBeNull();
    expect(parseFrame("42")).toBeNull();
    expect(parseFrame("[]")).toBeNull();
    expect(parseFrame("x".repeat(2001))).toBeNull();

    const big = JSON.stringify({ type: "start", pad: "x".repeat(2000) });
    expect(big.length).toBeGreaterThan(2000);
    expect(parseFrame(big)).toBeNull();
  });
});
