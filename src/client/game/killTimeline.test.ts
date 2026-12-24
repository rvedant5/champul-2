import { describe, expect, it } from "vitest";
import { MOTION } from "../board/motion/config";
import { killTimeline } from "./killTimeline";

describe("killTimeline", () => {
  it("is monotonic and fits in KILL_SCENE_MS", () => {
    const t = killTimeline({ victimCount: 1, reduced: false });
    expect(t.lungeFrom).toBe(MOTION.KILL_ZOOM_MS);
    expect(t.lungeTo).toBe(MOTION.KILL_IMPACT_MS);
    expect(t.impactAt).toBe(MOTION.KILL_IMPACT_MS);
    expect(t.dieAt).toBe(t.impactAt);
    expect(t.lungeFrom).toBeLessThanOrEqual(t.lungeTo);
    expect(t.lungeTo).toBeLessThanOrEqual(t.impactAt);
    expect(t.impactAt).toBeLessThanOrEqual(t.dieAt);
    expect(t.dieAt).toBeLessThan(t.endAt);
    expect(t.endAt).toBe(MOTION.KILL_SCENE_MS);
    expect(t.dieStagger).toBe(0);
  });

  it("staggers two victims and both die cycles finish before fade", () => {
    const t = killTimeline({ victimCount: 2, reduced: false });
    expect(t.dieStagger).toBe(MOTION.KILL_DIE_STAGGER_MS);
    expect(t.dieAt + t.dieStagger + MOTION.KILL_DIE_MS).toBeLessThanOrEqual(t.endAt - MOTION.KILL_FADE_MS);
  });

  it("has no lunge, impact or shake under reduced motion", () => {
    const t = killTimeline({ victimCount: 2, reduced: true });
    expect(t).toEqual({
      lungeFrom: 0,
      lungeTo: 0,
      impactAt: 0,
      dieAt: 0,
      dieStagger: 0,
      endAt: MOTION.KILL_REDUCED_MS,
    });
  });
});
