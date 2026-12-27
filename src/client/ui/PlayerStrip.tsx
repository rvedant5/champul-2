import type { CSSProperties } from "react";
import type { PublicState, Viewer } from "../../shared/room/protocol";
import type { Seat } from "../../shared/types";
import type { NetEmoji } from "../net/reducer";
import { goalCount } from "../board/units";
import { canRemove, seatCards } from "../screens/lobby";
import { defaultSkin } from "../skin/skin";
import { Slime } from "./Slime";

interface Props {
  state: PublicState;
  you: Viewer;
  emojis?: NetEmoji[];
  onRemove?: (seat: Seat) => void;
  slimeScale?: number;
}

const PLACES = ["1st", "2nd", "3rd", "4th"] as const;

export function PlayerStrip({ state, you, emojis = [], onRemove, slimeScale = 1 }: Props) {
  const cards = seatCards(state, you);

  return (
    <div className="player-strip">
      <div className="seat-cards">
        {cards.map((card) => {
          const bubbles = emojis.filter((emoji) => emoji.seat === card.seat);
          const style = {
            "--card-color": defaultSkin.seats[card.colorKey].main,
          } as CSSProperties & Record<string, string | number>;
          const home = goalCount(state, card.seat);

          return (
            <div
              key={card.seat}
              data-testid={`seat-card-${card.seat}`}
              className={[
                "player-card",
                card.empty ? "empty" : "",
                card.away ? "away" : "",
                card.removed ? "removed" : "",
              ].filter(Boolean).join(" ")}
              style={style}
            >
              {bubbles.length === 0 ? null : (
                <div className="emoji-bubbles" aria-live="polite">
                  {bubbles.map((bubble) => {
                    const glyph = defaultSkin.emojis[bubble.emoji] ?? "?";
                    return <span key={bubble.id} className="emoji-bubble" role="img" aria-label={glyph}>{glyph}</span>;
                  })}
                </div>
              )}
              {card.empty ? (
                <span className="empty-label">Waiting for a player</span>
              ) : (
                <>
                  <Slime color={card.colorKey} anim="idle" scale={slimeScale} label={`${card.name} slime`} />
                  <span className="player-name">{card.name}{card.isYou ? " (you)" : ""}</span>
                  <span className="badges">
                    {card.isHost ? <span className="mini-badge" data-testid="host-badge">HOST</span> : null}
                    {card.away ? <span className="mini-badge away" data-testid="away-badge">AWAY</span> : null}
                    {card.place !== null ? <span className="mini-badge">{PLACES[card.place - 1] ?? card.place}</span> : null}
                    {state.phase !== "lobby" && !card.removed ? <span className="mini-badge">home {home}/4</span> : null}
                    {card.removed ? <span className="mini-badge removed">REMOVED</span> : null}
                  </span>
                  {onRemove && canRemove(state, you, card.seat) ? (
                    <button className="btn remove-btn" onClick={() => onRemove(card.seat)}>Remove</button>
                  ) : null}
                </>
              )}
            </div>
          );
        })}
      </div>
      <div className="spectator-line" data-testid="spectator-list">Watching: {state.spectators.map((spectator) => spectator.name).join(", ") || "nobody"}</div>
    </div>
  );
}
