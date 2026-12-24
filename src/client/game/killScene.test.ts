import { describe, expect, it } from "vitest";
import type { EventBatch, PublicState } from "../../shared/room/protocol";
import type { Seat } from "../../shared/types";
import {
  emptySceneQueue,
  enqueueScene,
  finishCurrent,
  sceneBanner,
  scenesFromBatch,
  shouldSkipAll,
  skipCurrent,
  startNext,
  toastText,
  type KillScene,
} from "./killScene";

const state = (names: Array<string | null> = ["Ann", "Ben", "Cara", "Dan"]): PublicState => ({
  code: "TEST",
  phase: "playing",
  players: names.map((name, seat): PublicState["players"][number] => name === null ? null : {
    seat: seat as Seat,
    name,
    away: false,
    unlockedGate: false,
    rollBank: [],
    pendingRolls: 0,
    place: null,
    removed: false,
  }),
  spectators: [],
  tokens: [],
  landedThisTurn: [],
  turn: 0,
  hostSeat: 0,
  lastRoll: null,
  places: [],
  removePrompt: null,
  legal: null,
});

const move = (seat: Seat, tokenId: string): EventBatch["events"][number] => ({
  type: "move",
  seat,
  tokenIds: [tokenId],
  from: { zone: "outer", pos: 10 },
  to: { zone: "outer", pos: 12, loop: false },
  path: [[4, 2], [4, 3], [4, 4]],
});

const capture = (seat: Seat, victimIds: string[], victimSeats: Seat[]): EventBatch["events"][number] => ({
  type: "capture",
  seat,
  victimIds,
  victimSeats,
});

const scene = (id: string): KillScene => ({
  id,
  seq: 1,
  killerSeat: 0,
  killerName: "Ann",
  killerColor: "red",
  victims: [{ seat: 1, name: "Ben", color: "blue", count: 1 }],
  totalVictims: 1,
});

describe("scenesFromBatch", () => {
  it("returns nothing for null or batches without captures", () => {
    expect(scenesFromBatch(null, state())).toEqual([]);
    expect(scenesFromBatch({ seq: 1, events: [move(0, "0-0")] }, state())).toEqual([]);
  });

  it("builds one scene per capture with names, colours, count and moverKey", () => {
    const scenes = scenesFromBatch({ seq: 7, events: [
      move(0, "0-0"),
      capture(0, ["1-a"], [1]),
    ] }, state());
    expect(scenes).toHaveLength(1);
    expect(scenes[0]).toMatchObject({
      id: "7:0",
      seq: 7,
      killerSeat: 0,
      killerName: "Ann",
      killerColor: "red",
      totalVictims: 1,
      moverKey: "0-0",
      victims: [{ seat: 1, name: "Ben", color: "blue", count: 1 }],
    });
  });

  it("groups a killed double into one victim with count 2", () => {
    const scenes = scenesFromBatch({ seq: 2, events: [
      move(0, "0-0"),
      capture(0, ["3-a", "3-b"], [3, 3]),
    ] }, state());
    expect(scenes[0].victims).toEqual([{ seat: 3, name: "Dan", color: "green", count: 2 }]);
    expect(scenes[0].totalVictims).toBe(2);
    expect(sceneBanner(scenes[0])).toBe("Ann killed Dan x2");
  });

  it("keeps separate victim seats and builds the two-name banner", () => {
    const scenes = scenesFromBatch({ seq: 3, events: [
      move(0, "0-0"),
      capture(0, ["1-a", "2-a"], [1, 2]),
    ] }, state());
    expect(scenes[0].victims).toEqual([
      { seat: 1, name: "Ben", color: "blue", count: 1 },
      { seat: 2, name: "Cara", color: "yellow", count: 1 },
    ]);
    expect(sceneBanner(scenes[0])).toBe("Ann killed Ben and Cara");
  });

  it("falls back to the colour word when a player is missing or unnamed", () => {
    const scenes = scenesFromBatch({ seq: 4, events: [capture(0, ["2-a"], [2])] }, state(["", null, "   ", "Dan"]));
    expect(scenes[0].killerName).toBe("Red");
    expect(scenes[0].victims[0].name).toBe("Yellow");
    expect(toastText(scenes[0])).toBe("Red killed Yellow's Yellow slime");
  });

  it("numbers multiple scenes in one batch", () => {
    const scenes = scenesFromBatch({ seq: 5, events: [
      move(0, "0-0"), capture(0, ["1-a"], [1]),
      move(2, "2-a"), capture(2, ["3-a"], [3]),
    ] }, state());
    expect(scenes.map((s) => s.id)).toEqual(["5:0", "5:1"]);
    expect(scenes.map((s) => s.moverKey)).toEqual(["0-0", "2-a"]);
  });
});

describe("scene queue", () => {
  it("plays current + 1 waiting and collapses further scenes into toasts", () => {
    let q = emptySceneQueue();
    q = enqueueScene(q, scene("1:0"));
    q = enqueueScene(q, scene("1:1"));
    q = enqueueScene(q, scene("1:2"));
    q = enqueueScene(q, scene("1:3"));
    expect(q.current?.id).toBe("1:0");
    expect(q.waiting.map((s) => s.id)).toEqual(["1:1"]);
    expect(q.toasts.map((s) => s.id)).toEqual(["1:2", "1:3"]);
    expect(toastText(q.toasts[0])).toBe("Ann killed Ben's Blue slime");

    q = finishCurrent(q);
    expect(q.current?.id).toBe("1:1");
    expect(q.waiting).toEqual([]);
    q = skipCurrent(q);
    expect(q.current).toBeNull();
    expect(startNext(q)).toBe(q);
    expect(finishCurrent(q)).toBe(q);
  });

  it("keeps at most 2 toasts", () => {
    let q = emptySceneQueue();
    for (let i = 0; i < 6; i += 1) q = enqueueScene(q, scene(`1:${i}`));
    expect(q.toasts.map((s) => s.id)).toEqual(["1:4", "1:5"]);
  });
});

describe("shouldSkipAll and banner", () => {
  it("skips on catch-up, hidden tab, or snap", () => {
    expect(shouldSkipAll(0, false, false)).toBe(false);
    expect(shouldSkipAll(2, false, false)).toBe(false);
    expect(shouldSkipAll(3, false, false)).toBe(true);
    expect(shouldSkipAll(0, true, false)).toBe(true);
    expect(shouldSkipAll(0, false, true)).toBe(true);
  });

  it("formats single, double and two-seat banners", () => {
    expect(sceneBanner(scene("1:0"))).toBe("Ann killed Ben");
    expect(sceneBanner({ ...scene("1:0"), victims: [{ seat: 1, name: "Ben", color: "blue", count: 2 }] })).toBe("Ann killed Ben x2");
    expect(sceneBanner({ ...scene("1:0"), victims: [
      { seat: 1, name: "Ben", color: "blue", count: 1 },
      { seat: 2, name: "Cara", color: "yellow", count: 1 },
    ] })).toBe("Ann killed Ben and Cara");
  });
});
