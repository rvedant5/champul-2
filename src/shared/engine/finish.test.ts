import { describe, expect, it } from "vitest";

import { GOAL_ENTRY_INDEX } from "../board";
import type { Game, Player, Seat, Token, Zone } from "../types";
import { moveAction, rollAction, type ActionResult } from "./actions";
import { declineMergeAction, mergeAction, splitAction } from "./doubles";
import { checkFinish, endIfDecided, placesOf } from "./finish";
import { addPlayer, createGame, startGame } from "./game";
import { advanceTurn } from "./turn";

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

const withTokens = (game: Game, seat: Seat, tokens: Token[]): Game => ({
  ...game,
  players: game.players.map((player) => (player.seat === seat ? { ...player, tokens } : player)),
});

const withPlayer = (game: Game, seat: Seat, change: Partial<Player>): Game => ({
  ...game,
  players: game.players.map((player) => (player.seat === seat ? { ...player, ...change } : player)),
});

const withBank = (game: Game, seat: Seat, values: number[]): Game =>
  withPlayer(game, seat, {
    rollBank: values.map((value) => ({ value, streakMark: false })),
  });

const playerOf = (game: Game, seat: Seat): Player => {
  const player = game.players.find((candidate) => candidate.seat === seat);
  if (player === undefined) throw new Error(`Seat ${seat} is not playing.`);
  return player;
};

/** Started game with every seat's pending rolls and bank cleared. */
const baseGame = (seats: readonly Seat[] = [0, 1], first = 0): Game => {
  const game = started(seats, first);
  return {
    ...game,
    players: game.players.map((player) => ({ ...player, pendingRolls: 0, rollBank: [] })),
  };
};

const outcome = (result: ActionResult) => {
  if (!result.ok) throw new Error(result.error);
  return result;
};

/** Three tokens in the goal plus the last one on the goal-entry square. */
const threeHome = (seat: Seat): Token[] => [
  makeToken(seat, 0, "goal", 0),
  makeToken(seat, 1, "goal", 1),
  makeToken(seat, 2, "goal", 2),
  makeToken(seat, 3, "inner", GOAL_ENTRY_INDEX[seat]),
];

/** `seat` is ready to enter the goal with a single banked 1 step. */
const readyToFinish = (game: Game, seat: Seat): Game => {
  const cleared = withPlayer(game, seat, { pendingRolls: 0 });
  return withBank(withTokens(cleared, seat, threeHome(seat)), seat, [1]);
};

describe("checkFinish", () => {
  it("gives a place, clears rolls and keeps the gate on a direct call", () => {
    const game = withPlayer(
      withTokens(baseGame([0, 1, 2, 3]), 0, [
        makeToken(0, 0, "goal", 0),
        makeToken(0, 1, "goal", 1),
        makeToken(0, 2, "goal", 2),
        makeToken(0, 3, "goal", 3),
      ]),
      0,
      {
        pendingRolls: 2,
        bonusStreak: 2,
        unlockedGate: true,
        rollBank: [
          { value: 4, streakMark: false },
          { value: 8, streakMark: true },
        ],
      },
    );

    const before = structuredClone(game);
    const result = checkFinish(game, 0);
    const red = playerOf(result.game, 0);

    expect(game).toEqual(before);
    expect(red.place).toBe(1);
    expect(red.rollBank).toEqual([]);
    expect(red.pendingRolls).toBe(0);
    expect(red.bonusStreak).toBe(0);
    expect(red.unlockedGate).toBe(true);
    expect(result.game.phase).toBe("playing");
    expect(result.events).toEqual([{ type: "finish", seat: 0, place: 1 }]);
  });

  it("passes the turn after a finish and gives the next seat a roll", () => {
    const game = readyToFinish(baseGame([0, 1, 2, 3]), 0);

    const result = outcome(moveAction(game, 0, { bankIndex: 0, tokenIds: ["0-3"] }));

    expect(playerOf(result.game, 0).place).toBe(1);
    expect(playerOf(result.game, 0).rollBank).toEqual([]);
    expect(playerOf(result.game, 0).pendingRolls).toBe(0);
    expect(result.game.phase).toBe("playing");
    expect(result.game.turn).toBe(3);
    expect(playerOf(result.game, 3).pendingRolls).toBe(1);
    expect(result.events.map((event) => event.type)).toEqual(["move", "goal", "finish", "turn"]);
  });
});

describe("game end", () => {
  it("ends a four-player game after the third finish and auto-places the last", () => {
    const first = outcome(
      moveAction(readyToFinish(baseGame([0, 1, 2, 3]), 0), 0, { bankIndex: 0, tokenIds: ["0-3"] }),
    );
    expect(playerOf(first.game, 0).place).toBe(1);

    const second = outcome(
      moveAction(readyToFinish(first.game, 3), 3, { bankIndex: 0, tokenIds: ["3-3"] }),
    );
    expect(playerOf(second.game, 3).place).toBe(2);
    expect(second.game.phase).toBe("playing");

    const third = outcome(
      moveAction(readyToFinish(second.game, 2), 2, { bankIndex: 0, tokenIds: ["2-3"] }),
    );

    expect(playerOf(third.game, 2).place).toBe(3);
    expect(playerOf(third.game, 1).place).toBe(4);
    expect(third.game.phase).toBe("finished");
    expect(third.game.turn).toBeNull();
    expect(third.events.map((event) => event.type)).toEqual(["move", "goal", "finish", "gameEnd"]);
    expect(third.events.find((event) => event.type === "gameEnd")).toMatchObject({
      type: "gameEnd",
      places: [
        { seat: 0, place: 1 },
        { seat: 3, place: 2 },
        { seat: 2, place: 3 },
        { seat: 1, place: 4 },
      ],
    });
  });

  it("ends a two-player game when the first player finishes", () => {
    const game = readyToFinish(baseGame([0, 1]), 0);

    const result = outcome(moveAction(game, 0, { bankIndex: 0, tokenIds: ["0-3"] }));

    expect(playerOf(result.game, 0).place).toBe(1);
    expect(playerOf(result.game, 1).place).toBe(2);
    expect(result.game.phase).toBe("finished");
    expect(result.game.turn).toBeNull();
    expect(result.events.map((event) => event.type)).toEqual(["move", "goal", "finish", "gameEnd"]);
  });

  it("ends a three-player game after the second finisher", () => {
    const first = outcome(
      moveAction(readyToFinish(baseGame([0, 1, 2]), 0), 0, { bankIndex: 0, tokenIds: ["0-3"] }),
    );
    expect(first.game.phase).toBe("playing");
    expect(playerOf(first.game, 0).place).toBe(1);

    const second = outcome(
      moveAction(readyToFinish(first.game, 2), 2, { bankIndex: 0, tokenIds: ["2-3"] }),
    );

    expect(playerOf(second.game, 2).place).toBe(2);
    expect(playerOf(second.game, 1).place).toBe(3);
    expect(second.game.phase).toBe("finished");
  });

  it("skips finished and removed seats when the turn advances", () => {
    const game = withPlayer(
      withPlayer(started([0, 1, 2, 3]), 0, { place: 1 }),
      3,
      { removed: true },
    );

    const advanced = advanceTurn(game);
    if (!advanced.ok) throw new Error(advanced.error);

    expect(advanced.game.turn).toBe(2);
  });

  it("rejects every action once the game has finished", () => {
    const game: Game = { ...baseGame([0, 1]), phase: "finished", turn: null };
    const results = [
      rollAction(game, 0, { bit: () => false }),
      moveAction(game, 0, { bankIndex: 0, tokenIds: ["0-0"] }),
      mergeAction(game, 0, ["0-0", "0-1"]),
      splitAction(game, 0, ["0-0", "0-1"]),
      declineMergeAction(game, 0),
    ];

    for (const result of results) {
      expect(result.ok).toBe(false);
      if (result.ok) continue;
      expect(result.error).toBe("The game has ended.");
    }
  });
});

describe("endIfDecided", () => {
  it("places the lone non-removed player first and ends the game", () => {
    const game = withPlayer(started([0, 1]), 1, { removed: true });

    const result = endIfDecided(game);

    expect(playerOf(result.game, 0).place).toBe(1);
    expect(result.game.phase).toBe("finished");
    expect(result.game.turn).toBeNull();
    expect(result.events).toEqual([{ type: "gameEnd", places: [{ seat: 0, place: 1 }] }]);
  });

  it("never gives removed players a place", () => {
    let game = started([0, 1, 2, 3]);
    game = withPlayer(withPlayer(game, 0, { place: 1 }), 2, { place: 2 });
    game = withPlayer(game, 1, { removed: true });

    const result = endIfDecided(game);

    expect(placesOf(result.game)).toEqual([
      { seat: 0, place: 1 },
      { seat: 2, place: 2 },
      { seat: 3, place: 3 },
    ]);
    expect(playerOf(result.game, 1).place).toBeNull();
  });
});
