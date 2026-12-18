import { describe, expect, it } from "vitest";
import { makeState } from "../../game/testKit";
import type { Token } from "../../../shared/types";
import { specsForJobs } from "./useBoardMotion";

const tok = (id: string, seat: 0 | 1 | 2 | 3, zone: Token["zone"], pos: number): Token => ({ id, seat, zone, pos, unitId: null });

describe("specsForJobs", () => {
  it("builds a walk spec for a moved unit", () => {
    const prev = makeState({ tokens: [tok("0-0", 0, "outer", 12)] });
    const next = makeState({ tokens: [tok("0-0", 0, "outer", 13)] });
    const specs = specsForJobs([
      { kind: "walk", unitTokenIds: ["0-0"], path: [[4, 2], [4, 3]], startSlotFrom: "prev", seat: 0, runId: "1:0" },
    ], 0, 100, prev, next);
    const spec = specs.get("0-0")?.specBase;
    expect(spec).toBeTruthy();
    expect(spec?.translate[spec.translate.length - 1]).toEqual({ dx: 0, dy: 0 });
    expect(spec?.totalMs).toBe(420);
  });
});
