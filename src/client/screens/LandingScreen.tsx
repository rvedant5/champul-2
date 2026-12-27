import type { KeyboardEvent } from "react";
import { isValidRoomCode } from "../../shared/room/util";
import { AppFooter } from "../ui/AppFooter";
import { Slime } from "../ui/Slime";
import { useLandingFit } from "./useLandingFit";
import "./landing.css";
import "./landingCards.css";
import "./landingMedia.css";

const PIECE_COLORS = ["red", "blue", "yellow", "green"] as const;

interface Props {
  name: string;
  joinCode: string;
  joinHint: string | null;
  onName: (name: string) => void;
  onJoinCode: (code: string) => void;
  onCreate: () => void;
  onJoin: () => void;
}

export function LandingScreen({ name, joinCode, joinHint, onName, onJoinCode, onCreate, onJoin }: Props) {
  const { centerRef, fitRef, viewport } = useLandingFit();
  const canJoin = isValidRoomCode(joinCode) !== null;

  const joinOnEnter = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter" && canJoin) onJoin();
  };

  return (
    <div className="landing-screen" style={{ height: viewport.height }}>
      <div className="landing-center" ref={centerRef}>
        <div className="landing-fit" ref={fitRef}>
          <main className="landing-card">
            <header className="landing-header">
              <label className="landing-player">
                <input
                  className="landing-player-input"
                  data-testid="name-input"
                  value={name}
                  onChange={(event) => onName(event.target.value)}
                  maxLength={20}
                  placeholder="Player name"
                  aria-label="Your name"
                  autoComplete="off"
                  autoCorrect="off"
                  spellCheck={false}
                  enterKeyHint="done"
                />
                <svg
                  className="landing-player-icon"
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
              </label>
              <button type="button" className="landing-settings" aria-label="Settings" title="Settings">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="3" />
                  <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.08a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.08a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.08a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
                </svg>
              </button>
            </header>

            <section className="landing-hero">
              <p className="landing-eyebrow">THE RACE STARTS HERE</p>
              <h1 className="landing-title">CHAMPUL</h1>
              <p className="landing-tagline">
                Challenge your friends.<br />
                Make your move. Claim victory.
              </p>
              <div className="landing-pieces">
                {PIECE_COLORS.map((color) => (
                  <div key={color} className="landing-piece">
                    <Slime color={color} anim="idle" scale={1.6} />
                  </div>
                ))}
              </div>
            </section>

            <section className="landing-options">
              <article className="landing-option landing-option-create">
                <div className="landing-option-heading">
                  <span className="landing-option-icon landing-option-icon-create" aria-hidden="true">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
                      <path d="M12 5v14M5 12h14" />
                    </svg>
                  </span>
                  <h2 className="landing-option-title">Create a new game</h2>
                </div>
                <p className="landing-option-description">
                  Start a new room and invite your friends to join the battle.
                </p>
                <button type="button" className="landing-btn landing-btn-primary" data-testid="create-room" onClick={onCreate}>
                  CREATE ROOM
                </button>
              </article>

              <article className="landing-option landing-option-join">
                <div className="landing-option-heading">
                  <span className="landing-option-icon landing-option-icon-join" aria-hidden="true">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M14 5h4a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-4" />
                      <path d="M4 12h11M11 8l4 4-4 4" />
                    </svg>
                  </span>
                  <h2 className="landing-option-title">Join an existing game</h2>
                </div>
                <p className="landing-option-description">Have a code? Enter it to join your friends.</p>
                <label className="landing-field">
                  <span className="landing-label">Room code</span>
                  <input
                    className={`landing-input landing-code-input${joinHint ? " landing-input-invalid" : ""}`}
                    data-testid="join-code"
                    value={joinCode}
                    onChange={(event) => onJoinCode(event.target.value)}
                    onKeyDown={joinOnEnter}
                    maxLength={4}
                    placeholder="ABCD"
                    autoCapitalize="characters"
                    autoComplete="off"
                    autoCorrect="off"
                    spellCheck={false}
                    enterKeyHint="go"
                    aria-invalid={joinHint ? true : undefined}
                    aria-describedby={joinHint ? "landing-join-hint" : undefined}
                  />
                </label>
                {joinHint ? (
                  <p className="landing-error" id="landing-join-hint" role="alert">
                    {joinHint}
                  </p>
                ) : null}
                <button
                  type="button"
                  className="landing-btn landing-btn-secondary"
                  data-testid="join-room"
                  onClick={onJoin}
                  disabled={!canJoin}
                >
                  JOIN ROOM
                </button>
              </article>
            </section>

            <footer className="landing-footer">
              <AppFooter />
            </footer>
          </main>
        </div>
      </div>
    </div>
  );
}
