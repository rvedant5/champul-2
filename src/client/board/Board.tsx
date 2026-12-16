import type { CSSProperties } from "react";
import type { PublicState } from "../../shared/room/protocol";
import type { Coord, Seat } from "../../shared/types";
import { defaultSkin } from "../skin/skin";
import { useStageSize } from "../ui/useStageSize";
import { clusterLayout } from "./cluster";
import { unrotateCoord, viewTurns } from "./rotate";
import { tileImageFor, tileKind } from "./tiles";
import { boardUnits, placeUnits } from "./units";
import { TokenView } from "./TokenView";

interface Destination {
  cell: Coord;
  path: Coord[];
  kind: string;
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
}: Props) {
  const skin = defaultSkin;
  const stage = useStageSize();
  const turns = viewTurns(viewSeat);
  const boardPx = Math.max(0, stage.size);
  const border = 3;
  const innerPx = Math.max(0, boardPx - border * 2);
  const cellPx = innerPx / 6; // 5 cells + 1 cell total padding (half each side)
  const padPx = cellPx / 2;
  const gridPx = cellPx * 5;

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
          className={classes}
          style={style}
          aria-label={label}
          onClick={() => onCellTap?.(source)}
        />
      ) : (
        <div key={`${row}-${col}`} className={classes} style={style} aria-hidden="true" />
      ));
    }
  }

  const placed = boardPx > 0 ? placeUnits(boardUnits(state), turns) : [];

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
    <div ref={stage.ref} className={["board-stage", className].filter(Boolean).join(" ")}>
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
              const base = clusterLayout(unit.slotCount)[unit.slot] ?? { x: 50, y: 50, scale: 1 };
              const point = unit.inGoal ? { x: 50, y: 50, scale: base.scale } : base;
              const isSelected = selected !== null && idKey(unit.tokenIds) === idKey(selected);
              const isPulsing = pulseUnits !== null && pulseUnits.some((id) => unit.tokenIds.includes(id));
              return (
                <TokenView
                  key={unit.key}
                  unit={unit}
                  point={point}
                  cellPx={cellPx}
                  isOwn={viewSeat !== null && unit.seat === viewSeat}
                  selected={isSelected}
                  pulsing={isPulsing}
                />
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}
