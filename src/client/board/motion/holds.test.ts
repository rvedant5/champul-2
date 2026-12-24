import { describe, expect, it } from "vitest";
import { MOTION } from "./config";
import {
  HOLD_TIMEOUT_MS,
  dropSceneHolds,
  hasHolds,
  readyToRelease,
  releaseAllHolds,
  releaseSceneHolds,
  withScene,
  withWalkDone,
  type HoldGate,
} from "./holds";
import { clear, enqueue, finish } from "./queue";

const held = (): Record<string, HoldGate> => ({
  "1-v": { until: "0-0", scenes: ["1:0"], walkDone: false },
  "2-v": { until: "2-a", scenes: ["1:1"], walkDone: false },
});

describe("hold gating", () => {
  it("waits for BOTH the capturing walk and the cutscene", () => {
    const landed = withWalkDone(held(), "0-0");
    expect(landed["1-v"]).toEqual({ until: "0-0", scenes: ["1:0"], walkDone: true });
    expect(readyToRelease(landed["1-v"])).toBe(false);
    expect(hasHolds(landed)).toBe(true);

    const closed = releaseSceneHolds(landed, "1:0");
    expect("1-v" in closed).toBe(false);
    expect(closed["2-v"]).toEqual({ until: "2-a", scenes: ["1:1"], walkDone: false });
    expect(hasHolds(closed)).toBe(true);

    expect(hasHolds(releaseAllHolds(closed))).toBe(false);
  });

  it("keeps a hold if its scene ends before the walk lands", () => {
    const closed = releaseSceneHolds(held(), "1:0");
    expect(closed["1-v"]).toEqual({ until: "0-0", scenes: [], walkDone: false });
    expect(readyToRelease(closed["1-v"])).toBe(false);

    const landed = withWalkDone(closed, "0-0");
    expect("1-v" in landed).toBe(false);
  });

  it("releases holds immediately on skip, drop, or timeout", () => {
    expect(dropSceneHolds(held(), "1:0")["1-v"]).toBeUndefined();
    expect(dropSceneHolds(held(), "1:0")["2-v"]).toBeDefined();
    expect(HOLD_TIMEOUT_MS).toBe(6000);
    expect(releaseAllHolds(held())).toEqual({});
  });

  it("attaches a scene id to holds and leaves unrelated holds alone", () => {
    const base = { "1-v": { until: "0-0" }, "2-v": { until: "2-a" } };
    const marked = withScene(base, ["1-v"], "1:0");
    expect(marked["1-v"]).toEqual({ until: "0-0", scenes: ["1:0"], walkDone: false });
    expect(marked["2-v"]).toEqual({ until: "2-a" });
    expect(withScene(marked, ["1-v"], "1:0")).toBe(marked);
    expect(withScene(marked, ["1-v"], null)).toBe(marked);
  });
});

describe("queue hold integration", () => {
  it("gates captured tokens on both the walk and its scene through finish", () => {
    let q = clear();
    q = enqueue(q, { kind: "walk", unitTokenIds: ["0-0"], path: [[0, 0], [0, 1]], startSlotFrom: "prev", seat: 0 });
    q = enqueue(q, { kind: "hold", tokenIds: ["1-v"], until: "walk-end", capturedBy: ["0-0"] },
      () => ({ zone: "outer", pos: 14, unitId: null }), ["1:0"]);
    expect(q.held["1-v"]).toMatchObject({ until: "0-0", scenes: ["1:0"], walkDone: false, prev: { zone: "outer", pos: 14, unitId: null } });

    const res = finish(q, "0-0");
    expect(res.queue.held["1-v"]).toEqual({ until: "0-0", scenes: ["1:0"], walkDone: true, prev: { zone: "outer", pos: 14, unitId: null } });
    expect(releaseSceneHolds(res.queue.held, "1:0")).toEqual({});
  });

  it("releases a collapsed hold immediately regardless of the walk", () => {
    let q = clear();
    q = enqueue(q, { kind: "hold", tokenIds: ["1-v"], until: "walk-end", capturedBy: ["0-0"] },
      undefined, ["9:0"]);
    expect(dropSceneHolds(q.held, "9:0")).toEqual({});
  });

  it("caps scenes behind and includes MOTION constants", () => {
    expect(MOTION.KILL_SCENE_MS).toBe(1600);
    expect(MOTION.KILL_REDUCED_MS).toBe(1000);
  });
});
