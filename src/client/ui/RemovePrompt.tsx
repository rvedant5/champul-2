import { SEAT_NAMES } from "../../shared/board";
import type { ClientMessage, PublicState, Viewer } from "../../shared/room/protocol";
import type { Seat } from "../../shared/types";
import { defaultSkin } from "../skin/skin";
import { removePromptView } from "../game/podium";

interface Props {
  state: PublicState;
  you: Viewer;
  onSend: (message: ClientMessage) => void;
}

const colorWord = (seat: Seat): string => ["red", "blue", "yellow", "green"][seat] ?? SEAT_NAMES[seat];

export function RemovePrompt({ state, you, onSend }: Props) {
  const prompt = removePromptView(state, you);
  if (prompt === null) return null;
  const seatColor = defaultSkin.seats[prompt.color].main;

  return (
    <div className="remove-prompt" data-testid="remove-prompt" role="status" aria-live="polite">
      <div className="remove-prompt-text">
        <span className="turn-dot" style={{ background: seatColor }} aria-hidden="true" />
        <span><strong>{prompt.name}</strong> ({colorWord(prompt.seat)}) has been away for 2 minutes.</span>
      </div>
      <div className="action-row">
        <button className="btn danger" data-testid="remove-confirm" onClick={() => onSend({ type: "remove", seat: prompt.seat })}>Remove from match</button>
        <button className="btn" data-testid="wait-more" onClick={() => onSend({ type: "waitMore", seat: prompt.seat })}>Keep waiting</button>
      </div>
    </div>
  );
}
