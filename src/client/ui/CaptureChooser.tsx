import { SEAT_COLOR_KEYS, SEAT_NAMES } from "../../shared/board";
import type { PublicState } from "../../shared/room/protocol";
import type { Seat } from "../../shared/types";
import type { CaptureAsk } from "../game/play";
import { defaultSkin } from "../skin/skin";

interface Props {
  ask: CaptureAsk;
  state: PublicState;
  onChoose: (seat: Seat) => void;
  onCancel: () => void;
}

export function CaptureChooser({ ask, state, onChoose, onCancel }: Props) {
  return (
    <div className="capture-chooser" role="dialog" aria-label="Cut which slime?">
      <span className="capture-title">Cut which slime?</span>
      <div className="capture-row">
        {ask.seats.map((seat) => {
          const color = SEAT_COLOR_KEYS[seat];
          const name = state.players[seat]?.name?.trim() || SEAT_NAMES[seat];
          return (
            <button key={seat} type="button" className="btn capture-choice" onClick={() => onChoose(seat)}>
              <span className="turn-dot" style={{ background: defaultSkin.seats[color].main }} aria-hidden="true" />
              <span>{name} ({color})</span>
            </button>
          );
        })}
        <button type="button" className="btn linkish" onClick={onCancel}>Cancel</button>
      </div>
    </div>
  );
}
