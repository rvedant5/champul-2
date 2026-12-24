import type { PublicState, Viewer } from "../../shared/room/protocol";
import type { Seat } from "../../shared/types";
import type { ConnState, NetEmoji } from "../net/reducer";
import { EmojiBar } from "../ui/EmojiBar";
import { MuteButton } from "../ui/MuteButton";
import { PlayerStrip } from "../ui/PlayerStrip";
import { canStart, startHint } from "./lobby";

interface StageProps {
  state: PublicState;
  you: Viewer;
  emojis: NetEmoji[];
}

interface LobbyProps extends StageProps {
  copied: boolean;
  showLink: boolean;
  onCopy: () => void;
  onStart: () => void;
  onRemove: (seat: Seat) => void;
}

export function Lobby({ state, you, emojis, copied, showLink, onCopy, onStart, onRemove }: LobbyProps) {
  const ready = canStart(state, you);
  const hint = startHint(state, you);
  const spectator = you.role === "spectator";
  const invite = `${window.location.origin}/r/${state.code}`;

  return (
    <div className="panel lobby-card">
      <div className="lobby-head">
        <div className="room-code"><span>Room</span><strong>{state.code}</strong></div>
        <div className="lobby-head-actions">
          <button className="btn" data-testid="copy-invite" onClick={onCopy}>{copied ? "Copied" : "Copy invite link"}</button>
          <MuteButton />
        </div>
      </div>
      {showLink ? <span className="copy-link">{invite}</span> : null}
      <PlayerStrip state={state} you={you} emojis={emojis} onRemove={onRemove} />
      <div className="lobby-actions">
        {spectator ? (
          <p className="muted">You are watching. You can chat with emojis only if you hold a seat.</p>
        ) : you.isHost ? (
          <>
            <button className="btn primary" data-testid="start-match" disabled={!ready} onClick={onStart}>Start match</button>
            <p className="muted">{hint}</p>
          </>
        ) : (
          <p className="muted">{hint}</p>
        )}
      </div>
    </div>
  );
}

export function GamePlaceholder({ state, you, emojis }: StageProps) {
  return (
    <div className="panel lobby-card">
      <h2 className="card-title">Game screen comes in M7/M8</h2>
      <PlayerStrip state={state} you={you} emojis={emojis} />
    </div>
  );
}

interface DockProps {
  conn: ConnState;
  showEmoji: boolean;
  lastSentAt: number | null;
  confirmLeave: boolean;
  onAskLeave: () => void;
  onCancelLeave: () => void;
  onConfirmLeave: () => void;
  onEmoji: (id: number) => void;
}

export function RoomDock({
  conn,
  showEmoji,
  lastSentAt,
  confirmLeave,
  onAskLeave,
  onCancelLeave,
  onConfirmLeave,
  onEmoji,
}: DockProps) {
  return (
    <div className="room-dock">
      <div className="panel dock-card">
        <div className="status-line">
          <span className="badge" data-testid="connection-pill">{conn === "open" ? "connected" : conn}</span>
        </div>
        <button className="btn" data-testid="leave-room" onClick={onAskLeave}>Leave</button>
        {confirmLeave ? (
          <div className="inpage-confirm" role="dialog" aria-label="Leave room?">
            <p>Leave this room?</p>
            <button className="btn danger" onClick={onConfirmLeave}>Leave room</button>
            <button className="btn" onClick={onCancelLeave}>Stay</button>
          </div>
        ) : null}
      </div>
      {showEmoji ? <EmojiBar lastSentAt={lastSentAt} onSend={onEmoji} /> : null}
      <details className="panel how-to">
        <summary>How to play</summary>
        <ol>
          <li>Roll cowries; each mouth-up shell counts, with 0 counting as 8.</li>
          <li>Spend banked rolls in any order to move a token.</li>
          <li>Capture needs a kill to unlock the inner ring.</li>
          <li>Doubles merge on a square and split on a home square.</li>
          <li>Reach the goal with an exact roll.</li>
        </ol>
      </details>
    </div>
  );
}
