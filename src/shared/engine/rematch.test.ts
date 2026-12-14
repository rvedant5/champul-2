import { describe, expect, it } from "vitest";

import { HOME_OUTER_INDEX } from "../board";
import { CONFIG } from "../config";
import type { Game, Player, Seat, Token, Zone } from "../types";
import { addPlayer, createGame, startGame } from "./game";
import { rematch } from "./rematch";

const added = (game: Game, seat: Seat): Game => {
  const result = addPlayer(game, seat);
  if (!result.ok) throw new Error(result.error);
  return result.game;
};

const started = (seats: readonly Seat[], first = 0): Game => {
  const lobby = seats.reduce((game, seat) => added(game, seat), createGame("TEST"));
  const result = startGame(lobby, () => first);
  if (!result.ok) throw new Error(result.error);
  return result.game;
};

const makeToken = (
  seat: Seat,
  index: number,
  zone: Zone,
  pos: number,
  unitId: string | null = null,
): Token => ({ id: `${seat}-${index}`, seat, zone, pos, unitId });

const withPlayer = (game: Game, seat: Seat, change: Partial<Player>): Game => ({
  ...game,
  players: game.players.map((player) => (player.seat === seat ? { ...player, ...change } : player)),
});

/** Finished game with dirty per-player state so the reset is visible. */
const finishedGame = (seats: readonly Seat[], host: Seat | null = 0): Game => {
  const game = started(seats);

  return {
    ...game,
    phase: "finished",
    turn: null,
    host,
    rollSeq: 7,
    landedThisTurn: ["0-0", "2-1"],
    players: game.players.map((player) => ({
      ...player,
      place: player.seat === seats[0] ? 1 : null,
      pendingRolls: 1,
      rollBank: [{ value: 8, streakMark: true }],
      bonusStreak: 2,
      unlockedGate: true,
      tokens: [
        makeToken(player.seat, 0, "goal", 0),
        makeToken(player.seat, 1, "outer", 3),
        makeToken(player.seat, 2, "removed", 0),
        makeToken(player.seat, 3, "home", HOME_OUTER_INDEX[player.seat]),
      ],
    })),
  };
};

const playerOf = (game: Game, seat: Seat): Player => {
  const player = game.players.find((candidate) => candidate.seat === seat);
  if (player === undefined) throw new Error(`Seat ${seat} is not playing.`);
  return player;
};

describe("rematch", () => {
  it("resets the game, keeps seats, join order, host and connection state", () => {
    const base = withPlayer(finishedGame([0, 1, 2], 2), 0, { connected: false });
    const before = structuredClone(base);

    const game = rematch(base, () => 1);

    expect(base).toEqual(before);
    expect(game.phase).toBe("playing");
    expect(game.players.map((player) => player.seat)).toEqual([0, 1, 2]);
    expect(game.players.map((player) => player.joinIndex)).toEqual([0, 1, 2]);
    expect(game.players.map((player) => player.connected)).toEqual([false, true, true]);
    expect(game.host).toBe(2);
    expect(game.turn).toBe(1);
    expect(game.rollSeq).toBe(0);
    expect(game.landedThisTurn).toEqual([]);

    for (const player of game.players) {
      expect(player.place).toBeNull();
      expect(player.removed).toBe(false);
      expect(player.rollBank).toEqual([]);
      expect(player.pendingRolls).toBe(CONFIG.OPENING_ROLLS);
      expect(player.bonusStreak).toBe(0);
      expect(player.unlockedGate).toBe(false);
      expect(player.tokens).toHaveLength(CONFIG.TOKENS_PER_PLAYER);
      for (const token of player.tokens) {
        expect(token).toMatchObject({
          zone: "home",
          pos: HOME_OUTER_INDEX[player.seat],
          unitId: null,
        });
      }
    }
  });

  it("drops removed players and picks the first turn among the survivors", () => {
    const base = withPlayer(finishedGame([0, 1, 2, 3], 0), 1, { removed: true, place: null });

    const game = rematch(base, () => 2);

    expect(game.players.map((player) => player.seat)).toEqual([0, 2, 3]);
    expect(game.players.some((player) => player.removed)).toBe(false);
    expect(game.turn).toBe(3);
    expect(game.host).toBe(0);
  });

  it("moves host duty to the earliest connected player when the host was removed", () => {
    const base = withPlayer(finishedGame([0, 1, 2], 1), 1, { removed: true, place: null });

    const game = rematch(base, () => 0);

    expect(game.players.map((player) => player.seat)).toEqual([0, 2]);
    expect(game.host).toBe(0);
  });

  it("falls back to the lobby when fewer than two players remain", () => {
    const base = withPlayer(finishedGame([0, 1], 0), 1, { removed: true, place: null });

    const game = rematch(base, () => 0);
    const lone = playerOf(game, 0);

    expect(game.phase).toBe("lobby");
    expect(game.turn).toBeNull();
    expect(game.players.map((player) => player.seat)).toEqual([0]);
    expect(game.host).toBe(0);
    expect(lone.place).toBeNull();
    expect(lone.removed).toBe(false);
    expect(lone.rollBank).toEqual([]);
    expect(lone.pendingRolls).toBe(0);
    expect(lone.tokens.every((token) => token.zone === "home" && token.unitId === null)).toBe(true);
  });

  it("refuses any phase except finished", () => {
    const playing = started([0, 1]);
    expect(rematch(playing, () => 0)).toBe(playing);

    const lobby = createGame("TEST");
    expect(rematch(lobby, () => 0)).toBe(lobby);
  });
});
