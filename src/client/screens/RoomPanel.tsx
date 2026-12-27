import type { ClientMessage, EventBatch, PublicState, Viewer } from "../../shared/room/protocol";
import type { Seat } from "../../shared/types";
import type { PlaySelection } from "../game/usePlaySelection";
import type { ConnState, NetEmoji } from "../net/reducer";
import { Lobby, RoomDock } from "./Lobby";
import { PlayPanel } from "./PlayPanel";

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
  send: (message: ClientMessage) => void;
  onPulsePair: (ids: string[] | null) => void;
  onCopy: () => void;
  onEmoji: (id: number) => void;
  onAskLeave: () => void;
  onCancelLeave: () => void;
  onConfirmLeave: () => void;
}

/** Side panel for a live room: lobby before the start, play panel once the match runs. */
export function RoomPanel(props: Props) {
  const { state, you, events, snap, emojis, conn, lastEmojiAt, confirmLeave, copied, showLink, play, send } = props;
  const onRemove = (seat: Seat) => send({ type: "remove", seat });
  const lobby = state.phase === "lobby";

  return (
    <div className="room-panel">
      {lobby ? (
        <Lobby
          state={state}
          you={you}
          emojis={emojis}
          copied={copied}
          showLink={showLink}
          onCopy={props.onCopy}
          onStart={() => send({ type: "start" })}
          onRemove={onRemove}
        />
      ) : (
        <PlayPanel
          state={state}
          you={you}
          events={events}
          snap={snap}
          emojis={emojis}
          conn={conn}
          lastEmojiAt={lastEmojiAt}
          confirmLeave={confirmLeave}
          copied={copied}
          showLink={showLink}
          play={play}
          onRoll={() => send({ type: "roll" })}
          onSend={send}
          onPulsePair={props.onPulsePair}
          onEmoji={props.onEmoji}
          onCopy={props.onCopy}
          onAskLeave={props.onAskLeave}
          onCancelLeave={props.onCancelLeave}
          onConfirmLeave={props.onConfirmLeave}
          onRemove={onRemove}
        />
      )}
      {lobby ? (
        <RoomDock
          conn={conn}
          showEmoji={you.role === "player"}
          lastSentAt={lastEmojiAt}
          confirmLeave={confirmLeave}
          onAskLeave={props.onAskLeave}
          onCancelLeave={props.onCancelLeave}
          onConfirmLeave={props.onConfirmLeave}
          onEmoji={props.onEmoji}
        />
      ) : null}
    </div>
  );
}
