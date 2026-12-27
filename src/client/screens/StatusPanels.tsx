import type { Seat } from "../../shared/types";
import { defaultSkin } from "../skin/skin";
import { PlaceholderCard } from "../ui/PlaceholderCard";
import { Slime } from "../ui/Slime";
import { seatOptions } from "./helpers";

export function NotFoundPanel({ onHome }: { onHome: () => void }) {
  return (
    <PlaceholderCard title="Page not found" action={<button className="btn primary" onClick={onHome}>Go home</button>}>
      <p className="muted">That page does not exist.</p>
    </PlaceholderCard>
  );
}

interface ChooseProps {
  roomCode: string;
  name: string;
  refused: string | null;
  onName: (name: string) => void;
  onSeat: (pick: Seat | "auto" | "spectator") => void;
  onBack: () => void;
}

export function ChoosePanel({ roomCode, name, refused, onName, onSeat, onBack }: ChooseProps) {
  return (
    <PlaceholderCard title={`Room ${roomCode}`} action={<button className="btn linkish" onClick={onBack}>Back</button>}>
      <p className="muted">Choose your seat to join this room.</p>
      {refused ? <p className="error">{refused}</p> : null}
      <label className="field">Your name
        <input data-testid="name-input" value={name} onChange={(e) => onName(e.target.value)} maxLength={20} placeholder="Guest" />
      </label>
      <div className="seat-grid">
        {seatOptions().map((opt) => (
          <button key={opt.seat} className="seat-btn" data-testid={`seat-${opt.seat}`} style={{ borderColor: defaultSkin.seats[opt.colorKey].main }} onClick={() => onSeat(opt.seat)}>
            <Slime color={opt.colorKey} anim="idle" scale={1} label={opt.label} />
            <span><div className="seat-name">{opt.label}</div><div className="seat-sub">Seat {opt.seat}</div></span>
          </button>
        ))}
      </div>
      <div className="card-action">
        <button className="btn primary" data-testid="seat-any" onClick={() => onSeat("auto")}>Any free seat</button>
        <button className="btn" data-testid="spectate" onClick={() => onSeat("spectator")}>Spectate</button>
      </div>
    </PlaceholderCard>
  );
}

export function ConnectingPanel({ roomCode, slow, onCancel }: { roomCode: string; slow: boolean; onCancel: () => void }) {
  return (
    <PlaceholderCard title="Connecting" action={<button className="btn" onClick={onCancel}>Cancel</button>}>
      <div className="connecting-row"><div className="spinner" aria-hidden="true" /><p>Opening room {roomCode}...</p></div>
      {slow ? <p className="muted">This is taking longer than usual. You can cancel and try again.</p> : <p className="muted">Hang on a moment.</p>}
    </PlaceholderCard>
  );
}

interface EndedProps {
  ended: string | null;
  onNew: () => void;
  onHome: () => void;
}

export function EndedPanel({ ended, onNew, onHome }: EndedProps) {
  return (
    <PlaceholderCard title="Game ended" testId="ended-screen" action={<><button className="btn primary" onClick={onNew}>Create a new room</button><button className="btn" onClick={onHome}>Home</button></>}>
      <p>{ended ?? "This game has ended. Create a new room."}</p>
    </PlaceholderCard>
  );
}

export function ReplacedPanel({ onUse }: { onUse: () => void }) {
  return (
    <PlaceholderCard title="Opened in another tab" action={<button className="btn primary" onClick={onUse}>Use this tab</button>}>
      <p className="muted">This room session was opened somewhere else.</p>
    </PlaceholderCard>
  );
}

export function RemovedPanel({ onHome }: { onHome: () => void }) {
  return (
    <PlaceholderCard title="Removed from match" action={<button className="btn primary" onClick={onHome}>Home</button>}>
      <p className="muted">You were removed from this match.</p>
    </PlaceholderCard>
  );
}

export function LostPanel({ onRetry }: { onRetry: () => void }) {
  return (
    <PlaceholderCard title="Connection lost" action={<button className="btn primary" onClick={onRetry}>Try again</button>}>
      <p className="muted">We couldn't reconnect to the room.</p>
    </PlaceholderCard>
  );
}

export function WaitingPanel({ roomCode }: { roomCode: string }) {
  return (
    <PlaceholderCard title={`Room ${roomCode}`}>
      <p className="muted">Waiting for room state...</p>
    </PlaceholderCard>
  );
}
