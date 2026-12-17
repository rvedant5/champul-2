import type { ClientMessage, EventBatch, PublicState, Viewer } from "../../shared/room/protocol";
import type { Seat } from "../../shared/types";
import type { ConnState, NetEmoji } from "../net/reducer";
import type { PlaySelection } from "../game/usePlaySelection";
import { useGameLog } from "../game/useGameLog";
import { ActionButtons } from "../ui/ActionButtons";
import { CaptureChooser } from "../ui/CaptureChooser";
import { DicePanel } from "../ui/DicePanel";
import { EmojiBar } from "../ui/EmojiBar";
import { GameLog } from "../ui/GameLog";
import { PlayerStrip } from "../ui/PlayerStrip";
import { RollBank } from "../ui/RollBank";
import { TurnBanner } from "../ui/TurnBanner";

interface Props {
  state: PublicState;
  you: Viewer;
  events: EventBatch | null;
  snap: boolean;
  emojis: NetEmoji[];
  conn: ConnState;
  lastEmojiAt: number | null;
  confirmLeave: boolean;
  play: PlaySelection;
  onRoll: () => void;
  onSend: (message: ClientMessage) => void;
  onPulsePair: (ids: string[] | null) => void;
  onEmoji: (id: number) => void;
  onAskLeave: () => void;
  onCancelLeave: () => void;
  onConfirmLeave: () => void;
  onRemove: (seat: Seat) => void;
}

export function PlayPanel(props: Props) {
  const { state, you, events, snap, emojis, conn, lastEmojiAt, confirmLeave, play } = props;
  const showEmoji = you.role === "player";
  const lines = useGameLog(events, state, snap);

  return (
    <div className="room-panel play-panel">
      <div className="panel lobby-card play-card">
        <TurnBanner state={state} you={you} hint={play.hint} />
        <GameLog lines={lines} />
        <DicePanel state={state} you={you} events={events} onRoll={props.onRoll} />
        <RollBank state={state} you={you} bankIndex={play.bankIndex} onPick={play.pick} />
        {play.ask !== null ? (
          <CaptureChooser ask={play.ask} state={state} onChoose={play.chooseCapture} onCancel={play.cancelAsk} />
        ) : null}
        <ActionButtons state={state} you={you} onSend={props.onSend} onPulsePair={props.onPulsePair} />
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
            <li>Choose a banked roll, tap a slime, then tap a highlighted tile to move.</li>
            <li>Capture needs a kill to unlock the inner ring.</li>
            <li>Doubles merge on a square and split on a home square.</li>
            <li>Reach the goal with an exact roll.</li>
          </ol>
        </details>
      </div>
    </div>
  );
}
