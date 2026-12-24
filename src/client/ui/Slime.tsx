import { useEffect, useMemo, useState } from "react";
import type { CSSProperties } from "react";
import { defaultSkin, spriteBox } from "../skin/skin";
import { isSpriteLoaded, preloadSprite } from "./spritePreload";

export type SlimeAnim = "idle" | "move" | "die";

interface Props {
  color: "red" | "blue" | "yellow" | "green";
  anim: SlimeAnim;
  scale?: number;
  label?: string;
  iterations?: number | "infinite";
  cycleMs?: number;
  /** Delay before a finite animation starts (kill scene lunge/die stagger). */
  delayMs?: number;
  /** When false, idle slimes stay on frame 0 (no wobble). Move/die still animate. */
  animate?: boolean;
}

// Decode every animation sheet up front so the first walk never paints an unloaded background.
if (typeof Image !== "undefined") {
  for (const a of Object.values(defaultSkin.tokens.anims)) void preloadSprite(a.file);
}

export const slimeCycleSeconds = (frames: number, fps: number, cycleMs?: number): number =>
  cycleMs !== undefined && Number.isFinite(cycleMs) && cycleMs > 0 ? cycleMs / 1000 : frames / fps;

export function Slime({ color, anim, scale = 1, label, iterations, cycleMs, delayMs = 0, animate = true }: Props) {
  const [broken, setBroken] = useState(false);
  const [ready, setReady] = useState(() => isSpriteLoaded(defaultSkin.tokens.anims[anim].file));
  const a = defaultSkin.tokens.anims[anim];
  const box = spriteBox(defaultSkin, color, anim, scale);
  const baseDelay = useMemo(() => -Math.random() * (a.frames / a.fps), [a.frames, a.fps]);
  const duration = slimeCycleSeconds(a.frames, a.fps, cycleMs);
  const count: number | "infinite" = iterations ?? (anim === "idle" ? "infinite" : 1);
  const delay = iterations === undefined ? baseDelay : Math.max(0, delayMs) / 1000;
  const idleStill = anim === "idle" && !animate;

  useEffect(() => {
    setBroken(false);
    let alive = true;
    void preloadSprite(a.file).then((ok) => { if (alive) setReady(ok); });
    return () => { alive = false; };
  }, [a.file]);

  if (broken) {
    return (
      <span
        className="slime-fallback"
        data-sprite-ready="false"
        style={{ width: box.width, height: box.height, background: defaultSkin.seats[color].main }}
        aria-label={label ?? color}
      />
    );
  }

  const style: CSSProperties & Record<string, string | number> = {
    width: box.width,
    height: box.height,
    ["--slime-start-x"]: `${box.backgroundX}px`,
    ["--slime-start-y"]: `${box.backgroundY}px`,
    ["--slime-shift"]: `${box.backgroundShift}px`,
    ["--slime-duration"]: `${duration}s`,
    ["--slime-steps"]: String(a.frames),
    ["--slime-delay"]: `${delay}s`,
    ["--slime-iterations"]: count === "infinite" ? "infinite" : String(count),
    ["--slime-placeholder"]: defaultSkin.seats[color].main,
  };

  return (
    <span
      className={`slime pixel slime-${anim}${idleStill ? " slime-still" : ""}${ready ? "" : " slime-loading"}`}
      data-sprite-ready={ready ? "true" : "false"}
      style={style}
      role="img"
      aria-label={label ?? `${color} slime`}
    >
      <span
        className="slime-strip"
        data-sprite-frame="0"
        style={{
          width: box.backgroundWidth,
          height: box.backgroundHeight,
          backgroundImage: `url(${a.file})`,
          backgroundRepeat: "no-repeat",
          backgroundSize: `${box.backgroundWidth}px ${box.backgroundHeight}px`,
          transform: `translate(${box.backgroundX}px, ${box.backgroundY}px)`,
        }}
      />
      <img src={a.file} alt="" className="slime-probe" onLoad={() => setReady(true)} onError={() => setBroken(true)} />
    </span>
  );
}
