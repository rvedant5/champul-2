import type { ReactNode } from "react";
import { SEAT_COLOR_KEYS } from "../../shared/board";
import type { PublicState, Viewer } from "../../shared/room/protocol";
import type { Seat } from "../../shared/types";
import type { ConnState, NetEmoji } from "../net/reducer";
import { defaultSkin } from "../skin/skin";
import { AppFooter } from "../ui/AppFooter";
import { EmojiBar } from "../ui/EmojiBar";
import { MuteButton } from "../ui/MuteButton";
import { PlayerStrip } from "../ui/PlayerStrip";
import { canStart, startHint } from "./lobby";
import { useLandingFit } from "./useLandingFit";
import "./lobby.css";
import "./lobbyCards.css";
import "./lobbyDock.css";
import "./lobbyMedia.css";

interface Props {
  state: PublicState;
  you: Viewer;
  emojis: NetEmoji[];
  conn: ConnState;
  lastEmojiAt: number | null;
  confirmLeave: boolean;
  copied: boolean;
  showLink: boolean;
  toast: ReactNode;
  board: ReactNode;
  onCopy: () => void;
  onStart: () => void;
  onRemove: (seat: Seat) => void;
  onAskLeave: () => void;
  onCancelLeave: () => void;
  onConfirmLeave: () => void;
  onEmoji: (id: number) => void;
}

const HOW_TO_PLAY = [
  "Roll cowries; each mouth-up shell counts, with 0 counting as 8.",
  "Spend banked rolls in any order to move a token.",
  "Capture needs a kill to unlock the inner ring.",
  "Doubles merge on a square and split on a home square.",
  "Reach the goal with an exact roll.",
];

/** Full-screen waiting room styled to match the landing page. */
export function LobbyScreen({
  state,
  you,
  emojis,
  conn,
  lastEmojiAt,
  confirmLeave,
  copied,
  showLink,
  toast,
  board,
  onCopy,
  onStart,
  onRemove,
  onAskLeave,
  onCancelLeave,
  onConfirmLeave,
  onEmoji,
}: Props) {
  const { centerRef, fitRef, viewport } = useLandingFit();
  const ready = canStart(state, you);
  const hint = startHint(state, you);
  const spectator = you.role === "spectator";
  const filled = state.players.filter((player) => player !== null && !player.removed).length;
  const seatColor = you.seat !== null ? defaultSkin.seats[SEAT_COLOR_KEYS[you.seat]].main : null;
  const invite = `${window.location.origin}/r/${state.code}`;

  return (
    <div className="lobby-screen" style={{ height: viewport.height }}>
      <div className="lobby-center" ref={centerRef}>
        <div className="lobby-fit" ref={fitRef}>
          <main className="lobby-card">
            <header className="lobby-header">
              <div className="lobby-you">
                {seatColor ? <span className="lobby-you-dot" style={{ backgroundColor: seatColor }} aria-hidden="true" /> : null}
                <span className="lobby-you-name">{you.name || "Player"}</span>
                {you.isHost ? <span className="lobby-you-role">Host</span> : null}
                {spectator ? <span className="lobby-you-role">Watching</span> : null}
              </div>
              <MuteButton iconOnly className="lobby-sound" />
            </header>

            <div className="lobby-primary">
              <section className="lobby-hero">
                <p className="lobby-eyebrow">Waiting for players</p>
                <h1 className="lobby-title">{state.code}</h1>
                <p className="lobby-tagline">
                  Share the code. Gather your friends.<br />
                  Start the match when everyone's in.
                </p>
              </section>

              <div className="lobby-board" aria-hidden="true">
                {board}
              </div>

              <article className="lobby-option lobby-invite">
                <div className="lobby-option-heading">
                  <span className="lobby-option-icon lobby-option-icon-invite" aria-hidden="true">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M10 13a5 5 0 0 0 7.1.1l2-2A5 5 0 0 0 12 4l-1.1 1.1" />
                      <path d="M14 11a5 5 0 0 0-7.1-.1l-2 2A5 5 0 0 0 12 20l1.1-1.1" />
                    </svg>
                  </span>
                  <h2 className="lobby-option-title">Invite your friends</h2>
                </div>
                <p className="lobby-option-description">
                  Copy the link or share the room code with your friends.
                </p>
                <button type="button" className="lobby-btn lobby-btn-primary" data-testid="copy-invite" onClick={onCopy}>
                  {copied ? "Copied" : "Copy invite link"}
                </button>
                {showLink ? <span className="copy-link lobby-copy-link">{invite}</span> : null}
              </article>
            </div>

            <section className="lobby-option lobby-players">
              <div className="lobby-players-head">
                <div className="lobby-option-heading">
                  <span className="lobby-option-icon lobby-option-icon-players" aria-hidden="true">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <circle cx="9" cy="8" r="3.2" />
                      <path d="M3.2 19a5.8 5.8 0 0 1 11.6 0" />
                      <path d="M16 5.4a3.2 3.2 0 0 1 0 5.2M17.4 14.2a5.2 5.2 0 0 1 3.4 4.8" />
                    </svg>
                  </span>
                  <h2 className="lobby-option-title">Players</h2>
                </div>
                <span className="lobby-count">{filled} / 4</span>
              </div>
              <PlayerStrip state={state} you={you} emojis={emojis} onRemove={onRemove} slimeScale={1.35} />
            </section>

            <div className="lobby-secondary">
              <article className="lobby-option lobby-action">
                <div className="lobby-option-heading">
                  <span className="lobby-option-icon lobby-option-icon-start" aria-hidden="true">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M5 12h14M13 6l6 6-6 6" />
                    </svg>
                  </span>
                  <h2 className="lobby-option-title">
                    {spectator ? "Watching this room" : you.isHost ? "Ready to race?" : "Waiting for the host"}
                  </h2>
                </div>
                {spectator ? (
                  <p className="lobby-option-description">You can chat with emojis only if you hold a seat.</p>
                ) : you.isHost ? (
                  <>
                    <p className="lobby-option-description">
                      {ready ? "Everyone's here. Start the match when you're ready." : hint || "Need at least 2 players."}
                    </p>
                    <button
                      type="button"
                      className="lobby-btn lobby-btn-primary"
                      data-testid="start-match"
                      disabled={!ready}
                      onClick={onStart}
                    >
                      Start match
                    </button>
                  </>
                ) : (
                  <>
                    <p className="lobby-option-description" role="status">
                      {hint || "Waiting for the host to start the match..."}
                    </p>
                    <div className="lobby-waiting-dots" aria-hidden="true">
                      <span /><span /><span />
                    </div>
                  </>
                )}
              </article>

              <div className="lobby-dock">
                <div className="lobby-dock-row">
                  <span className="lobby-conn" data-testid="connection-pill">{conn === "open" ? "connected" : conn}</span>
                  <button type="button" className="lobby-btn lobby-btn-ghost lobby-leave" data-testid="leave-room" onClick={onAskLeave}>
                    Leave
                  </button>
                </div>
                {confirmLeave ? (
                  <div className="lobby-confirm" role="dialog" aria-label="Leave room?">
                    <p>Leave this room?</p>
                    <div className="lobby-confirm-actions">
                      <button type="button" className="lobby-btn lobby-btn-danger" onClick={onConfirmLeave}>Leave room</button>
                      <button type="button" className="lobby-btn lobby-btn-secondary" onClick={onCancelLeave}>Stay</button>
                    </div>
                  </div>
                ) : null}
                {you.role === "player" ? <EmojiBar lastSentAt={lastEmojiAt} onSend={onEmoji} /> : null}
                <details className="lobby-howto">
                  <summary>How to play</summary>
                  <ol>
                    {HOW_TO_PLAY.map((line) => <li key={line}>{line}</li>)}
                  </ol>
                </details>
              </div>
            </div>

            <footer className="lobby-footer">
              <AppFooter />
            </footer>
          </main>
        </div>
      </div>
      {toast}
    </div>
  );
}
