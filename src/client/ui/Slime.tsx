import { useEffect, useMemo, useState } from "react";
import type { CSSProperties } from "react";
import { defaultSkin, spriteBox } from "../skin/skin";

export type SlimeAnim = "idle" | "move" | "die";

interface Props {
  color: "red" | "blue" | "yellow" | "green";
  anim: SlimeAnim;
  scale?: number;
  label?: string;
  iterations?: number | "infinite";
  cycleMs?: number;
}

export const slimeCycleSeconds = (frames: number, fps: number, cycleMs?: number): number =>
  cycleMs !== undefined && Number.isFinite(cycleMs) && cycleMs > 0 ? cycleMs / 1000 : frames / fps;

export function Slime({ color, anim, scale = 1, label, iterations, cycleMs }: Props) {
  const [broken, setBroken] = useState(false);
  const a = defaultSkin.tokens.anims[anim];
  const box = spriteBox(defaultSkin, color, anim, scale);
  const baseDelay = useMemo(() => -Math.random() * (a.frames / a.fps), [a.frames, a.fps]);
  const duration = slimeCycleSeconds(a.frames, a.fps, cycleMs);
  const count: number | "infinite" = iterations ?? (anim === "idle" ? "infinite" : 1);
  const delay = iterations === undefined ? baseDelay : 0;

  useEffect(() => { setBroken(false); }, [a.file]);

  if (broken) {
    return (
      <span
        className="slime-fallback"
        style={{ width: box.width, height: box.height, background: defaultSkin.seats[color].main }}
        aria-label={label ?? color}
      />
    );
  }

  const style: CSSProperties & Record<string, string | number> = {
    width: box.width,
    height: box.height,
    backgroundImage: `url(${a.file})`,
    backgroundRepeat: "no-repeat",
    backgroundPosition: `${box.backgroundX}px ${box.backgroundY}px`,
    backgroundSize: `${box.backgroundWidth}px ${box.backgroundHeight}px`,
    "--slime-start-x": `${box.backgroundX}px`,
    "--slime-shift": `-${box.backgroundWidth}px`,
    "--slime-duration": `${duration}s`,
    "--slime-steps": String(a.frames),
    "--slime-delay": `${delay}s`,
    "--slime-iterations": count === "infinite" ? "infinite" : String(count),
  };

  return (
    <span className={`slime pixel slime-${anim}`} style={style} role="img" aria-label={label ?? `${color} slime`}>
      <img src={a.file} alt="" className="slime-probe" onError={() => setBroken(true)} />
    </span>
  );
}
