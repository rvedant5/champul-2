import { describe, expect, it } from "vitest";
import { clear, enqueue, finish, shouldSnap } from "./queue";
import type { MotionJob } from "./plan";

const walk = (ids: string[], pathLen = 3): MotionJob => ({
  kind: "walk",
  unitTokenIds: ids,
  path: Array.from({ length: pathLen }, (_, i) => [4, i] as [number, number]),
  startSlotFrom: "prev",
  seat: 0,
});

const hold = (tokenIds: string[], capturedBy: string[]): MotionJob => ({
  kind: "hold",
  tokenIds,
  until: "walk-end",
  capturedBy,
});

describe("motion queue", () => {
  it("runs different units concurrently and queues same unit in order", () => {
    let q = clear();
    q = enqueue(q, walk(["a"]));
    q = enqueue(q, walk(["b"]));
    q = enqueue(q, walk(["a"], 2));
    expect(q.running["a"]?.unitTokenIds).toEqual(["a"]);
    expect(q.running["b"]?.unitTokenIds).toEqual(["b"]);
    expect(q.waiting["a"]).toHaveLength(1);

    const f = finish(q, "a");
    expect(f.next?.path).toHaveLength(2);
    expect(f.queue.running["a"]?.path).toHaveLength(2);
    expect(f.queue.waiting["a"]).toHaveLength(0);
  });

  it("drops a third queued job and flags snap", () => {
    let q = clear();
    q = enqueue(q, walk(["a"])); // running
    q = enqueue(q, walk(["a"])); // wait 1
    q = enqueue(q, walk(["a"])); // wait 2
    expect(q.dropped).toBe(false);
    q = enqueue(q, walk(["a"])); // dropped
    expect(q.dropped).toBe(true);
    expect(q.waiting["a"]).toHaveLength(2);
  });

  it("releases holds when mover finishes and on clear", () => {
    let q = clear();
    q = enqueue(q, walk(["m"]));
    q = enqueue(q, hold(["v1", "v2"], ["m"]));
    expect(q.held["v1"]).toEqual({ until: "m" });
    const f = finish(q, "m");
    expect(f.queue.held["v1"]).toBeUndefined();
    expect(f.queue.held["v2"]).toBeUndefined();

    let q2 = enqueue(clear(), hold(["v1"], ["m"]));
    expect(q2.held["v1"]).toBeDefined();
    q2 = clear();
    expect(q2.held["v1"]).toBeUndefined();
  });

  it("shouldSnap cases", () => {
    const q = clear();
    expect(shouldSnap(q, 0, false, false)).toBe(false);
    expect(shouldSnap(q, 3, false, false)).toBe(true);
    expect(shouldSnap(q, 0, true, false)).toBe(true);
    expect(shouldSnap(q, 0, false, true)).toBe(true);
    const dropped = enqueue(enqueue(enqueue(enqueue(clear(), walk(["a"])), walk(["a"])), walk(["a"])), walk(["a"]));
    expect(shouldSnap(dropped, 0, false, false)).toBe(true);
  });
});
