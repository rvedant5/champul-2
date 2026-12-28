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
import { Podium } from "../ui/Podium";
import { RemovePrompt } from "../ui/RemovePrompt";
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
  copied: boolean;
  showLink: boolean;
  play: PlaySelection;
  onRoll: () => void;
  onSend: (message: ClientMessage) => void;
  onPulsePair: (ids: string[] | null) => void;
  onEmoji: (id: number) => void;
  onCopy: () => void;
  onAskLeave: () => void;
  onCancelLeave: () => void;
  onConfirmLeave: () => void;
  onRemove: (seat: Seat) => void;
}

export function PlayPanel(props: Props) {
  const { state, you, events, snap, emojis, conn, lastEmojiAt, confirmLeave, copied, showLink, play } = props;
  const showEmoji = you.role === "player";
  const lines = useGameLog(events, state, snap);
  const finished = state.phase === "finished";
  const filled = state.players.filter((player) => player !== null && !player.removed).length;

  return (
    <div className="room-panel play-panel">
      <div className="play-card">
        {finished ? (
          <Podium
            state={state}
            you={you}
            copied={copied}
            showLink={showLink}
            confirmLeave={confirmLeave}
            onSend={props.onSend}
            onCopy={props.onCopy}
            onAskLeave={props.onAskLeave}
            onCancelLeave={props.onCancelLeave}
            onConfirmLeave={props.onConfirmLeave}
          />
        ) : (
          <>
            <TurnBanner state={state} you={you} hint={play.hint} />
            <RemovePrompt state={state} you={you} onSend={props.onSend} />
            <section className="game-card game-controls" aria-label="Turn controls">
              <DicePanel state={state} you={you} events={events} onRoll={props.onRoll} />
              <RollBank state={state} you={you} bankIndex={play.bankIndex} onPick={play.pick} />
              {play.ask !== null ? (
                <CaptureChooser ask={play.ask} state={state} onChoose={play.chooseCapture} onCancel={play.cancelAsk} />
              ) : null}
              <ActionButtons state={state} you={you} onSend={props.onSend} onPulsePair={props.onPulsePair} />
            </section>
            <GameLog lines={lines} />
          </>
        )}

        <section className="game-card game-players" aria-labelledby="game-players-title">
          <div className="game-card-head">
            <span className="game-card-icon game-card-icon-players" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="9" cy="8" r="3.2" />
                <path d="M3.2 19a5.8 5.8 0 0 1 11.6 0" />
                <path d="M16 5.4a3.2 3.2 0 0 1 0 5.2M17.4 14.2a5.2 5.2 0 0 1 3.4 4.8" />
              </svg>
            </span>
            <h2 className="game-card-title" id="game-players-title">Players</h2>
            <span className="game-card-count">{filled} / 4</span>
          </div>
          <PlayerStrip state={state} you={you} emojis={emojis} onRemove={props.onRemove} slimeScale={1.35} />
        </section>
      </div>

      <div className="game-dock">
        <div className="game-dock-row">
          <span className="game-conn" data-testid="connection-pill">{conn === "open" ? "connected" : conn}</span>
          {!finished ? (
            <button type="button" className="btn game-leave" data-testid="leave-room" onClick={props.onAskLeave}>
              Leave
            </button>
          ) : null}
        </div>
        {!finished && confirmLeave ? (
          <div className="game-confirm" role="dialog" aria-label="Leave room?">
            <p>Leave this room?</p>
            <div className="game-confirm-actions">
              <button type="button" className="btn danger" onClick={props.onConfirmLeave}>Leave room</button>
              <button type="button" className="btn" onClick={props.onCancelLeave}>Stay</button>
            </div>
          </div>
        ) : null}
        {showEmoji ? <EmojiBar lastSentAt={lastEmojiAt} onSend={props.onEmoji} /> : null}
        <details className="game-howto">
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
