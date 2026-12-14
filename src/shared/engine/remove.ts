import type { Game, Player, Seat, Token } from "../types";
import type { GameEvent } from "./events";
import { endIfDecided, placesOf } from "./finish";
import { advanceTurn } from "./turn";

const playerOf = (game: Game, seat: Seat): Player | undefined =>
  game.players.find((candidate) => candidate.seat === seat);

const removedToken = (token: Token): Token => ({ ...token, zone: "removed", unitId: null });

/**
 * Take a seat out of a running game: its tokens leave the board, it keeps no
 * rank and its rolls and merge window are dropped. When it was that seat's turn
 * the turn passes to the next playable seat. A lone survivor ends the game.
 * Other phases return the game unchanged; the function never throws.
 */
export function removeFromGame(game: Game, seat: Seat): { game: Game; events: GameEvent[] } {
  if (game.phase !== "playing") return { game, events: [] };

  const player = playerOf(game, seat);
  if (player === undefined || player.removed || player.place !== null) {
    return { game, events: [] };
  }

  const tokenIds = new Set(player.tokens.map((token) => token.id));
  const players = game.players.map((candidate) => {
    if (candidate.seat !== seat) return candidate;

    return {
      ...candidate,
      tokens: candidate.tokens.map(removedToken),
      removed: true,
      rollBank: [],
      pendingRolls: 0,
      bonusStreak: 0,
    };
  });

  let next: Game = {
    ...game,
    players,
    landedThisTurn: game.landedThisTurn.filter((id) => !tokenIds.has(id)),
  };
  const events: GameEvent[] = [{ type: "remove", seat }];

  let advanced = false;
  if (game.turn === seat) {
    const turned = advanceTurn(next);
    if (turned.ok) {
      next = turned.game;
      advanced = true;
    }
  }

  const decided = endIfDecided(next);
  next = decided.game;

  if (advanced && next.phase === "playing" && next.turn !== null) {
    events.push({ type: "turn", seat: next.turn });
  }
  events.push(...decided.events);

  if (next.phase === "finished" && decided.events.length === 0) {
    events.push({ type: "gameEnd", places: placesOf(next) });
  }

  return { game: next, events };
}
