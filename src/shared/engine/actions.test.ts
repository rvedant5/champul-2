import { describe, expect, it } from "vitest";

import { GOAL_ENTRY_INDEX, HOME_OUTER_INDEX, INNER_ENTRY_INDEX } from "../board";
import type { Game, Player, Seat, Token, Zone } from "../types";
import { moveAction, rollAction, settle } from "./actions";
import type { RandomBits } from "./dice";
import { addPlayer, createGame, startGame } from "./game";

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

/** A game with every seat's pending rolls and bank cleared. */
const baseGame = (seats: readonly Seat[] = [0, 1], first = 0): Game => {
  const game = started(seats, first);

  return {
    ...game,
    players: game.players.map((player) => ({ ...player, pendingRolls: 0, rollBank: [] })),
  };
};

const prepared = (tokens: Token[], bank: number[], seats: readonly Seat[] = [0, 1]): Game =>
  withBank(withTokens(baseGame(seats), 0, tokens), 0, bank);

const rollBits = (up: number): boolean[] => [0, 1, 2, 3].map((index) => index < up);

const scripted = (...flips: boolean[]): RandomBits => {
  let index = 0;

  return { bit: () => flips[index++] ?? false };
};

const outcome = (result: ReturnType<typeof rollAction>) => {
  if (!result.ok) throw new Error(result.error);
  return result;
};

describe("rollAction", () => {
  it("consumes one opening roll and banks its value", () => {
    const game = started([0, 1]);
    expect(playerOf(game, 0).pendingRolls).toBe(2);

    const result = outcome(rollAction(game, 0, scripted(...rollBits(1))));

    expect(result.game.rollSeq).toBe(1);
    expect(playerOf(result.game, 0).pendingRolls).toBe(1);
    expect(playerOf(result.game, 0).rollBank).toEqual([{ value: 1, streakMark: false }]);
    expect(result.game.turn).toBe(0);

    const event = result.events[0];
    expect(event).toMatchObject({ type: "roll", seat: 0, wiped: false });
    if (event.type !== "roll") throw new Error("Expected a roll event.");
    expect(event.roll.value).toBe(1);
    expect(event.roll.seq).toBe(1);
  });

  it("keeps a bonus roll pending", () => {
    const game = withPlayer(baseGame(), 0, { pendingRolls: 1 });
    const result = outcome(rollAction(game, 0, scripted(...rollBits(4))));

    expect(playerOf(result.game, 0).pendingRolls).toBe(1);
    expect(playerOf(result.game, 0).rollBank.map((entry) => entry.value)).toEqual([4]);
    expect(playerOf(result.game, 0).bonusStreak).toBe(1);
  });

  it("wipes three same bonuses, flags the roll and keeps the turn", () => {
    const game = withPlayer(baseGame(), 0, { pendingRolls: 1 });
    const first = outcome(rollAction(game, 0, scripted(...rollBits(0))));
    const second = outcome(rollAction(first.game, 0, scripted(...rollBits(0))));
    const third = outcome(rollAction(second.game, 0, scripted(...rollBits(0))));

    expect(playerOf(third.game, 0).rollBank).toEqual([]);
    expect(playerOf(third.game, 0).bonusStreak).toBe(0);
    expect(playerOf(third.game, 0).pendingRolls).toBe(1);
    expect(third.game.turn).toBe(0);

    const event = third.events[0];
    if (event.type !== "roll") throw new Error("Expected a roll event.");
    expect(event.wiped).toBe(true);
    expect(event.roll.value).toBe(8);
  });
});

describe("guards", () => {
  it("rejects wrong seat, wrong phase, no pending roll and bad input", () => {
    expect(rollAction(started([0, 1], 1), 0, scripted(...rollBits(1))).ok).toBe(false);
    expect(rollAction(createGame("TEST"), 0, scripted(...rollBits(1))).ok).toBe(false);
    expect(rollAction(baseGame(), 0, scripted(...rollBits(1))).ok).toBe(false);
    expect(moveAction(createGame("TEST"), 0, { bankIndex: 0, tokenIds: ["0-0"] }).ok).toBe(false);

    const game = prepared([makeToken(0, 0, "outer", 0)], [1]);
    expect(moveAction(game, 0, { bankIndex: 5, tokenIds: ["0-0"] }).ok).toBe(false);

    const illegal = moveAction(game, 0, { bankIndex: 0, tokenIds: ["9-9"] });
    expect(illegal.ok).toBe(false);
    if (!illegal.ok) expect(illegal.error).toMatch(/not legal/);
  });
});

describe("moveAction", () => {
  it("spends exactly the chosen banked roll", () => {
    const game = prepared([makeToken(0, 0, "outer", 0)], [1, 2]);
    const result = outcome(moveAction(game, 0, { bankIndex: 0, tokenIds: ["0-0"] }));

    expect(playerOf(result.game, 0).rollBank).toEqual([{ value: 2, streakMark: false }]);
    expect(playerOf(result.game, 0).tokens[0]).toMatchObject({ zone: "outer", pos: 1 });
    expect(result.events[0]).toMatchObject({ type: "move", seat: 0, tokenIds: ["0-0"] });
    expect(result.game.turn).toBe(0);
  });

  it("passes Red -> Green -> Yellow -> Blue after the last roll and move", () => {
    let game = withPlayer(baseGame([0, 1, 2, 3]), 0, { pendingRolls: 1 });
    const seen: Array<Seat | null> = [];

    for (const seat of [0, 3, 2, 1] as const) {
      const rolled = outcome(rollAction(game, seat, scripted(...rollBits(1))));
      const moved = outcome(moveAction(rolled.game, seat, { bankIndex: 0, tokenIds: [`${seat}-0`] }));
      game = moved.game;
      seen.push(game.turn);
    }

    expect(seen).toEqual([3, 2, 1, 0]);
    expect(playerOf(game, 0).pendingRolls).toBe(1);
  });

  it("sends the victim home, unlocks the gate and keeps the turn", () => {
    let game = prepared([makeToken(0, 0, "outer", 0)], [1]);
    game = withTokens(game, 1, [makeToken(1, 0, "outer", 1)]);

    const result = outcome(moveAction(game, 0, { bankIndex: 0, tokenIds: ["0-0"] }));

    expect(playerOf(result.game, 1).tokens[0]).toEqual({
      id: "1-0",
      seat: 1,
      zone: "home",
      pos: HOME_OUTER_INDEX[1],
      unitId: null,
    });
    expect(playerOf(result.game, 0).unlockedGate).toBe(true);
    expect(playerOf(result.game, 0).pendingRolls).toBe(1);
    expect(result.game.turn).toBe(0);
    expect(result.events.map((event) => event.type)).toEqual(["move", "capture"]);
  });

  it("asks for the cut choice until a valid seat is sent", () => {
    let game = prepared([makeToken(0, 0, "outer", 0)], [1], [0, 1, 2]);
    game = withTokens(game, 1, [makeToken(1, 0, "outer", 1)]);
    game = withTokens(game, 2, [makeToken(2, 0, "outer", 1)]);

    const missing = moveAction(game, 0, { bankIndex: 0, tokenIds: ["0-0"] });
    expect(missing.ok).toBe(false);
    if (!missing.ok) {
      expect(missing.error).toMatch(/Choose which opponent/);
      expect(missing.choiceSeats).toEqual([1, 2]);
    }

    expect(
      moveAction(game, 0, { bankIndex: 0, tokenIds: ["0-0"], captureSeat: 3 }).ok,
    ).toBe(false);

    const chosen = outcome(moveAction(game, 0, { bankIndex: 0, tokenIds: ["0-0"], captureSeat: 2 }));
    expect(playerOf(chosen.game, 2).tokens[0].zone).toBe("home");
    expect(playerOf(chosen.game, 1).tokens[0].zone).toBe("outer");

    const capture = chosen.events.find((event) => event.type === "capture");
    expect(capture).toMatchObject({
      type: "capture",
      seat: 0,
      victimIds: ["2-0"],
      victimSeats: [2],
    });
  });

  it("discards an unplayable roll and advances the turn", () => {
    let game = baseGame();
    game = withTokens(game, 0, [
      makeToken(0, 0, "inner", GOAL_ENTRY_INDEX[0]),
      makeToken(0, 1, "inner", (GOAL_ENTRY_INDEX[0] + 7) % 8),
      makeToken(0, 2, "goal", 0),
      makeToken(0, 3, "goal", 1),
    ]);
    game = withPlayer(game, 0, { pendingRolls: 1 });

    const result = outcome(rollAction(game, 0, scripted(...rollBits(3))));

    expect(playerOf(result.game, 0).rollBank).toEqual([]);
    expect(result.game.turn).toBe(1);
    expect(playerOf(result.game, 1).pendingRolls).toBe(1);
    expect(result.events.map((event) => event.type)).toEqual(["roll", "discard", "turn"]);

    const discard = result.events.find((event) => event.type === "discard");
    expect(discard).toMatchObject({ type: "discard", seat: 0, values: [3] });
  });

  it("does not skip a player holding a spendable banked roll", () => {
    const game = prepared([makeToken(0, 0, "outer", 0)], [1]);
    const result = settle(game, 0);

    expect(result.game).toBe(game);
    expect(result.events).toEqual([]);
    expect(result.game.turn).toBe(0);
  });

  it("enters the goal, emits a goal event and passes the turn", () => {
    const tokens = [
      makeToken(0, 0, "inner", INNER_ENTRY_INDEX[0]),
      makeToken(0, 1, "goal", 0),
      makeToken(0, 2, "goal", 1),
      makeToken(0, 3, "outer", 1),
    ];
    const game = prepared(tokens, [8]);

    const blocked = withPlayer(game, 0, { pendingRolls: 1 });
    expect(moveAction(blocked, 0, { bankIndex: 0, tokenIds: ["0-0"] }).ok).toBe(false);

    const result = outcome(moveAction(game, 0, { bankIndex: 0, tokenIds: ["0-0"] }));

    expect(playerOf(result.game, 0).tokens[0]).toMatchObject({
      zone: "goal",
      pos: 0,
      unitId: null,
    });
    expect(result.events.map((event) => event.type)).toEqual(["move", "goal", "turn"]);
    expect(result.game.turn).toBe(1);
    expect(playerOf(result.game, 1).pendingRolls).toBe(1);
  });

  it("never mutates the input game", () => {
    let game = prepared([makeToken(0, 0, "outer", 0)], [1]);
    game = withTokens(game, 1, [makeToken(1, 0, "outer", 1)]);
    const before = structuredClone(game);

    rollAction(game, 0, scripted(...rollBits(4)));
    moveAction(game, 0, { bankIndex: 0, tokenIds: ["0-0"] });

    expect(game).toEqual(before);
  });
});
