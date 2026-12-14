import type { Game, Player, Seat } from "../types";
import { makeTokens, startGame, type RandomInt } from "./game";
import { pickHost } from "./seats";

const resetPlayer = (player: Player): Player => ({
  ...player,
  tokens: makeTokens(player.seat),
  pendingRolls: 0,
  rollBank: [],
  bonusStreak: 0,
  unlockedGate: false,
  place: null,
  removed: false,
});

/** The surviving host keeps the duty; otherwise the earliest connected player takes it. */
const hostOf = (game: Game, players: readonly Player[]): Seat | null => {
  const kept = players.find((player) => player.seat === game.host && player.connected);

  return kept === undefined ? pickHost(players) : kept.seat;
};

/**
 * Start a fresh match with the players still seated: removed players are dropped,
 * everyone else goes back home with cleared state. With fewer than two players
 * left the room falls back to the lobby. Only a finished game may rematch.
 */
export function rematch(game: Game, rng: RandomInt): Game {
  if (game.phase !== "finished") return game;

  const players = game.players.filter((player) => !player.removed).map(resetPlayer);
  const lobby: Game = {
    ...game,
    phase: "lobby",
    players,
    turn: null,
    host: hostOf(game, players),
    rollSeq: 0,
    landedThisTurn: [],
  };

  if (players.length < 2) return lobby;

  const started = startGame(lobby, rng);
  if (!started.ok) return lobby;

  return { ...started.game, host: lobby.host };
}
