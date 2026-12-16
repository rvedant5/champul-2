import type { CSSProperties } from "react";
import { defaultSkin } from "../skin/skin";
import { Slime } from "../ui/Slime";
import type { ClusterPoint } from "./cluster";
import type { PlacedUnit } from "./units";

interface Props {
  unit: PlacedUnit;
  point: ClusterPoint;
  cellPx: number;
  isOwn: boolean;
  selected?: boolean;
  pulsing?: boolean;
}

export function TokenView({ unit, point, cellPx, isOwn, selected = false, pulsing = false }: Props) {
  const skin = defaultSkin;
  const baseScale = Math.max(0.5, cellPx / skin.board.tileSize);
  const scale = (unit.inGoal ? 0.55 : point.scale) * baseScale;
  const seatColor = skin.seats[unit.color].main;
  const label = `${unit.color} slime${unit.isDouble ? " double" : ""}`;
  const boxW = skin.tokens.crop.w * scale;
  const boxH = skin.tokens.crop.h * scale;
  const native = scale; // 1 native sprite px = scale screen px

  const style: CSSProperties = {
    left: `${(unit.cell[1] + point.x / 100) * 20}%`,
    top: `${(unit.cell[0] + point.y / 100) * 20}%`,
    width: `${boxW}px`,
    height: `${boxH}px`,
    marginLeft: `${-boxW / 2}px`,
    marginTop: `${-boxH / 2}px`,
    zIndex: 10 + unit.cell[0] * 5 + unit.cell[1],
  };

  return (
    <div
      className={[
        "token-view",
        unit.inGoal ? "goal" : "",
        isOwn ? "own" : "",
        unit.isDouble ? "double" : "",
        selected ? "selected" : "",
        pulsing ? "pulsing" : "",
      ].filter(Boolean).join(" ")}
      style={style}
      aria-label={label}
    >
      <img
        src={skin.board.tokenShadow}
        alt=""
        className="token-shadow pixel"
        style={{ width: `${24 * native}px`, height: `${10 * native}px`, bottom: `${-1 * native}px` }}
      />
      {unit.isDouble ? (
        <span className="token-stack" style={{ width: boxW, height: boxH }}>
          <span className="token-piece">
            <Slime color={unit.color} anim="idle" scale={scale} label={label} />
          </span>
          <span className="token-piece" style={{ transform: `translate(${4 * native}px, ${-3 * native}px)` }}>
            <Slime color={unit.color} anim="idle" scale={scale} label={label} />
          </span>
        </span>
      ) : (
        <Slime color={unit.color} anim="idle" scale={scale} label={label} />
      )}
      {isOwn ? <span className="own-ring" style={{ borderColor: seatColor }} /> : null}
      {unit.isDouble ? <span className="token-badge" style={{ background: seatColor }}>x2</span> : null}
      {unit.inGoal && unit.slotCount > 1 ? <span className="token-badge" style={{ background: seatColor }}>{unit.slotCount}</span> : null}
    </div>
  );
}
