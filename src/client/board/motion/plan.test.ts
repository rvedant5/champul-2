import { describe, expect, it } from "vitest";
import type { EventBatch, PublicState } from "../../../shared/room/protocol";
import type { Token } from "../../../shared/types";
import { makeState } from "../../game/testKit";
import { planMotion } from "./plan";

const batch = (events: EventBatch["events"]): EventBatch => ({ seq: 1, events });
const tok = (id: string, seat: 0 | 1 | 2 | 3 = 0): Token => ({ id, seat, zone: "home", pos: 0, unitId: null });

describe("planMotion", () => {
  it("returns [] when prev or batch is missing", () => {
    const next = makeState();
    expect(planMotion(null, next, batch([]))).toEqual([]);
    expect(planMotion(makeState(), next, null)).toEqual([]);
  });

  it("creates a walk job for a move with source path", () => {
    const prev = makeState({ tokens: [tok("0-0")] });
    const next = makeState({ tokens: [{ ...tok("0-0"), zone: "outer", pos: 2 }] });
    const jobs = planMotion(prev, next, batch([
      { type: "move", seat: 0, tokenIds: ["0-0"], from: { zone: "home", pos: 0 }, to: { zone: "outer", index: 2, coord: [3, 4] }, path: [[4, 2], [4, 3], [4, 4]] },
    ]));
    expect(jobs).toEqual([
      { kind: "walk", unitTokenIds: ["0-0"], path: [[4, 2], [4, 3], [4, 4]], startSlotFrom: "prev", seat: 0 },
    ]);
  });

  it("makes one walk job for a double (2 ids)", () => {
    const jobs = planMotion(makeState(), makeState(), batch([
      { type: "move", seat: 1, tokenIds: ["1-1", "1-0"], from: { zone: "outer", pos: 1 }, to: { zone: "outer", index: 3, coord: [4, 1] }, path: [[4, 3], [4, 2], [4, 1]] },
    ]));
    expect(jobs).toHaveLength(1);
    expect(jobs[0]).toMatchObject({ kind: "walk", unitTokenIds: ["1-0", "1-1"] });
  });

  it("creates a hold for a capture tied to the mover", () => {
    const jobs = planMotion(makeState(), makeState(), batch([
      { type: "move", seat: 0, tokenIds: ["0-0"], from: { zone: "outer", pos: 1 }, to: { zone: "outer", index: 2, coord: [4, 2] }, path: [[4, 3], [4, 2]] },
      { type: "capture", seat: 0, victimIds: ["2-0", "2-1"], victimSeats: [2, 2] },
    ]));
    expect(jobs[1]).toEqual({ kind: "hold", tokenIds: ["2-0", "2-1"], until: "walk-end", capturedBy: ["0-0"] });
  });

  it("ignores merge/split/goal/roll/turn/discard/remove/finish/gameEnd for walks", () => {
    const jobs = planMotion(makeState(), makeState(), batch([
      { type: "roll", seat: 0, roll: { shells: [true, false, false, false], up: 1, value: 1, bonus: false, seq: 1 }, wiped: false },
      { type: "merge", seat: 0, tokenIds: ["0-0", "0-1"], unitId: "u1" },
      { type: "split", seat: 0, tokenIds: ["0-0", "0-1"], auto: false },
      { type: "goal", seat: 0, tokenIds: ["0-0"] },
      { type: "discard", seat: 0, values: [3] },
      { type: "turn", seat: 1 },
      { type: "remove", seat: 2 },
      { type: "finish", seat: 0, place: 1 },
      { type: "gameEnd", places: [{ seat: 0, place: 1 }] },
    ]));
    expect(jobs).toEqual([]);
  });

  it("ignores a path shorter than 2 squares", () => {
    const jobs = planMotion(makeState(), makeState(), batch([
      { type: "move", seat: 0, tokenIds: ["0-0"], from: { zone: "outer", pos: 1 }, to: { zone: "outer", index: 1, coord: [4, 3] }, path: [[4, 3]] },
    ]));
    expect(jobs).toEqual([]);
  });
});
