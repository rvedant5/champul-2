import { makeTokens } from "../../shared/engine/game";
import type { PublicState } from "../../shared/room/protocol";

/** Lobby preview tokens are derived from the roster; live game states are untouched. */
export function previewState(state: PublicState): PublicState {
  if (state.phase !== "lobby") return state;
  return {
    ...state,
    tokens: state.players.flatMap((player) =>
      player === null || player.removed ? [] : makeTokens(player.seat),
    ),
  };
}
