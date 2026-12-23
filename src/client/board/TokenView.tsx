import type { CSSProperties } from "react";
import { useLayoutEffect, useRef } from "react";
import { defaultSkin } from "../skin/skin";
import { Slime } from "../ui/Slime";
import type { ClusterPoint } from "./cluster";
import type { WalkSpec } from "./motion/useBoardMotion";
import { motionDebug } from "./motion/debug";
import type { PlacedUnit } from "./units";

interface Props {
  unit: PlacedUnit;
  point: ClusterPoint;
  cellPx: number;
  isOwn: boolean;
  selected?: boolean;
  pulsing?: boolean;
  walk?: WalkSpec;
  idleAnimate?: boolean;
}

export function TokenView({ unit, point, cellPx, isOwn, selected = false, pulsing = false, walk, idleAnimate = true }: Props) {
  const skin = defaultSkin;
  const baseScale = Math.max(0.5, cellPx / skin.board.tileSize);
  const scale = (unit.inGoal ? 0.55 : point.scale) * baseScale;
  const seatColor = skin.seats[unit.color].main;
  const label = `${unit.color} slime${unit.isDouble ? " double" : ""}`;
  const boxW = skin.tokens.crop.w * scale;
  const boxH = skin.tokens.crop.h * scale;
  const native = scale; // 1 native sprite px = scale screen px
  const rootRef = useRef<HTMLDivElement | null>(null);
  const walkRef = useRef<WalkSpec | undefined>(undefined);
  walkRef.current = walk;

  useLayoutEffect(() => {
    const w = walkRef.current;
    const el = rootRef.current;
    if (!w || !el) return;
    if (typeof el.animate !== "function") {
      console.error("walk animate unavailable");
      w.onDone(w.runId);
      return;
    }
    let cancelled = false;
    let anim: Animation | null = null;
    try {
      const n = w.translate.length;
      if (n < 2) {
        w.onDone(w.runId);
        return;
      }
      const frames = w.translate.map((t, i) => ({
        transform: `translate(${t.dx}px, ${t.dy}px)`,
        offset: n === 1 ? 1 : i / (n - 1),
      }));
      anim = el.animate(frames, { duration: w.totalMs, delay: w.delayMs, easing: "linear", fill: "both" });
      motionDebug("animation started", { runId: w.runId, jobKey: w.jobKey, totalMs: w.totalMs });
      anim.finished.then(() => {
        if (cancelled) return;
        motionDebug("animation finished", { runId: w.runId, jobKey: w.jobKey });
        walkRef.current?.onDone(w.runId);
      }).catch((err) => {
        if (cancelled) {
          motionDebug("animation cancelled", { runId: w.runId, reason: "cleanup" });
          return;
        }
        console.error("walk animation failed", err);
        walkRef.current?.onDone(w.runId);
      });
      return () => {
        cancelled = true;
        if (anim) {
          try { anim.cancel(); } catch { /* ignore */ }
        }
      };
    } catch (err) {
      console.error("walk setup failed", err);
      if (!cancelled) walkRef.current?.onDone(w.runId);
    }
  }, [walk?.runId]);

  const style: CSSProperties = {
    left: `${(unit.cell[1] + point.x / 100) * 20}%`,
    top: `${(unit.cell[0] + point.y / 100) * 20}%`,
    width: `${boxW}px`,
    height: `${boxH}px`,
    marginLeft: `${-boxW / 2}px`,
    marginTop: `${-boxH / 2}px`,
    zIndex: (walk ? 100 : 10) + unit.cell[0] * 5 + unit.cell[1],
  };

  const hopStyle = (delayMs: number): CSSProperties | undefined => {
    if (!walk || walk.hop.length < 2) return undefined;
    const steps = Math.max(1, walk.hop.length - 1);
    const hopPx = Math.max(...walk.hop);
    return {
      ["--hop-px" as string]: `${hopPx}px`,
      ["--hop-duration" as string]: `${walk.stepMs}ms`,
      ["--hop-delay" as string]: `${walk.delayMs + delayMs}ms`,
      ["--hop-iterations" as string]: String(steps),
      animation: "token-hop var(--hop-duration) ease-in-out var(--hop-delay) var(--hop-iterations)",
    };
  };

  const moveAnim = walk ? "move" : "idle";
  const moveIterations = walk ? Math.max(1, walk.translate.length - 1) : undefined;
  const moveCycleMs = walk?.stepMs;
  const slimeAnimate = walk ? true : idleAnimate;
  const innerStyle: CSSProperties | undefined = selected ? { transform: "scale(1.08)", transformOrigin: "50% 85%" }
    : pulsing ? { transform: "scale(1.04)", transformOrigin: "50% 85%" } : undefined;

  return (
    <div
      ref={rootRef}
      data-testid={`token-${unit.tokenIds[0] ?? unit.key}`}
      data-unit-key={unit.key}
      data-seat={unit.seat}
      data-source-row={unit.coord[0]}
      data-source-col={unit.coord[1]}
      data-walking={walk ? "true" : "false"}
      className={[
        "token-view",
        unit.inGoal ? "goal" : "",
        isOwn ? "own" : "",
        unit.isDouble ? "double" : "",
        selected ? "selected" : "",
        pulsing ? "pulsing" : "",
        walk ? "walking" : "",
      ].filter(Boolean).join(" ")}
      style={style}
      aria-label={label}
    >
      <span className="token-sprite" style={innerStyle}>
        <img
          src={skin.board.tokenShadow}
          alt=""
          className="token-shadow pixel"
          style={{ width: `${24 * native}px`, height: `${10 * native}px`, bottom: `${-1 * native}px` }}
        />
        {unit.isDouble ? (
          <span className="token-stack" style={{ width: boxW, height: boxH }}>
            <span className="token-piece" style={hopStyle(0)}>
              <Slime color={unit.color} anim={moveAnim} scale={scale} label={label} iterations={moveIterations} cycleMs={moveCycleMs} animate={slimeAnimate} />
            </span>
            <span className="token-piece" style={{ transform: `translate(${4 * native}px, ${-3 * native}px)`, ...hopStyle(90) }}>
              <Slime color={unit.color} anim={moveAnim} scale={scale} label={label} iterations={moveIterations} cycleMs={moveCycleMs} animate={slimeAnimate} />
            </span>
          </span>
        ) : (
          <span className="token-piece" style={hopStyle(0)}>
            <Slime color={unit.color} anim={moveAnim} scale={scale} label={label} iterations={moveIterations} cycleMs={moveCycleMs} animate={slimeAnimate} />
          </span>
        )}
        {unit.isDouble ? <span className="token-badge" style={{ background: seatColor }}>x2</span> : null}
        {unit.inGoal && unit.slotCount > 1 ? <span className="token-badge" style={{ background: seatColor }}>{unit.slotCount}</span> : null}
      </span>
    </div>
  );
}
