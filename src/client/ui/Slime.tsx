import { useEffect, useMemo, useState } from "react";`nimport type { CSSProperties } from "react";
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
  useEffect(() => { setBroken(false); }, [a.file]);
  const spec = defaultSkin.tokens;
  const row = spec.rowByColor[color];
  const a = spec.anims[anim];
  const sizeW = spec.crop.w * scale;
  const sizeH = spec.crop.h * scale;
  const delay = useMemo(() => -Math.random() * (a.frames / a.fps), [a.frames, a.fps]);

  if (broken) {
    return <span className="slime-fallback" style={{ width: sizeW, height: sizeH, background: defaultSkin.seats[color].main }} aria-label={label ?? color} />;
  }

  const style = {
    width: sizeW,
    height: sizeH,
    backgroundImage: `url(${a.file})`,
    backgroundRepeat: "no-repeat",
    backgroundPosition: `${-(spec.crop.x * scale)}px ${-((row * spec.frame.h + spec.crop.y) * scale)}px`,
    ["--slime-start-x" as string]: `${-(spec.crop.x * scale)}px`,
    backgroundSize: `${spec.frame.w * a.frames * scale}px ${spec.frame.h * 5 * scale}px`,
    ["--slime-shift" as string]: `-${spec.frame.w * a.frames * scale}px`,
    ["--slime-duration" as string]: `${a.frames / a.fps}s`,
    ["--slime-steps" as string]: String(a.frames),
    ["--slime-delay" as string]: `${delay}s`,
  } as CSSProperties;

  return (
    <span
      className={`slime pixel slime-${anim}`}
      style={style}
      role="img"
      aria-label={label ?? `${color} slime`}
      onError={() => setBroken(true)}
    >
      <img
        src={a.file}
        alt=""
        className="slime-probe"
        onError={() => setBroken(true)}
      />
    </span>
  );
}



