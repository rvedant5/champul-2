import { describe, expect, it } from "vitest";
import type { EventBatch, PublicState } from "../../shared/room/protocol";
import { makePublicPlayer, makeState } from "./testKit";
import { appendBatch, emptyLog, reduceLog, type LogState } from "./useGameLog";

const batch = (seq: number, events: EventBatch["events"]): EventBatch => ({ seq, events });
const state: PublicState = makeState({
  players: [makePublicPlayer(0, { name: "Red" }), makePublicPlayer(1, { name: "Blue" }), null, null],
});

describe("appendBatch", () => {
  it("appends described lines and advances id, capped at 40", () => {
    let lines = [] as { id: number; text: string }[];
    let nextId = 1;
    for (let seq = 1; seq <= 45; seq += 1) {
      const out = appendBatch(lines, batch(seq, [{ type: "turn", seat: (seq % 2) as 0 | 1 }]), state, nextId);
      lines = out.lines;
      nextId = out.nextId;
    }
    expect(lines).toHaveLength(40);
    expect(lines[0].id).toBe(6);
    expect(lines[39].id).toBe(45);
  });
});

describe("reduceLog", () => {
  it("appends one batch and advances seq", () => {
    const next = reduceLog(emptyLog(), batch(1, [{ type: "turn", seat: 0 }]), state, false);
    expect(next.lastSeq).toBe(1);
    expect(next.lines).toEqual([{ id: 1, text: "It is Red's turn." }]);
  });

  it("dedupes by seq", () => {
    const once = reduceLog(emptyLog(), batch(2, [{ type: "turn", seat: 0 }]), state, false);
    const twice = reduceLog(once, batch(2, [{ type: "turn", seat: 1 }]), state, false);
    expect(twice).toEqual(once);
  });

  it("adds one reconnect line on snap and does not replay batch", () => {
    const next = reduceLog(emptyLog(), batch(9, [{ type: "turn", seat: 0 }]), state, true);
    expect(next.lines).toEqual([{ id: 1, text: "Reconnected - showing the latest board." }]);
    expect(next.lastSeq).toBe(9);
  });
});
