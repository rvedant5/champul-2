import { SEAT_COLOR_KEYS } from "../../shared/board";
import type { ClientMessage, PublicState, Viewer } from "../../shared/room/protocol";
import { mergeMessage, splitMessage } from "../game/choose";
import { mergePairs, splitPairs } from "../game/select";

interface Props {
  state: PublicState;
  you: Viewer;
  onSend: (message: ClientMessage) => void;
  onPulsePair: (ids: string[] | null) => void;
}

const wordOf = (state: PublicState, tokenId: string): string => {
  const token = state.tokens.find((candidate) => candidate.id === tokenId);
  return token === undefined ? "slime" : SEAT_COLOR_KEYS[token.seat];
};

/** Only the acting player sees these; all options come from `state.legal`. */
export function ActionButtons({ state, you, onSend, onPulsePair }: Props) {
  const canAct =
    state.phase === "playing" && you.role === "player" && you.seat !== null && state.turn === you.seat && state.legal !== null;
  if (!canAct) return null;

  const pairs = mergePairs(state);
  const splits = splitPairs(state);
  const required = state.legal?.mustMergeOrDecline === true;
  if (!required && pairs.length === 0 && splits.length === 0) return null;

  const pulse = (ids: string[] | null) => () => onPulsePair(ids);
  const mergeButtons = pairs.map((pair, index) => (
    <button
      key={`merge-${pair.join("-")}`}
      type="button"
      className={required ? "btn primary" : "btn quiet-btn"}
      onClick={() => onSend(mergeMessage(pair))}
      onMouseEnter={pulse(pair)}
      onMouseLeave={pulse(null)}
      onFocus={pulse(pair)}
      onBlur={pulse(null)}
    >
      {required && pairs.length > 1 ? `Merge pair ${index + 1} (${wordOf(state, pair[0])})` : `Merge ${wordOf(state, pair[0])}`}
    </button>
  ));

  return (
    <div className="action-buttons">
      {required ? (
        <div className="action-banner gold">
          <span className="action-title">Merge your slimes?</span>
          <div className="action-row">
            {mergeButtons}
            <button type="button" className="btn" onClick={() => onSend({ type: "declineMerge" })}>Keep apart</button>
          </div>
        </div>
      ) : mergeButtons.length > 0 ? (
        <div className="action-row quiet-row">
          <span className="muted">Optional merge</span>
          {mergeButtons}
        </div>
      ) : null}
      {splits.length > 0 ? (
        <div className="action-row quiet-row">
          <span className="muted">Free split</span>
          {splits.map((pair) => (
            <button
              key={`split-${pair.join("-")}`}
              type="button"
              className="btn quiet-btn"
              onClick={() => onSend(splitMessage(pair))}
              onMouseEnter={pulse(pair)}
              onMouseLeave={pulse(null)}
              onFocus={pulse(pair)}
              onBlur={pulse(null)}
            >
              Split double ({wordOf(state, pair[0])})
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
