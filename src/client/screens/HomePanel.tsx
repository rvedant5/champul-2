import { isValidRoomCode } from "../../shared/room/util";
import { PlaceholderCard } from "../ui/PlaceholderCard";

interface Props {
  name: string;
  joinCode: string;
  joinHint: string | null;
  onName: (name: string) => void;
  onJoinCode: (code: string) => void;
  onCreate: () => void;
  onJoin: () => void;
}

export function HomePanel({ name, joinCode, joinHint, onName, onJoinCode, onCreate, onJoin }: Props) {
  return (
    <PlaceholderCard title="Play Champul" action={
      <>
        <button className="btn primary" data-testid="create-room" onClick={onCreate}>Create room</button>
        <button className="btn" data-testid="join-room" onClick={onJoin} disabled={isValidRoomCode(joinCode) === null}>Join room</button>
      </>
    }>
      <p className="muted">Roll shells, race your tokens, and get everyone home.</p>
      <ul className="feature-list">
        <li>2-4 players with spectator seats</li>
        <li>Server-rolled shells and validated moves</li>
        <li>No accounts, no saves</li>
      </ul>
      <label className="field">Your name
        <input data-testid="name-input" value={name} onChange={(e) => onName(e.target.value)} maxLength={20} placeholder="Guest" />
      </label>
      <label className="field">Room code
        <input data-testid="join-code" value={joinCode} onChange={(e) => onJoinCode(e.target.value)} maxLength={4} placeholder="ABCD" />
      </label>
      {joinHint ? <p className="error">{joinHint}</p> : null}
    </PlaceholderCard>
  );
}
