import { PlaceholderCard } from "../ui/PlaceholderCard";

export function NotFoundPanel({ onHome }: { onHome: () => void }) {
  return (
    <PlaceholderCard title="Page not found" action={<button className="btn primary" onClick={onHome}>Go home</button>}>
      <p className="muted">That page does not exist.</p>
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
