import type { PublicState, Viewer } from "../../shared/room/protocol";
import type { Seat } from "../../shared/types";
import type { ConnState, NetEmoji } from "../net/reducer";
import type { EventBatch } from "../../shared/room/protocol";
import { EmojiBar } from "../ui/EmojiBar";
import { PlayerStrip } from "../ui/PlayerStrip";
import { TurnBanner } from "../ui/TurnBanner";
import { DicePanel } from "../ui/DicePanel";
import { RollBank } from "../ui/RollBank";
import { usePlaySelection } from "../game/usePlaySelection";

interface Props {
  state: PublicState;
  you: Viewer;
  events: EventBatch | null;
  emojis: NetEmoji[];
  conn: ConnState;
  lastEmojiAt: number | null;
  confirmLeave: boolean;
  onRoll: () => void;
  onEmoji: (id: number) => void;
  onAskLeave: () => void;
  onCancelLeave: () => void;
  onConfirmLeave: () => void;
  onRemove: (seat: Seat) => void;
}

export function PlayPanel(props: Props) {
  const { state, you, events, emojis, conn, lastEmojiAt, confirmLeave } = props;
  const { bankIndex, pick } = usePlaySelection(state);
  const showEmoji = you.role === "player";

  return (
    <div className="room-panel play-panel">
      <div className="panel lobby-card play-card">
        <TurnBanner state={state} you={you} />
        <DicePanel state={state} you={you} events={events} onRoll={props.onRoll} />
        <RollBank state={state} you={you} bankIndex={bankIndex} onPick={pick} />
        <PlayerStrip state={state} you={you} emojis={emojis} onRemove={props.onRemove} />
      </div>

      <div className="room-dock">
        <div className="panel dock-card">
          <div className="status-line">
            <span className="badge">{conn === "open" ? "connected" : conn}</span>
          </div>
          <button className="btn" onClick={props.onAskLeave}>Leave</button>
          {confirmLeave ? (
            <div className="inpage-confirm" role="dialog" aria-label="Leave room?">
              <p>Leave this room?</p>
              <button className="btn danger" onClick={props.onConfirmLeave}>Leave room</button>
              <button className="btn" onClick={props.onCancelLeave}>Stay</button>
            </div>
          ) : null}
        </div>
        {showEmoji ? <EmojiBar lastSentAt={lastEmojiAt} onSend={props.onEmoji} /> : null}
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
    </div>
  );
}

