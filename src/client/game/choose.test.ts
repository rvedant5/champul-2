import { describe, expect, it } from "vitest";
import { makeLegal, makeMove } from "./testKit";
import { autoBankIndex, captureAsk, mergeMessage, moveMessage, splitMessage } from "./choose";

describe("autoBankIndex", () => {
  it("picks lowest index of the single distinct usable value", () => {
    const legal = makeLegal({
      moves: [
        makeMove({ bankIndex: 2, value: 3, tokenIds: ["0-0"], to: { zone: "outer", pos: 1, loop: false }, path: [[0, 0]] }),
        makeMove({ bankIndex: 0, value: 3, tokenIds: ["0-1"], to: { zone: "outer", pos: 1, loop: false }, path: [[0, 0]] }),
      ],
    });
    expect(autoBankIndex(legal, [3, 1, 3])).toBe(0);
  });

  it("returns null for two distinct usable values or no legal moves", () => {
    const legal = makeLegal({
      moves: [
        makeMove({ bankIndex: 0, value: 2, tokenIds: ["0-0"], to: { zone: "outer", pos: 1, loop: false }, path: [[0, 0]] }),
        makeMove({ bankIndex: 1, value: 3, tokenIds: ["0-0"], to: { zone: "outer", pos: 2, loop: false }, path: [[0, 0]] }),
      ],
    });
    expect(autoBankIndex(legal, [2, 3])).toBeNull();
    expect(autoBankIndex(makeLegal({ moves: [] }), [2, 2])).toBeNull();
    expect(autoBankIndex(null, [2])).toBeNull();
  });
});

describe("captureAsk", () => {
  it("returns seats only for needs_choice", () => {
    const base = { bankIndex: 0, tokenIds: ["0-0"], to: { zone: "outer" as const, pos: 1, loop: false }, path: [[0, 0] as [number, number]] };
    expect(captureAsk(makeMove({ ...base, capture: { kind: "none" } }))).toBeNull();
    expect(captureAsk(makeMove({ ...base, capture: { kind: "captured", victimIds: ["1-0"] } }))).toBeNull();
    expect(captureAsk(makeMove({ ...base, capture: { kind: "needs_choice", seats: [1, 2] } }))).toEqual([1, 2]);
  });
});

describe("message builders", () => {
  it("builds move/merge/split messages", () => {
    const move = makeMove({ bankIndex: 1, tokenIds: ["0-0", "0-1"], to: { zone: "outer", pos: 2, loop: false }, path: [[0, 0]] });
    expect(moveMessage(move)).toEqual({ type: "move", bankIndex: 1, tokenIds: ["0-0", "0-1"] });
    expect(moveMessage(move, 2)).toEqual({ type: "move", bankIndex: 1, tokenIds: ["0-0", "0-1"], captureSeat: 2 });
    expect(mergeMessage(["0-0", "0-1"])).toEqual({ type: "merge", tokenIds: ["0-0", "0-1"] });
    expect(splitMessage(["0-0", "0-1"])).toEqual({ type: "split", tokenIds: ["0-0", "0-1"] });
  });
});
