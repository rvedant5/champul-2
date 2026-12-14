import type { Game, Seat } from "../types";
import { endIfDecided } from "./finish";
import type { GameResult } from "./game";
import { TURN_ORDER } from "./seats";

/** Seats that can still take a turn, in turn order. */
export function playableSeats(game: Game): Seat[] {
  const playable = new Set(
    game.players.filter((player) => player.place === null && !player.removed).map((player) => player.seat),
  );

  return TURN_ORDER.filter((seat) => playable.has(seat));
}

/**
 * Pass the turn to the next playable seat, anti-clockwise, skipping finished and removed seats.
 * The new current player gets a fresh roll only with no pending rolls and an empty bank.
 */
export function advanceTurn(game: Game): GameResult {
  if (game.phase === "finished") return { ok: true, game };
  if (game.phase !== "playing") return { ok: false, error: "The game is not playing." };
  if (game.turn === null) return { ok: false, error: "No current seat." };

  const playable = new Set(playableSeats(game));
  if (playable.size === 0) return { ok: true, game: endIfDecided(game).game };

  const from = TURN_ORDER.indexOf(game.turn);
  let nextSeat: Seat | null = null;
  for (let step = 1; step <= TURN_ORDER.length; step += 1) {
    const candidate = TURN_ORDER[(from + step) % TURN_ORDER.length];
    if (playable.has(candidate)) {
      nextSeat = candidate;
      break;
    }
  }

  if (nextSeat === null) return { ok: true, game: endIfDecided(game).game };
  const next = nextSeat;

  const players = game.players.map((player) =>
    player.seat === next && player.pendingRolls === 0 && player.rollBank.length === 0
      ? { ...player, pendingRolls: 1 }
      : player,
  );

  return { ok: true, game: { ...game, turn: next, landedThisTurn: [], players } };
}
