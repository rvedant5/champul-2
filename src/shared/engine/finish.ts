import type { Game, Player, Seat } from "../types";
import type { GameEvent } from "./events";
import { TURN_ORDER } from "./seats";

export interface Placement {
  seat: Seat;
  place: number;
}

/** Final placements in finishing order. Removed players never appear. */
export function placesOf(game: Game): Placement[] {
  return game.players
    .filter((player) => player.place !== null && !player.removed)
    .map((player) => ({ seat: player.seat, place: player.place as number }))
    .sort((left, right) => left.place - right.place);
}

/**
 * End the game once only one non-removed player is left unplaced. The remaining
 * players are auto-placed in turn order, the phase becomes `finished` and the
 * turn is cleared. An already finished game is returned unchanged.
 */
export function endIfDecided(game: Game): { game: Game; events: GameEvent[] } {
  if (game.phase !== "playing") return { game, events: [] };

  const active = game.players.filter((player) => !player.removed);
  const decided = active.filter((player) => player.place !== null).length;
  if (decided < active.length - 1) return { game, events: [] };

  const placeBySeat = new Map<Seat, number>();
  let nextPlace = decided + 1;

  for (const seat of TURN_ORDER) {
    const waiting = active.some((player) => player.seat === seat && player.place === null);
    if (!waiting) continue;
    placeBySeat.set(seat, nextPlace);
    nextPlace += 1;
  }

  const players = game.players.map((player) => {
    const place = placeBySeat.get(player.seat);
    if (place === undefined) return player;
    return { ...player, place, rollBank: [], pendingRolls: 0, bonusStreak: 0 };
  });

  const ended: Game = { ...game, phase: "finished", turn: null, players };

  return { game: ended, events: [{ type: "gameEnd", places: placesOf(ended) }] };
}

/**
 * Give `seat` its place when all four tokens are in the goal, then end the game
 * if it is decided. Runs after a goal entry and before `settle`.
 */
export function checkFinish(game: Game, seat: Seat): { game: Game; events: GameEvent[] } {
  if (game.phase !== "playing") return { game, events: [] };

  const player = game.players.find((candidate) => candidate.seat === seat);
  if (player === undefined || player.removed || player.place !== null) {
    return { game, events: [] };
  }
  if (!player.tokens.every((token) => token.zone === "goal")) {
    return { game, events: [] };
  }

  const place =
    game.players.filter((candidate) => !candidate.removed && candidate.place !== null).length + 1;
  const finished: Player = { ...player, place, rollBank: [], pendingRolls: 0, bonusStreak: 0 };
  const placed: Game = {
    ...game,
    players: game.players.map((candidate) => (candidate.seat === seat ? finished : candidate)),
  };

  const decided = endIfDecided(placed);

  return {
    game: decided.game,
    events: [{ type: "finish", seat, place }, ...decided.events],
  };
}
