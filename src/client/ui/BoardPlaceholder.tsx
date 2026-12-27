import { Slime } from "./Slime";

/** Decorative board stand-in shown while no live board is on stage. */
export function BoardPlaceholder() {
  return (
    <div className="board-placeholder">
      <div>
        <div style={{ fontFamily: "var(--font-display)", fontSize: "2rem", color: "var(--accent)", marginBottom: 8 }}>Champul</div>
        <div className="muted" style={{ marginBottom: 16 }}>A cozy Ludo-like race for friends.</div>
        <div className="slime-row" aria-label="Slimes">
          {(["red", "blue", "yellow", "green"] as const).map((c) => <Slime key={c} color={c} anim="idle" scale={2} label={`${c} slime`} />)}
        </div>
      </div>
    </div>
  );
}
