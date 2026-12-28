import type { CSSProperties } from "react";
import type { Seat } from "../../shared/types";
import { defaultSkin } from "../skin/skin";
import { AppFooter } from "../ui/AppFooter";
import { MuteButton } from "../ui/MuteButton";
import { Slime } from "../ui/Slime";
import { seatOptions } from "./helpers";
import { useLandingFit } from "./useLandingFit";
import "./choose.css";
import "./chooseCards.css";
import "./chooseMedia.css";

interface Props {
  roomCode: string;
  name: string;
  refused: string | null;
  onName: (name: string) => void;
  onSeat: (pick: Seat | "auto" | "spectator") => void;
  onBack: () => void;
}

const DOT_COLORS = ["red", "blue", "yellow", "green"] as const;

/** Full-screen seat picker styled to match the landing page and waiting room. */
export function ChooseScreen({ roomCode, name, refused, onName, onSeat, onBack }: Props) {
  const { centerRef, fitRef, viewport } = useLandingFit();

  return (
    <div className="choose-screen" style={{ height: viewport.height }}>
      <div className="choose-center" ref={centerRef}>
        <div className="choose-fit" ref={fitRef}>
          <main className="choose-card">
            <header className="choose-header">
              <button type="button" className="choose-back" onClick={onBack}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M19 12H5M11 6l-6 6 6 6" />
                </svg>
                <span>Back</span>
              </button>
              <MuteButton iconOnly className="choose-sound" />
            </header>

            <div className="choose-lead">
              <section className="choose-hero">
                <p className="choose-eyebrow">Room found</p>
                <h1 className="choose-title">{roomCode}</h1>
                <p className="choose-tagline">
                  Choose your seat to join this room.<br />
                  Pick a color, or let us find a free one.
                </p>
              </section>

              <article className="choose-option choose-name-card">
                <label className="choose-name">
                  <span className="choose-name-label">Your name</span>
                  <span className="choose-input-wrap">
                    <input
                      className="choose-input"
                      data-testid="name-input"
                      value={name}
                      onChange={(event) => onName(event.target.value)}
                      maxLength={20}
                      placeholder="Guest"
                      aria-label="Your name"
                      autoComplete="off"
                      autoCorrect="off"
                      spellCheck={false}
                      enterKeyHint="done"
                    />
                    <svg
                      className="choose-input-icon"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.9"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M12 20h9" />
                      <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
                    </svg>
                  </span>
                </label>
              </article>
            </div>

            <section className="choose-option choose-seats" aria-labelledby="choose-seats-title">
              <div className="choose-seats-head">
                <div className="choose-option-heading">
                  <span className="choose-option-icon" aria-hidden="true">
                    {DOT_COLORS.map((color) => (
                      <span key={color} style={{ backgroundColor: defaultSkin.seats[color].main }} />
                    ))}
                  </span>
                  <h2 className="choose-option-title" id="choose-seats-title">Pick a color</h2>
                </div>
              </div>
              {refused ? <p className="choose-error" role="alert">{refused}</p> : null}
              <div className="choose-seat-grid">
                {seatOptions().map((opt) => (
                  <button
                    key={opt.seat}
                    type="button"
                    className="choose-seat"
                    data-testid={`seat-${opt.seat}`}
                    style={{ "--seat-color": defaultSkin.seats[opt.colorKey].main } as CSSProperties & Record<string, string | number>}
                    onClick={() => onSeat(opt.seat)}
                  >
                    <Slime color={opt.colorKey} anim="idle" scale={1.45} label={opt.label} />
                    <span className="choose-seat-name">{opt.label}</span>
                    <span className="choose-seat-sub">Seat {opt.seat}</span>
                  </button>
                ))}
              </div>
            </section>

            <div className="choose-actions">
              <button type="button" className="choose-btn choose-btn-primary" data-testid="seat-any" onClick={() => onSeat("auto")}>
                Any free seat
              </button>
              <button type="button" className="choose-btn choose-btn-secondary" data-testid="spectate" onClick={() => onSeat("spectator")}>
                Spectate
              </button>
            </div>

            <footer className="choose-footer">
              <AppFooter />
            </footer>
          </main>
        </div>
      </div>
    </div>
  );
}
