import { describe, expect, it } from "vitest";
import type { EventBatch } from "../../shared/room/protocol";
import type { GameEvent } from "../../shared/engine/events";
import { MOTION } from "../board/motion/config";
import { hopTimes, soundsForBatch } from "./schedule";

const batch = (events: GameEvent[]): EventBatch => ({ seq: 1, events });
const ctx = (viewerSeat: 0 | 1 | 2 | 3 | null = 0, reducedMotion = false) => ({ viewerSeat, reducedMotion });
const moveEvent = (pathLength: number): GameEvent => ({
  type: "move",
  seat: 0,
  tokenIds: ["0-0"],
  from: { zone: "home", pos: 0 },
  to: { zone: "outer", pos: 3, loop: false },
  path: Array.from({ length: pathLength }, (_, i) => [0, i] as [number, number]),
});

describe("hopTimes", () => {
  it("returns one time per square after the first", () => {
    expect(hopTimes(3, MOTION.STEP_MS)).toEqual([0, 420, 840]);
    expect(hopTimes(0, 420)).toEqual([]);
    expect(hopTimes(-2, 420)).toEqual([]);
  });
});

describe("soundsForBatch", () => {
  const roll: GameEvent = { type: "roll", seat: 0, roll: { shells: [true, false, false, false], up: 1, value: 1, bonus: false, seq: 1 }, wiped: false };

  it("returns nothing for a null or empty batch", () => {
    expect(soundsForBatch(null, ctx())).toEqual([]);
    expect(soundsForBatch(batch([]), ctx())).toEqual([]);
  });

  it("schedules roll and one hop per step", () => {
    expect(soundsForBatch(batch([roll]), ctx())).toEqual([{ sound: "roll", atMs: 0 }]);
    expect(soundsForBatch(batch([moveEvent(4)]), ctx())).toEqual([
      { sound: "hop", atMs: 0, variant: 0 },
      { sound: "hop", atMs: 420, variant: 1 },
      { sound: "hop", atMs: 840, variant: 2 },
    ]);
  });

  it("omits hops under reduced motion", () => {
    expect(soundsForBatch(batch([roll, moveEvent(4)]), ctx(0, true))).toEqual([{ sound: "roll", atMs: 0 }]);
  });

  it("plays turn only for the viewer's seat", () => {
    const mine = batch([{ type: "turn", seat: 0 }]);
    const theirs = batch([{ type: "turn", seat: 1 }]);
    expect(soundsForBatch(mine, ctx(0))).toEqual([{ sound: "turn", atMs: 0 }]);
    expect(soundsForBatch(theirs, ctx(0))).toEqual([]);
    expect(soundsForBatch(theirs, ctx(1))).toEqual([{ sound: "turn", atMs: 0 }]);
  });

  it("leaves capture to the scene, plays goal at the walk end capped by MAX_WALK_MS", () => {
    const cues = soundsForBatch(batch([
      moveEvent(4),
      { type: "capture", seat: 0, victimIds: ["1-0"], victimSeats: [1] },
      { type: "goal", seat: 0, tokenIds: ["0-0"] },
    ]), ctx());
    expect(cues.filter((c) => c.sound === "capture")).toEqual([]);
    expect(cues.filter((c) => c.sound === "goal")).toEqual([{ sound: "goal", atMs: 3 * MOTION.STEP_MS }]);

    const long = soundsForBatch(batch([
      moveEvent(20),
      { type: "capture", seat: 0, victimIds: ["1-0"], victimSeats: [1] },
    ]), ctx());
    expect(long.find((c) => c.sound === "capture")).toBeUndefined();
  });

  it("plays capture from soundsForBatch only for dropped/collapsed scenes", () => {
    const captureBatch = batch([
      moveEvent(4),
      { type: "capture", seat: 0, victimIds: ["1-0"], victimSeats: [1] },
    ]);
    const dropped = new Set(["1:0"]);
    expect(soundsForBatch(captureBatch, ctx(), dropped).filter((c) => c.sound === "capture"))
      .toEqual([{ sound: "capture", atMs: 3 * MOTION.STEP_MS }]);
    expect(soundsForBatch(captureBatch, ctx(), new Set(["1:1"])).filter((c) => c.sound === "capture"))
      .toEqual([]);

    const long = batch([
      moveEvent(20),
      { type: "capture", seat: 0, victimIds: ["1-0"], victimSeats: [1] },
    ]);
    expect(soundsForBatch(long, ctx(), new Set(["1:0"])).find((c) => c.sound === "capture")?.atMs)
      .toBe(MOTION.MAX_WALK_MS);
  });

  it("schedules merge, split and finish at 0", () => {
    const cues = soundsForBatch(batch([
      { type: "merge", seat: 0, tokenIds: ["0-0", "0-1"], unitId: "u" },
      { type: "split", seat: 0, tokenIds: ["0-0", "0-1"], auto: false },
      { type: "finish", seat: 0, place: 1 },
    ]), ctx());
    expect(cues).toEqual([
      { sound: "merge", atMs: 0 },
      { sound: "split", atMs: 0 },
      { sound: "finish", atMs: 0 },
    ]);
  });
});
