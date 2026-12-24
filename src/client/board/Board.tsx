import type { CSSProperties } from "react";
import type { EventBatch, PublicState } from "../../shared/room/protocol";
import type { Coord, Seat } from "../../shared/types";
import { defaultSkin } from "../skin/skin";
import { Slime } from "../ui/Slime";
import { useStageSize } from "../ui/useStageSize";
import { clusterLayout } from "./cluster";
import { useBoardMotion, type MotionControls } from "./motion/useBoardMotion";
import { useGoalCelebration } from "../game/useGoalCelebration";
import type { RunningJob } from "./motion/queue";
import { rotateCoord, unrotateCoord, viewTurns } from "./rotate";
import { tileImageFor, tileKind } from "./tiles";
import { boardUnits, goalPiles, placeUnits } from "./units";
import { TokenView } from "./TokenView";

interface Destination {
  cell: Coord;
  path: Coord[];
  kind: string;
  bankIndex?: number;
  rollValue?: number;
  bonus?: boolean;
}

interface Props {
  state: PublicState;
  viewSeat: Seat | null;
  className?: string;
  interactive?: boolean;
  selectable?: Coord[];
  selected?: string[] | null;
  destinations?: Destination[];
  onCellTap?: (cell: Coord) => void;
  pulseUnits?: string[] | null;
  events?: EventBatch | null;
  snap?: boolean;
  sceneIds?: string[];
  onMotionControls?: (controls: MotionControls) => void;
  onJobFinished?: (job: RunningJob) => void;
}

const same = (a: Coord, b: Coord): boolean => a[0] === b[0] && a[1] === b[1];
const idKey = (ids: readonly string[]): string => [...ids].sort().join("|");

export function Board({
  state,
  viewSeat,
  className,
  interactive = false,
  selectable = [],
  selected = null,
  destinations = [],
  onCellTap,
  pulseUnits = null,
  events = null,
  snap = false,
  sceneIds,
  onMotionControls,
  onJobFinished,
}: Props) {
  const skin = defaultSkin;
  const stage = useStageSize();
  const turns = viewTurns(viewSeat);
  const boardPx = Math.max(0, stage.size);
  // Lobby preview: all wobble. Playing: only turn seat wobbles. Finished/no turn: none.
  const animateAllIdle = state.phase === "lobby";
  const activeSeat = state.phase === "playing" ? state.turn : null;
  const border = 3;
  const innerPx = Math.max(0, boardPx - border * 2);
  const cellPx = innerPx / 6; // 5 cells + 1 cell total padding (half each side)
  const padPx = cellPx / 2;
  const gridPx = cellPx * 5;
  const motion = useBoardMotion({ state, events, snap, turns, cellPx, sceneIds, onJobFinished, onControls: onMotionControls });
  const celebration = useGoalCelebration(events, snap);

  const cells = [];
  for (let row = 0; row < 5; row += 1) {
    for (let col = 0; col < 5; col += 1) {
      const source = unrotateCoord([row, col], turns);
      const kind = tileKind(source);
      const isSelectable = interactive && selectable.some((coord) => same(coord, source));
      const dest = interactive ? destinations.find((entry) => same(entry.cell, source)) : undefined;
      const isPath = interactive && destinations.some((entry) => entry.path.some((coord) => same(coord, source)));
      const classes = [
        "board-tile",
        "pixel",
        isSelectable ? "selectable" : "",
        dest !== undefined ? `dest-${dest.kind}` : "",
        isPath ? "path" : "",
      ].filter(Boolean).join(" ");
      const style: CSSProperties = { backgroundImage: `url(${tileImageFor(skin, kind)})` };
      const label = dest !== undefined ? "Tile, move here" : isSelectable ? "Tile, select slime" : "Tile";
      cells.push(interactive ? (
        <button
          key={`${row}-${col}`}
          type="button"
          data-testid={`tile-${source[0]}-${source[1]}`}
          className={classes}
          style={style}
          aria-label={label}
          onClick={() => onCellTap?.(source)}
        >
          {dest?.rollValue ? <span className={["dest-badge", dest.bonus ? "bonus" : ""].filter(Boolean).join(" ")}>{dest.rollValue}</span> : null}
        </button>
      ) : (
        <div key={`${row}-${col}`} data-testid={`tile-${source[0]}-${source[1]}`} className={classes} style={style} aria-hidden="true" />
      ));
    }
  }

  const displayState = motion.displayState;
  const units = boardPx > 0 ? boardUnits(displayState) : [];
  const placed = placeUnits(units, turns);
  const piles = goalPiles(boardUnits(state)); // piles use final state
  const goalCell = rotateCoord([2, 2], turns);

  const frameStyle: CSSProperties & Record<string, string | number> = {
    width: boardPx > 0 ? `${boardPx}px` : "100%",
    height: boardPx > 0 ? `${boardPx}px` : "100%",
    padding: `${padPx}px`,
    "--cell": `${cellPx}px`,
    "--board-px": `${boardPx}px`,
    backgroundImage: `url(${skin.board.background})`,
  };

  const gridStyle: CSSProperties = { width: `${gridPx}px`, height: `${gridPx}px` };

  return (
    <div ref={stage.ref} className={["board-stage", className].filter(Boolean).join(" ")} data-interactive={interactive ? "true" : "false"}>
      {boardPx > 0 ? (
        <div
          className="board-frame-wrap"
          style={frameStyle}
          aria-label="Champul board"
          role={interactive ? undefined : "img"}
        >
          <div className="board-grid" style={gridStyle}>{cells}</div>
          <div className="token-layer" style={{ top: `${padPx}px`, left: `${padPx}px`, width: `${gridPx}px`, height: `${gridPx}px` }}>
            {placed.map((unit) => {
              const point = clusterLayout(unit.slotCount)[unit.slot] ?? { x: 50, y: 50, scale: 1 };
              const isSelected = selected !== null && idKey(unit.tokenIds) === idKey(selected);
              const isPulsing = pulseUnits !== null && pulseUnits.some((id) => unit.tokenIds.includes(id));
              const walk = motion.walks.get(idKey(unit.tokenIds));
              const idleAnimate = animateAllIdle || unit.seat === activeSeat;
              return (
                <TokenView
                  key={unit.key}
                  unit={unit}
                  point={point}
                  cellPx={cellPx}
                  isOwn={viewSeat !== null && unit.seat === viewSeat}
                  selected={isSelected}
                  pulsing={isPulsing}
                  walk={walk}
                  idleAnimate={idleAnimate}
                />
              );
            })}
            {piles.map((pile, index) => {
              const point = clusterLayout(piles.length)[index] ?? { x: 50, y: 50, scale: 1 };
              const baseScale = Math.max(0.5, cellPx / skin.board.tileSize);
              const scale = point.scale * 0.55 * baseScale;
              const boxW = skin.tokens.crop.w * scale;
              const boxH = skin.tokens.crop.h * scale;
              const native = scale;
              const seatColor = skin.seats[pile.color].main;
              return (
                <div
                  key={`goal-${pile.seat}`}
                  className="token-view goal"
                  style={{
                    left: `${(goalCell[1] + point.x / 100) * 20}%`,
                    top: `${(goalCell[0] + point.y / 100) * 20}%`,
                    width: `${boxW}px`,
                    height: `${boxH}px`,
                    marginLeft: `${-boxW / 2}px`,
                    marginTop: `${-boxH / 2}px`,
                    zIndex: 30 + index,
                  }}
                  aria-label={`${pile.color} goal pile ${pile.count}`}
                >
                  <img
                    src={skin.board.tokenShadow}
                    alt=""
                    className="token-shadow pixel"
                    style={{ width: `${24 * native}px`, height: `${10 * native}px`, bottom: `${-1 * native}px` }}
                  />
                  <Slime color={pile.color} anim="idle" scale={scale} label={`${pile.color} slime`} animate={animateAllIdle || pile.seat === activeSeat} />
                  {pile.count > 1 ? <span className={`token-badge${celebration.popBadge ? " goal-pop" : ""}`} style={{ background: seatColor }}>x{pile.count}</span> : null}
                </div>
              );
            })}
          </div>
          {celebration.sparkles ? (
            <div className="goal-sparkles" key={celebration.key} style={{ left: "50%", top: "50%" }} aria-hidden="true">
              {celebration.sparkles.map((s, index) => (
                <span
                  key={index}
                  className="goal-sparkle"
                  data-testid="goal-sparkle"
                  style={{
                    ["--sparkle-dx" as string]: `${s.dx}px`,
                    ["--sparkle-dy" as string]: `${s.dy}px`,
                    ["--sparkle-size" as string]: `${s.size}px`,
                    ["--sparkle-delay" as string]: `${s.delayMs}ms`,
                  }}
                />
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
