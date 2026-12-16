import type { CSSProperties } from "react";
import type { PublicState } from "../../shared/room/protocol";
import type { Seat } from "../../shared/types";
import { defaultSkin } from "../skin/skin";
import { useStageSize } from "../ui/useStageSize";
import { clusterLayout } from "./cluster";
import { unrotateCoord, viewTurns } from "./rotate";
import { tileImageFor, tileKind } from "./tiles";
import { boardUnits, placeUnits } from "./units";
import { TokenView } from "./TokenView";

interface Props {
  state: PublicState;
  viewSeat: Seat | null;
  className?: string;
}

export function Board({ state, viewSeat, className }: Props) {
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
      cells.push(
        <div
          key={`${row}-${col}`}
          className="board-tile pixel"
          style={{ backgroundImage: `url(${tileImageFor(skin, kind)})` }}
          aria-hidden="true"
        />,
      );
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
        <div className="board-frame-wrap" style={frameStyle} aria-label="Champul board" role="img">
          <div className="board-grid" style={gridStyle}>{cells}</div>
          <div className="token-layer" style={{ top: `${padPx}px`, left: `${padPx}px`, width: `${gridPx}px`, height: `${gridPx}px` }}>
            {placed.map((unit) => {
              const base = clusterLayout(unit.slotCount)[unit.slot] ?? { x: 50, y: 50, scale: 1 };
              const point = unit.inGoal ? { x: 50, y: 50, scale: base.scale } : base;
              return (
                <TokenView
                  key={unit.key}
                  unit={unit}
                  point={point}
                  cellPx={cellPx}
                  isOwn={viewSeat !== null && unit.seat === viewSeat}
                />
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}
