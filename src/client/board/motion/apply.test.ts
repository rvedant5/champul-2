import { describe, expect, it } from "vitest";
import { makeState } from "../../game/testKit";
import type { Token } from "../../../shared/types";
import { applyHolds, matchUnits } from "./apply";

const tok = (id: string, zone: Token["zone"], pos: number, unitId: string | null = null, seat: 0 | 1 | 2 | 3 = 0): Token => ({ id, seat, zone, pos, unitId });

describe("matchUnits", () => {
  const job = { kind: "walk" as const, unitTokenIds: ["a", "b"], path: [[4, 0], [4, 1]] as [number, number][], startSlotFrom: "prev" as const, seat: 0 as const };

  it("matches exact unit", () => {
    const out = matchUnits([{ tokenIds: ["b", "a"] }, { tokenIds: ["c"] }], job);
    expect(out.map((m) => m.key)).toEqual(["a|b"]);
  });

  it("falls back to units containing mover ids (auto-split)", () => {
    const out = matchUnits([{ tokenIds: ["a"] }, { tokenIds: ["b"] }], job);
    expect(out.map((m) => m.key).sort()).toEqual(["a", "b"]);
  });

  it("returns empty when no match", () => {
    expect(matchUnits([{ tokenIds: ["x"] }], job)).toEqual([]);
  });
});

describe("applyHolds", () => {
  it("restores held victims to previous position", () => {
    const prev = makeState({ tokens: [tok("v", "outer", 5), tok("m", "outer", 4)] });
    const next = makeState({ tokens: [tok("v", "home", 8), tok("m", "outer", 5)] });
    const out = applyHolds(next, prev, { v: { until: "m" } });
    expect(out.tokens.find((t) => t.id === "v")).toMatchObject({ zone: "outer", pos: 5 });
    expect(out.tokens.find((t) => t.id === "m")).toMatchObject({ zone: "outer", pos: 5 });
  });

  it("returns same state when no holds or no prev", () => {
    const next = makeState({ tokens: [tok("v", "home", 8)] });
    expect(applyHolds(next, null, { v: { until: "m" } })).toBe(next);
    expect(applyHolds(next, makeState({ tokens: [tok("v", "outer", 5)] }), {})).toBe(next);
  });
});
