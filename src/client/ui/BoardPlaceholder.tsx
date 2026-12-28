import { Slime } from "./Slime";

/** Decorative board stand-in shown while no live board is on stage. */
export function BoardPlaceholder() {
  return (
    <div className="board-placeholder">
      <div>
        <div className="board-placeholder-title">Champul</div>
        <div className="muted board-placeholder-tagline">A cozy Ludo-like race for friends.</div>
        <div className="slime-row" aria-label="Slimes">
          {(["red", "blue", "yellow", "green"] as const).map((c) => <Slime key={c} color={c} anim="idle" scale={2} label={`${c} slime`} />)}
        </div>
      </div>
    </div>
  );
}
