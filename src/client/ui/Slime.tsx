import { useEffect, useMemo, useState } from "react";
import type { CSSProperties } from "react";
import { defaultSkin } from "../skin/skin";

export type SlimeAnim = "idle" | "move" | "die";

interface Props {
  color: "red" | "blue" | "yellow" | "green";
  anim: SlimeAnim;
  scale?: number;
  label?: string;
}

export function Slime({ color, anim, scale = 1, label }: Props) {
  const [broken, setBroken] = useState(false);
  const spec = defaultSkin.tokens;
  const row = spec.rowByColor[color];
  const a = spec.anims[anim];
  const sizeW = spec.crop.w * scale;
  const sizeH = spec.crop.h * scale;
  const delay = useMemo(() => -Math.random() * (a.frames / a.fps), [a.frames, a.fps]);

  useEffect(() => { setBroken(false); }, [a.file]);

  if (broken) {
    return <span className="slime-fallback" style={{ width: sizeW, height: sizeH, background: defaultSkin.seats[color].main }} aria-label={label ?? color} />;
  }

  const bgX = -(spec.crop.x * scale);
  const bgY = -((row * spec.frame.h + spec.crop.y) * scale);
  const style: CSSProperties & Record<string, string | number> = {
    width: sizeW,
    height: sizeH,
    backgroundImage: `url(${a.file})`,
    backgroundRepeat: "no-repeat",
    backgroundPosition: `${bgX}px ${bgY}px`,
    backgroundSize: `${spec.frame.w * a.frames * scale}px ${spec.frame.h * 5 * scale}px`,
    "--slime-start-x": `${bgX}px`,
    "--slime-shift": `-${spec.frame.w * a.frames * scale}px`,
    "--slime-duration": `${a.frames / a.fps}s`,
    "--slime-steps": String(a.frames),
    "--slime-delay": `${delay}s`,
  };

  return (
    <span className={`slime pixel slime-${anim}`} style={style} role="img" aria-label={label ?? `${color} slime`}>
      <img src={a.file} alt="" className="slime-probe" onError={() => setBroken(true)} />
    </span>
  );
}
