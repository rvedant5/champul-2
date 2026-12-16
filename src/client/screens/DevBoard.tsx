// Temporary developer tool, remove before release (M12).
import { useState } from "react";
import type { Seat } from "../../shared/types";
import { Board } from "../board/Board";
import { buildDevBoardState } from "../board/devSample";
import { previewState } from "../board/lobbyPreview";

const SEATS: Array<{ label: string; value: Seat | null }> = [
  { label: "Red", value: 0 },
  { label: "Blue", value: 1 },
  { label: "Yellow", value: 2 },
  { label: "Green", value: 3 },
  { label: "Spectator", value: null },
];

export function DevBoard() {
  const [viewSeat, setViewSeat] = useState<Seat | null>(0);
  const [lobby, setLobby] = useState(false);
  const base = buildDevBoardState();
  const state = lobby ? previewState({ ...base, phase: "lobby" }) : base;

  return (
    <div className="dev-page">
      <div className="panel dev-controls">
        <div className="card-title">Board dev</div>
        <div className="muted">Temporary developer tool, remove before release (M12).</div>
        <div className="dev-row">
          <span className="muted">View seat:</span>
          {SEATS.map((seat) => (
            <button
              key={seat.label}
              className={`btn ${viewSeat === seat.value ? "primary" : ""}`}
              onClick={() => setViewSeat(seat.value)}
            >
              {seat.label}
            </button>
          ))}
        </div>
        <label className="dev-toggle">
          <input type="checkbox" checked={lobby} onChange={(e) => setLobby(e.target.checked)} />
          Lobby preview
        </label>
      </div>
      <div className="dev-board-wrap">
        <Board state={state} viewSeat={viewSeat} />
      </div>
    </div>
  );
}
