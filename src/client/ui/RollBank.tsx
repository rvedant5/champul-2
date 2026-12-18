import type { PublicState, Viewer } from "../../shared/room/protocol";
import { bankChips } from "../game/play";

interface Props {
  state: PublicState;
  you: Viewer;
  bankIndex: number | null;
  onPick: (index: number) => void;
}

export function RollBank({ state, you, bankIndex, onPick }: Props) {
  const chips = bankChips(state, you, bankIndex);
  const turnSeat = state.turn;
  const turnPlayer = turnSeat === null ? null : state.players[turnSeat];
  const canPick = you.role === "player" && you.seat !== null && turnSeat === you.seat;

  return (
    <div className="roll-bank" aria-label="Roll bank">
      <div className="roll-bank-head">
        <span className="roll-bank-title">Roll bank</span>
        {turnPlayer ? <span className="muted">{turnPlayer.rollBank.length} saved</span> : null}
      </div>
      {chips.length === 0 ? (
        <div className="muted roll-bank-empty">No rolls saved</div>
      ) : (
        <div className="roll-chips">
          {chips.map((chip) => (
            <button
              key={chip.index}
              type="button"
              data-testid={`bank-chip-${chip.index}`}
              className={[
                "roll-chip",
                chip.selected ? "selected" : "",
                chip.bonus ? "bonus" : "",
                !chip.selectable && canPick ? "dim" : "",
              ].filter(Boolean).join(" ")}
              disabled={!canPick}
              aria-pressed={chip.selected}
              aria-label={`Roll ${chip.value}${chip.bonus ? " bonus" : ""}`}
              onClick={() => onPick(chip.index)}
            >
              <span className="roll-chip-value">{chip.value}</span>
              {chip.bonus ? <span className="roll-chip-star" aria-hidden="true">*</span> : null}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
