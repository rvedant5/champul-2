import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { getAppAudio } from "../audio/instance";
import { MOTION } from "../board/motion/config";
import { prefersReducedMotion } from "../board/motion/reducedMotion";
import { killTimeline } from "../game/killTimeline";
import { sceneBanner, type KillScene as Scene } from "../game/killScene";
import { defaultSkin } from "../skin/skin";
import { Slime } from "./Slime";

interface Props {
  scene: Scene;
  onSkip: () => void;
  /** 1 for normal speed, KILL_SLOW_FACTOR for dev Replay slow (x0.25). */
  timeScale?: number;
}

const groundImage = (): string => {
  const key = defaultSkin.killScene.groundTile;
  if (key === "inner") return defaultSkin.board.tiles.inner;
  if (key === "goal") return defaultSkin.board.tiles.goal;
  return defaultSkin.board.tiles.normal;
};

/** Among-Us-style cutscene: zoom, lunge, flash + shake, victim die, fade (transform/opacity only). */
export function KillScene({ scene, onSkip, timeScale = 1 }: Props) {
  const skin = defaultSkin;
  const reduced = prefersReducedMotion(typeof window !== "undefined" ? window : undefined);
  const timeline = killTimeline({ victimCount: scene.victims.length, reduced });
  const victims = scene.victims.slice(0, 2);
  const [entered, setEntered] = useState(reduced);
  const [phase, setPhase] = useState<"idle" | "lunge" | "impact">(reduced ? "impact" : "idle");
  const [skipping, setSkipping] = useState(false);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const killerRef = useRef<HTMLDivElement | null>(null);
  const victimRef = useRef<HTMLDivElement | null>(null);
  const skipRef = useRef(onSkip);
  skipRef.current = onSkip;
  const skippedRef = useRef(false);
  const skipTimerRef = useRef<number | null>(null);
  const banner = sceneBanner(scene);
  const primaryVictim = victims[0];
  const figureScale = Math.max(2.2, skin.killScene.scale * Math.min(1, (typeof window !== "undefined" ? window.innerWidth : 430) / 430));

  const cssVars: CSSProperties & Record<string, string | number> = {
    borderRadius: skin.killScene.windowRadius,
    ["--kill-time-scale"]: String(timeScale),
    ["--kill-impact-ms"]: `${timeline.impactAt}ms`,
    ["--kill-lunge-ms"]: `${timeline.lungeTo - timeline.lungeFrom}ms`,
    ["--kill-flash-ms"]: `${MOTION.KILL_FLASH_MS}ms`,
    ["--kill-shake-ms"]: `${MOTION.KILL_SHAKE_MS}ms`,
    ["--kill-vignette-ms"]: `${MOTION.KILL_VIGNETTE_MS}ms`,
    ["--kill-fade-ms"]: `${MOTION.KILL_FADE_MS}ms`,
    ["--kill-fade-at-ms"]: `${timeline.endAt - MOTION.KILL_FADE_MS}ms`,
  };

  useEffect(() => () => {
    if (skipTimerRef.current !== null) window.clearTimeout(skipTimerRef.current);
  }, []);

  useEffect(() => {
    if (reduced) return;
    const raf = requestAnimationFrame(() => setEntered(true));
    const lungeTimer = window.setTimeout(() => setPhase("lunge"), timeline.lungeFrom * timeScale);
    const impactTimer = window.setTimeout(() => {
      setPhase("impact");
      if (!skippedRef.current) getAppAudio().play("capture");
    }, timeline.impactAt * timeScale);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(lungeTimer);
      window.clearTimeout(impactTimer);
    };
  }, [reduced, timeline.lungeFrom, timeline.impactAt, timeScale]);

  // Killer lunge: transform only (WAAPI), with a small hop toward the victim.
  useEffect(() => {
    if (reduced || phase !== "lunge") return;
    const el = killerRef.current;
    const stage = stageRef.current;
    const victim = victimRef.current;
    if (!el || !stage || !victim || typeof el.animate !== "function") return;
    const s = stage.getBoundingClientRect();
    const k = el.getBoundingClientRect();
    const v = victim.getBoundingClientRect();
    const dx = Math.max(12, v.left + v.width / 2 - (k.left + k.width / 2) - k.width * 0.35);
    const hop = Math.min(26, Math.max(10, s.width * 0.05));
    const anim = el.animate([
      { transform: "translate(0px, 0px)", offset: 0 },
      { transform: `translate(${dx * 0.5}px, ${-hop}px)`, offset: 0.5 },
      { transform: `translate(${dx}px, 0px)`, offset: 1 },
    ], {
      duration: (timeline.lungeTo - timeline.lungeFrom) * timeScale,
      easing: "ease-in-out",
      fill: "forwards",
    });
    return () => anim.cancel();
  }, [phase, reduced, timeScale, timeline.lungeFrom, timeline.lungeTo]);

  const beginSkip = () => {
    if (skippedRef.current) return;
    skippedRef.current = true;
    if (reduced) {
      onSkip();
      return;
    }
    setSkipping(true);
    skipTimerRef.current = window.setTimeout(() => skipRef.current(), MOTION.KILL_FADE_MS * timeScale);
  };

  return (
    <div
      className="kill-overlay"
      data-testid="kill-scene"
      role="dialog"
      aria-live="assertive"
      aria-label={banner}
      style={cssVars}
      onClick={beginSkip}
    >
      <div
        className={`kill-window${entered && !reduced ? " kill-entered" : ""}${reduced ? " kill-reduced" : ""}${skipping ? " kill-skipping" : ""}`}
      >
        <div className="kill-window-inner">
          <div className="kill-banner-row" data-testid="kill-banner">
            <span className="kill-chip" style={{ background: skin.seats[scene.killerColor].main }} aria-hidden="true" />
            <span className="kill-banner">{banner}</span>
            {primaryVictim ? <span className="kill-chip" style={{ background: skin.seats[primaryVictim.color].main }} aria-hidden="true" /> : null}
          </div>
          <div className="kill-stage" ref={stageRef} style={{ backgroundImage: `url(${groundImage()})` }}>
            <div className="kill-lunge" ref={killerRef} data-testid="kill-killer">
              <div className="kill-figure kill-figure-killer">
                {reduced || phase === "idle" ? (
                  <Slime color={scene.killerColor} anim="idle" scale={figureScale} label={`${scene.killerColor} killer slime`} />
                ) : (
                  <Slime
                    color={scene.killerColor}
                    anim="move"
                    scale={figureScale}
                    label={`${scene.killerColor} killer slime`}
                    iterations={2}
                    cycleMs={(timeline.lungeTo - timeline.lungeFrom) / 2 * timeScale}
                  />
                )}
              </div>
            </div>
            {victims.map((victim, index) => (
              <div key={victim.seat} ref={index === 0 ? victimRef : undefined} className="kill-figure kill-figure-victim" data-testid={index === 0 ? "kill-victim" : undefined}>
                <Slime
                  color={victim.color}
                  anim="die"
                  scale={figureScale}
                  label={`${victim.color} victim slime`}
                  iterations={1}
                  cycleMs={reduced ? undefined : MOTION.KILL_DIE_MS * timeScale}
                  delayMs={reduced ? 0 : (timeline.dieAt + index * timeline.dieStagger) * timeScale}
                />
                {victim.count > 1 ? <span className="kill-count">x{victim.count}</span> : null}
              </div>
            ))}
          </div>
          <div className="kill-hint muted">Tap to skip</div>
        </div>
        <div className="kill-flash" aria-hidden="true" />
        <div className="kill-vignette" aria-hidden="true" />
      </div>
    </div>
  );
}
