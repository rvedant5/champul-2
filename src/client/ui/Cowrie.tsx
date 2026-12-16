import { useEffect, useState } from "react";
import type { Skin } from "../skin/skin";

interface Props {
  up: boolean;
  skin: Skin;
  label?: string;
}

export function Cowrie({ up, skin, label }: Props) {
  const [broken, setBroken] = useState(false);
  const src = skin.cowries ? (up ? skin.cowries.up : skin.cowries.down) : null;

  useEffect(() => { setBroken(false); }, [src]);

  if (!src || broken) {
    return (
      <span className={["cowrie cowrie-fallback", up ? "up" : "down"].join(" ")} aria-label={label ?? (up ? "cowrie up" : "cowrie down")} role="img">
        <span className="cowrie-slit" />
      </span>
    );
  }

  return (
    <img
      className={["cowrie pixel", up ? "up" : "down"].join(" ")}
      src={src}
      alt={label ?? (up ? "cowrie up" : "cowrie down")}
      width={24}
      height={32}
      draggable={false}
      onError={() => setBroken(true)}
    />
  );
}

