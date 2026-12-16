import type { PublicState, Viewer } from "../../shared/room/protocol";
import { turnHint } from "../game/hint";
import { defaultSkin } from "../skin/skin";

interface Props {
  state: PublicState;
  you: Viewer;
  hint?: string | null;
}

export function TurnBanner({ state, you, hint: override = null }: Props) {
  const hint = override ?? turnHint(state, you);
  const turn = state.turn;
  const turnPlayer = turn === null ? null : state.players[turn];
  const isYou = you.role === "player" && you.seat !== null && turn === you.seat;
  const color = turn === null ? "#888" : defaultSkin.seats[(["red", "blue", "yellow", "green"] as const)[turn]].main;
  const name = turnPlayer?.name ?? (turn === null ? "" : (["Red", "Blue", "Yellow", "Green"] as const)[turn]);

  return (
    <div className={["turn-banner", isYou ? "yours" : ""].join(" ")} aria-live="polite">
      <span className="turn-dot" style={{ background: color }} aria-hidden="true" />
      <span className="turn-name">{name ? `${name}` : "Game"}</span>
      <span className="turn-hint">{hint}</span>
    </div>
  );
}
