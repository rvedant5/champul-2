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
              <div className="landing-brand">
                <span className="landing-brand-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="currentColor">
                    <rect x="3" y="3" width="8" height="8" rx="2" />
                    <rect x="13" y="3" width="8" height="8" rx="2" opacity="0.55" />
                    <rect x="3" y="13" width="8" height="8" rx="2" opacity="0.55" />
                    <rect x="13" y="13" width="8" height="8" rx="2" />
                  </svg>
                </span>
                <span className="landing-brand-name">CHAMPUL</span>
              </div>
            </header>

            <section className="landing-hero">
              <p className="landing-eyebrow">THE RACE STARTS HERE</p>
              <h1 className="landing-title">LET&apos;S <span>PLAY</span></h1>
              <p className="landing-tagline">
                Roll the shells. Race your slimes.<br />
                Get everyone home.
              </p>
              <div className="landing-pieces">
                {PIECE_COLORS.map((color) => (
                  <div key={color} className={`landing-piece landing-piece-${color}`}>
                    <Slime color={color} anim="idle" scale={1.6} />
                  </div>
                ))}
              </div>
            </section>

            <article className="landing-option landing-option-create">
              <div className="landing-option-heading">
                <span className="landing-option-icon landing-option-icon-create" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
                    <path d="M12 5v14M5 12h14" />
                  </svg>
                </span>
                <h2 className="landing-option-title">Create a new game</h2>
              </div>
              <p className="landing-option-description">Start a new room and invite your friends to join.</p>
              <label className="landing-field">
                <span className="landing-label">Your name</span>
                <input
                  className="landing-input"
                  data-testid="name-input"
                  value={name}
                  onChange={(event) => onName(event.target.value)}
                  maxLength={20}
                  placeholder="Guest"
                  autoComplete="off"
                  enterKeyHint="done"
                />
              </label>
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

            <footer className="landing-footer">
              <AppFooter />
            </footer>
          </main>
        </div>
      </div>
    </div>
  );
}
