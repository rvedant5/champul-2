import { describe, expect, it } from "vitest";
import { advance } from "./advance";
import { clear } from "./queue";

const tokPrev = (zone: string, pos: number) => (_id: string) => ({ zone, pos, unitId: null });

describe("advance", () => {
  it("queues same-unit walks and starts next on done", () => {
    let q = clear();
    q = advance(q, {
      type: "plan",
      jobs: [
        { kind: "walk", unitTokenIds: ["0-0"], path: [[4,2],[4,1]], startSlotFrom: "prev", seat: 0 },
        { kind: "walk", unitTokenIds: ["0-0"], path: [[4,1],[4,0]], startSlotFrom: "prev", seat: 0 },
      ],
    });
    expect(q.running["0-0"]?.path[0]).toEqual([4,2]);
    expect(q.waiting["0-0"]).toHaveLength(1);
    q = advance(q, { type: "done", key: "0-0" });
    expect(q.running["0-0"]?.path[0]).toEqual([4,1]);
    expect(q.waiting["0-0"]).toHaveLength(0);
  });

  it("holds victim until mover done then releases", () => {
    let q = clear();
    q = advance(q, {
      type: "plan",
      prevToken: tokPrev("outer", 14),
      jobs: [
        { kind: "walk", unitTokenIds: ["0-0"], path: [[4,2],[4,3]], startSlotFrom: "prev", seat: 0 },
        { kind: "hold", tokenIds: ["2-v"], capturedBy: ["0-0"], until: "walk-end" },
      ],
    });
    expect(q.held["2-v"]?.until).toBe("0-0");
    expect(q.held["2-v"]?.prev).toEqual({ zone: "outer", pos: 14, unitId: null });
    q = advance(q, { type: "done", key: "0-0" });
    expect(q.held["2-v"]).toBeUndefined();
  });

  it("reset clears queue", () => {
    let q = clear();
    q = advance(q, { type: "plan", jobs: [{ kind: "walk", unitTokenIds: ["0-0"], path: [[4,2],[4,1]], startSlotFrom: "prev", seat: 0 }] });
    q = advance(q, { type: "reset" });
    expect(q.running["0-0"]).toBeUndefined();
  });
});
