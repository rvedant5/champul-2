import type { Game, Player, Seat } from "../types";
import type { GameEvent } from "./events";
import { hasPendingMerge } from "./landing";
import { discardUnspendable } from "./moves";
import { advanceTurn } from "./turn";

const playerOf = (game: Game, seat: Seat): Player | undefined =>
  game.players.find((candidate) => candidate.seat === seat);

/**
 * End-of-action bookkeeping: with rolls pending the seat keeps acting; an open
 * merge window holds the turn; otherwise unspendable rolls are discarded and an
 * empty bank passes the turn.
 */
export function settle(game: Game, seat: Seat): { game: Game; events: GameEvent[] } {
  const player = playerOf(game, seat);
  if (player === undefined || player.pendingRolls > 0) return { game, events: [] };
  if (hasPendingMerge(game, seat)) return { game, events: [] };

  const events: GameEvent[] = [];
  const discarded = discardUnspendable(game, seat);
  const banked = playerOf(discarded.game, seat);

  if (discarded.discardedValues.length > 0) {
    events.push({ type: "discard", seat, values: discarded.discardedValues });
  }

  if (banked === undefined || banked.rollBank.length > 0) {
    return { game: discarded.game, events };
  }

  const advanced = advanceTurn(discarded.game);
  if (!advanced.ok) throw new Error(advanced.error);
  if (advanced.game.turn === null) throw new Error("Turn advanced without a next seat.");

  events.push({ type: "turn", seat: advanced.game.turn });

  return { game: advanced.game, events };
}
