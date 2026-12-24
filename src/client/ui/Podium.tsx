import type { ClientMessage, PublicState, Viewer } from "../../shared/room/protocol";
import { placeLabel, podiumRows } from "../game/podium";
import { Slime } from "./Slime";

interface Props {
  state: PublicState;
  you: Viewer;
  copied: boolean;
  showLink: boolean;
  confirmLeave: boolean;
  onSend: (message: ClientMessage) => void;
  onCopy: () => void;
  onAskLeave: () => void;
  onCancelLeave: () => void;
  onConfirmLeave: () => void;
}

const medal = (place: number | null): string => {
  if (place === 1) return "1st";
  if (place === 2) return "2nd";
  if (place === 3) return "3rd";
  return "";
};

export function Podium({ state, you, copied, showLink, confirmLeave, onSend, onCopy, onAskLeave, onCancelLeave, onConfirmLeave }: Props) {
  const rows = podiumRows(state);
  const invite = `${window.location.origin}/r/${state.code}`;
  return (
    <div className="podium" data-testid="podium" aria-label="Game over">
      <h2 className="card-title">Game over</h2>
      <div className="podium-list">
        {rows.map((row) => (
          <div key={row.seat} className={["podium-row", row.removed ? "removed" : ""].filter(Boolean).join(" ")}>
            <span className="podium-medal">{medal(row.place)}</span>
            <Slime color={row.color} anim="idle" scale={1} label={`${row.name} slime`} />
            <span className="podium-name">{row.name}</span>
            <span className="podium-place">
              {row.removed ? "Removed" : row.place !== null ? placeLabel(row.place) : "-"}
            </span>
          </div>
        ))}
      </div>
      <div className="lobby-actions">
        {you.isHost ? (
          <button className="btn primary" data-testid="rematch-button" onClick={() => onSend({ type: "rematch" })}>Rematch</button>
        ) : (
          <p className="muted">Waiting for the host to start a rematch...</p>
        )}
        <button className="btn" onClick={onCopy}>{copied ? "Copied" : "Copy invite link"}</button>
        <button className="btn" onClick={onAskLeave}>Leave</button>
      </div>
      {showLink ? <span className="copy-link">{invite}</span> : null}
      {confirmLeave ? (
        <div className="inpage-confirm" role="dialog" aria-label="Leave room?">
          <p>Leave this room?</p>
          <button className="btn danger" onClick={onConfirmLeave}>Leave room</button>
          <button className="btn" onClick={onCancelLeave}>Stay</button>
        </div>
      ) : null}
    </div>
  );
}

