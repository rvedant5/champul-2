import { useEffect, useState } from "react";
import type { PublicState, Viewer } from "../../shared/room/protocol";
import type { Seat } from "../../shared/types";
import { rollButtonVisible, rollDisabled } from "../game/select";
import { rollerFromBatch } from "../game/play";
import type { EventBatch } from "../../shared/room/protocol";
import { defaultSkin } from "../skin/skin";
import { Cowrie } from "./Cowrie";

interface Props {
  state: PublicState;
  you: Viewer;
  events: EventBatch | null;
  onRoll: () => void;
}

const SEAT_NAME = ["Red", "Blue", "Yellow", "Green"] as const;
function nameFor(state: PublicState, seat: Seat): string {
  return state.players[seat]?.name?.trim() || SEAT_NAME[seat];
}

export function DicePanel({ state, you, events, onRoll }: Props) {
  const roll = state.lastRoll;
  const shells = roll?.shells ?? [false, false, false, false];
  const [tumbleKey, setTumbleKey] = useState(0);
  const [roller, setRoller] = useState<Seat | null>(null);
  const disabled = rollDisabled(state, you.seat);
  const pending = you.role === "player" && you.seat !== null ? (state.players[you.seat]?.pendingRolls ?? 0) : 0;

  useEffect(() => {
    if (!roll) return;
    setTumbleKey((k) => k + 1);
  }, [roll?.seq]);

  useEffect(() => {
    const seat = rollerFromBatch(events);
    if (seat !== null) setRoller(seat);
  }, [events]);

  const label = roll
    ? roll.value === 4 || roll.value === 8
      ? `${roll.value} - extra roll!`
      : `${roll.value}`
    : "Roll to begin";
  const who = roller !== null ? `${nameFor(state, roller)} rolled` : null;

  return (
    <div className="dice-panel" aria-label="Cowrie dice">
      <div className="cowries" aria-live="polite">
        {shells.map((up, i) => (
          <div key={`${tumbleKey}-${i}`} className="cowrie-slot" style={{ ["--i" as string]: i }}>
            <div className={tumbleKey > 0 ? "cowrie-tumble" : ""}>
              <Cowrie up={up} skin={defaultSkin} />
            </div>
          </div>
        ))}
      </div>
      <div className="dice-meta">
        <div className="dice-result">{label}</div>
        {who ? <div className="muted dice-who">{who}</div> : null}
      </div>
      {rollButtonVisible(you.role) ? (
        <button className="btn primary roll-btn" data-testid="roll-button" disabled={disabled} onClick={onRoll}>
          Roll{pending > 0 ? ` (${pending})` : ""}
        </button>
      ) : null}
    </div>
  );
}


