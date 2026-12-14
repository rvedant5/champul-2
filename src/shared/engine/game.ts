import { HOME_OUTER_INDEX } from "../board";
import { CONFIG } from "../config";
import type { Game, Player, Seat, Token } from "../types";
import { nextFreeSeat, pickHost } from "./seats";

export type GameResult = { ok: true; game: Game } | { ok: false; error: string };

/** Injected source of a random integer in `[0, n)`. The engine never calls `Math.random`. */
export type RandomInt = (n: number) => number;

/** Fresh tokens of a seat, all unpaired on their home square. */
export const makeTokens = (seat: Seat): Token[] =>
  Array.from({ length: CONFIG.TOKENS_PER_PLAYER }, (_, index) => ({
    id: `${seat}-${index}`,
    seat,
    zone: "home" as const,
    pos: HOME_OUTER_INDEX[seat],
    unitId: null,
  }));

const makePlayer = (seat: Seat, joinIndex: number): Player => ({
  seat,
  joinIndex,
  tokens: [],
  pendingRolls: 0,
  rollBank: [],
  bonusStreak: 0,
  unlockedGate: false,
  place: null,
  connected: true,
  removed: false,
});

/** A fresh, empty room in the lobby. */
export function createGame(code: string): Game {
  return { code, phase: "lobby", players: [], turn: null, host: null, rollSeq: 0, landedThisTurn: [] };
}

/** Seat a player, optionally in a specific seat; otherwise the next free seat of the join order. */
export function addPlayer(game: Game, seat?: Seat): GameResult {
  if (game.phase !== "lobby") return { ok: false, error: "Players can only join in the lobby." };
  if (game.players.length >= CONFIG.MAX_PLAYERS) return { ok: false, error: "The room is full." };

  const taken = game.players.map((player) => player.seat);
  const wanted = seat === undefined ? nextFreeSeat(taken) : seat;
  if (wanted === null) return { ok: false, error: "The room is full." };
  if (taken.includes(wanted)) return { ok: false, error: `Seat ${wanted} is taken.` };

  const joinIndex = game.players.reduce((highest, player) => Math.max(highest, player.joinIndex + 1), 0);
  const player = makePlayer(wanted, joinIndex);

  return { ok: true, game: { ...game, players: [...game.players, player] } };
}

/** Remove a player who is still in the lobby (mid-game removal is a later milestone). */
export function removePlayer(game: Game, seat: Seat): GameResult {
  if (game.phase !== "lobby") {
    return { ok: false, error: "Players can only leave the lobby before the start." };
  }

  const players = game.players.filter((player) => player.seat !== seat);
  if (players.length === game.players.length) return { ok: false, error: `Seat ${seat} is not in the room.` };

  return { ok: true, game: { ...game, players } };
}

/**
 * Start the match: 4 tokens per player on their home square, opening rolls,
 * host duty to the earliest connected player, first turn picked by `rng`.
 */
export function startGame(game: Game, rng: RandomInt): GameResult {
  if (game.phase !== "lobby") return { ok: false, error: "The game has already started." };
  if (game.players.length < 2) return { ok: false, error: "At least 2 players are needed to start." };
  if (game.players.length > CONFIG.MAX_PLAYERS) return { ok: false, error: "Too many players." };

  const players = game.players.map((player) => ({
    ...player,
    tokens: makeTokens(player.seat),
    pendingRolls: CONFIG.OPENING_ROLLS,
    rollBank: [],
    bonusStreak: 0,
    unlockedGate: false,
    place: null,
    removed: false,
  }));

  const count = players.length;
  const picked = ((Math.trunc(rng(count)) % count) + count) % count;
  const firstPlayer = players[picked];
  const host = pickHost(players);

  return {
    ok: true,
    game: {
      ...game,
      phase: "playing",
      players,
      turn: firstPlayer.seat,
      host: host === null ? firstPlayer.seat : host,
    },
  };
}
