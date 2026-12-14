import { GOAL, innerCoord, outerCoord } from "../board";
import type { BankEntry, Coord, Game, Player, Seat } from "../types";
import { resolveCapture, type CaptureOutcome } from "./capture";
import { isOnBoard, isSafeSquare } from "./landing";
import { buildPath, computeDestination, stepsFor, type Destination } from "./path";
import { isLastUnit, unitsOf, type Unit } from "./units";

export interface LegalMove {
  bankIndex: number;
  value: number;
  tokenIds: string[];
  from: { zone: Unit["zone"]; pos: number };
  to: Destination;
  path: Coord[];
  capture: CaptureOutcome;
  entersGoal: boolean;
}

export interface DiscardResult {
  game: Game;
  discardedValues: number[];
}

/** The active, unfinished player of `seat`, or null when it may not act now. */
const actPlayer = (game: Game, seat: Seat): Player | null => {
  if (game.phase !== "playing" || game.turn !== seat) return null;

  const player = game.players.find((candidate) => candidate.seat === seat);
  if (player === undefined || player.removed || player.place !== null) return null;

  return player;
};

const inputFor = (game: Game, player: Player, unit: Unit, steps: number) => ({
  seat: unit.seat,
  zone: unit.zone,
  pos: unit.pos,
  steps,
  gateUnlocked: player.unlockedGate,
  isLastUnit: isLastUnit(game, unit),
});

/** Destination square of a computed move, for capture resolution. */
const destinationCoord = (destination: Destination): Coord => {
  if (destination.zone === "outer") return outerCoord(destination.pos);
  if (destination.zone === "inner") return innerCoord(destination.pos);

  return GOAL;
};

const sameUnit = (left: Unit, right: Unit): boolean =>
  left.tokenIds.length === right.tokenIds.length &&
  left.tokenIds.every((id, index) => id === right.tokenIds[index]);

/** Raw spendability of a roll by a unit, ignoring the goal-entry restriction. */
const unitCanSpend = (game: Game, player: Player, unit: Unit, value: number): boolean => {
  const steps = stepsFor(value, unit.isDouble);
  if (steps === null) return false;

  return computeDestination(inputFor(game, player, unit, steps)) !== null;
};

/**
 * Goal-entry restriction: a leftover roll blocks the goal when the moving unit
 * is the only unit that could spend it. Rolls nobody can spend are discarded.
 */
const leftoverBlocks = (
  game: Game,
  player: Player,
  units: readonly Unit[],
  movingUnit: Unit,
  bankIndex: number,
): boolean => {
  const others = units.filter((unit) => !sameUnit(unit, movingUnit));

  for (let index = 0; index < player.rollBank.length; index += 1) {
    if (index === bankIndex) continue;

    const value = player.rollBank[index].value;
    if (others.some((unit) => unitCanSpend(game, player, unit, value))) continue;
    if (unitCanSpend(game, player, movingUnit, value)) return true;
  }

  return false;
};

const moveForUnit = (
  game: Game,
  player: Player,
  units: readonly Unit[],
  unit: Unit,
  bankIndex: number,
): LegalMove | null => {
  const value = player.rollBank[bankIndex].value;
  const steps = stepsFor(value, unit.isDouble);
  if (steps === null) return null;

  const input = inputFor(game, player, unit, steps);
  const destination = computeDestination(input);
  if (destination === null) return null;

  if (destination.zone === "goal") {
    if (player.pendingRolls > 0) return null;
    if (leftoverBlocks(game, player, units, unit, bankIndex)) return null;
  }

  return {
    bankIndex,
    value,
    tokenIds: unit.tokenIds,
    from: { zone: unit.zone, pos: unit.pos },
    to: destination,
    path: buildPath(input),
    capture: resolveCapture(
      game,
      { seat: unit.seat, tokenIds: unit.tokenIds },
      destinationCoord(destination),
    ),
    entersGoal: destination.zone === "goal",
  };
};

/** Every legal move of the active seat with the roll banked at `bankIndex`. */
export function legalMovesForRoll(game: Game, seat: Seat, bankIndex: number): LegalMove[] {
  const player = actPlayer(game, seat);
  if (player === null) return [];
  if (!Number.isInteger(bankIndex) || bankIndex < 0 || bankIndex >= player.rollBank.length) {
    return [];
  }

  const units = unitsOf(game, seat);
  const moves: LegalMove[] = [];

  for (const unit of units) {
    const move = moveForUnit(game, player, units, unit, bankIndex);
    if (move !== null) moves.push(move);
  }

  return moves;
}

/** Every legal move of the active seat with any of its banked rolls. */
export function legalMoves(game: Game, seat: Seat): LegalMove[] {
  const player = actPlayer(game, seat);
  if (player === null) return [];

  return player.rollBank.flatMap((_, bankIndex) => legalMovesForRoll(game, seat, bankIndex));
}

/**
 * Every pair of own tokens that may merge right now, in token order. Paired
 * and goal tokens never appear. Merge legality matches `mergeAction`.
 */
export function mergeCandidates(game: Game, seat: Seat): Array<[string, string]> {
  const player = game.players.find((candidate) => candidate.seat === seat);
  if (player === undefined) return [];

  const tokens = player.tokens.filter((token) => token.unitId === null && isOnBoard(token));
  const pairs: Array<[string, string]> = [];

  for (let first = 0; first < tokens.length; first += 1) {
    for (let second = first + 1; second < tokens.length; second += 1) {
      const left = tokens[first];
      const right = tokens[second];
      if (left.zone !== right.zone || left.pos !== right.pos) continue;
      if (
        !isSafeSquare(left.zone, left.pos) &&
        !game.landedThisTurn.includes(left.id) &&
        !game.landedThisTurn.includes(right.id)
      ) {
        continue;
      }

      pairs.push([left.id, right.id]);
    }
  }

  return pairs;
}

/**
 * True when merging two own singles would make `value` playable as a double.
 * The hypothetical double is the last unit only when every other token of the
 * seat already sits in the goal.
 */
const mergeWouldHelp = (game: Game, player: Player, value: number): boolean => {
  const steps = stepsFor(value, true);
  if (steps === null) return false;

  for (const [firstId, secondId] of mergeCandidates(game, player.seat)) {
    const first = player.tokens.find((token) => token.id === firstId);
    if (first === undefined || first.zone === "goal" || first.zone === "removed") continue;

    const isLast = player.tokens
      .filter((token) => token.id !== firstId && token.id !== secondId)
      .every((token) => token.zone === "goal");

    const destination = computeDestination({
      seat: player.seat,
      zone: first.zone,
      pos: first.pos,
      steps,
      gateUnlocked: player.unlockedGate,
      isLastUnit: isLast,
    });

    if (destination !== null) return true;
  }

  return false;
};

/**
 * A banked roll is spendable with a legal move, or when an even roll could be
 * played by a double formed from two own singles.
 */
export function isRollSpendable(game: Game, seat: Seat, bankIndex: number): boolean {
  if (legalMovesForRoll(game, seat, bankIndex).length > 0) return true;

  const player = actPlayer(game, seat);
  if (player === null) return false;
  if (!Number.isInteger(bankIndex) || bankIndex < 0 || bankIndex >= player.rollBank.length) {
    return false;
  }

  return mergeWouldHelp(game, player, player.rollBank[bankIndex].value);
}

/**
 * Drop every banked roll with no legal move. Only runs while no rolls are
 * pending; discarding anything resets the bonus streak like `spendRoll`.
 */
export function discardUnspendable(game: Game, seat: Seat): DiscardResult {
  const player = actPlayer(game, seat);
  if (player === null || player.pendingRolls !== 0) return { game, discardedValues: [] };

  const kept: BankEntry[] = [];
  const discardedValues: number[] = [];

  player.rollBank.forEach((entry, index) => {
    if (isRollSpendable(game, seat, index)) {
      kept.push(entry);
    } else {
      discardedValues.push(entry.value);
    }
  });

  if (discardedValues.length === 0) return { game, discardedValues };

  const rollBank = kept.map((entry) =>
    entry.streakMark ? { ...entry, streakMark: false } : entry,
  );
  const updated: Player = { ...player, rollBank, bonusStreak: 0 };

  return {
    game: { ...game, players: game.players.map((p) => (p.seat === seat ? updated : p)) },
    discardedValues,
  };
}
