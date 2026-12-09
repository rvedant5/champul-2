import { describe, expect, it } from "vitest";

import type { Game, Player, Seat } from "../types";
import { addPlayer, createGame, startGame } from "./game";
import { advanceTurn, playableSeats } from "./turn";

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

const update = (game: Game, seat: Seat, change: (player: Player) => Player): Game => ({
  ...game,
  players: game.players.map((player) => (player.seat === seat ? change(player) : player)),
});

const advance = (game: Game): Game => {
  const result = advanceTurn(game);
  if (!result.ok) throw new Error(result.error);
  return result.game;
};

const pendingOf = (game: Game, seat: Seat): number => {
  const player = game.players.find((candidate) => candidate.seat === seat);
  if (player === undefined) throw new Error(`Seat ${seat} is not playing.`);
  return player.pendingRolls;
};

describe("advanceTurn", () => {
  it("advances turns anti-clockwise by seat, not by join order", () => {
    let game = started([0, 1, 2, 3]);
    expect(game.turn).toBe(0);

    const seen: Array<Seat | null> = [];
    for (let step = 0; step < 4; step += 1) {
      game = advance(game);
      seen.push(game.turn);
    }

    expect(seen).toEqual([3, 2, 1, 0]);
  });

  it("grants a fresh roll each time the turn returns", () => {
    let game = started([0, 1]);
    game = update(update(game, 0, (player) => ({ ...player, pendingRolls: 0 })), 1, (player) => ({
      ...player,
      pendingRolls: 0,
    }));

    game = advance(game);
    expect(game.turn).toBe(1);
    expect(pendingOf(game, 1)).toBe(1);

    game = advance(game);
    expect(game.turn).toBe(0);
    expect(pendingOf(game, 0)).toBe(1);
  });

  it("does not grant a roll when pending rolls or a banked roll remain", () => {
    let game = started([0, 3]);
    game = update(game, 3, (player) => ({ ...player, pendingRolls: 2 }));

    expect(pendingOf(advance(game), 3)).toBe(2);

    const banked = started([0, 3]);
    const withBank = update(
      update(banked, 3, (player) => ({ ...player, pendingRolls: 0 })),
      3,
      (player) => ({ ...player, rollBank: [{ value: 4, streakMark: false }] }),
    );

    expect(pendingOf(advance(withBank), 3)).toBe(0);
  });

  it("alternates between the two seats of a two-player game", () => {
    let game = started([0, 2]);

    game = advance(game);
    expect(game.turn).toBe(2);
    game = advance(game);
    expect(game.turn).toBe(0);
  });

  it("starts with the rng pick, then continues anti-clockwise", () => {
    let game = started([2, 0, 1], 0);
    expect(game.turn).toBe(2);

    game = advance(game);
    expect(game.turn).toBe(1);
    game = advance(game);
    expect(game.turn).toBe(0);
  });

  it("honours any seat the rng picks, not just the host", () => {
    let game = started([2, 0, 1], 2);
    expect(game.turn).toBe(1);
    expect(game.host).toBe(2);

    game = advance(game);
    expect(game.turn).toBe(0);
    game = advance(game);
    expect(game.turn).toBe(2);
  });

  it("skips finished and removed seats", () => {
    const finished = update(started([0, 1, 2, 3]), 3, (player) => ({ ...player, place: 1 }));
    expect(advance(finished).turn).toBe(2);

    const removed = update(started([0, 1, 2, 3]), 3, (player) => ({ ...player, removed: true }));
    expect(advance(removed).turn).toBe(2);
  });

  it("refuses to advance in the lobby", () => {
    expect(advanceTurn(createGame("TEST")).ok).toBe(false);
  });
});

describe("playableSeats", () => {
  it("lists the seats still in play, in turn order", () => {
    let game = started([0, 1, 2, 3]);
    game = update(game, 3, (player) => ({ ...player, place: 1 }));
    game = update(game, 1, (player) => ({ ...player, removed: true }));

    expect(playableSeats(game)).toEqual([0, 2]);
  });
});
