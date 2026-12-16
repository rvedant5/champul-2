import type { Game, Player, Seat, Token } from "../types";
import type { ActionResult } from "./actions";
import { applyCapture, resolveCapture } from "./capture";
import type { GameEvent } from "./events";
import { coordAt, isOnBoard, isSafeSquare, pendingMergeIds } from "./landing";
import { settle } from "./settle";

export { hasPendingMerge } from "./landing";

type GuardResult = { ok: true; player: Player } | { ok: false; error: string };

type MergeCheck =
  | { ok: true; player: Player; first: Token; second: Token; safe: boolean }
  | { ok: false; error: string };

const guard = (game: Game, seat: Seat): GuardResult => {
  if (game.phase === "finished") return { ok: false, error: "The game has ended." };
  const player = game.players.find((candidate) => candidate.seat === seat);
  if (player === undefined) return { ok: false, error: "That seat is not playing." };
  if (game.phase !== "playing") return { ok: false, error: "The game is not playing." };
  if (game.turn !== seat) return { ok: false, error: "It is not that seat's turn." };
  if (player.removed || player.place !== null) return { ok: false, error: "That player cannot act now." };

  return { ok: true, player };
};

const replacePlayer = (game: Game, seat: Seat, player: Player): Game => ({
  ...game,
  players: game.players.map((candidate) => (candidate.seat === seat ? player : candidate)),
});

const seatsOfVictims = (game: Game, victimIds: readonly string[]): Seat[] => {
  const ids = new Set(victimIds);
  const seats: Seat[] = [];

  for (const player of game.players) {
    if (player.tokens.some((token) => ids.has(token.id)) && !seats.includes(player.seat)) {
      seats.push(player.seat);
    }
  }

  return seats.sort((left, right) => left - right);
};

const validateMerge = (game: Game, seat: Seat, tokenIds: readonly string[]): MergeCheck => {
  const guarded = guard(game, seat);
  if (!guarded.ok) return guarded;
  if (tokenIds.length !== 2) return { ok: false, error: "A merge needs exactly two tokens." };

  const [firstId, secondId] = tokenIds;
  if (firstId === secondId) return { ok: false, error: "A token cannot merge with itself." };

  const first = guarded.player.tokens.find((token) => token.id === firstId);
  const second = guarded.player.tokens.find((token) => token.id === secondId);
  if (first === undefined || second === undefined) {
    return { ok: false, error: "Both tokens must belong to that seat." };
  }

  if (!isOnBoard(first) || !isOnBoard(second)) {
    return { ok: false, error: "Tokens in the goal cannot merge." };
  }
  if (first.unitId !== null || second.unitId !== null) {
    return { ok: false, error: "One of those tokens is already in a double." };
  }
  if (first.zone !== second.zone || first.pos !== second.pos) {
    return { ok: false, error: "Those tokens are not on the same square." };
  }

  const safe = isSafeSquare(first.zone, first.pos);
  if (!safe && !game.landedThisTurn.includes(first.id) && !game.landedThisTurn.includes(second.id)) {
    return { ok: false, error: "That merge window has passed." };
  }

  return { ok: true, player: guarded.player, first, second, safe };
};

/** True when the two tokens could be merged right now. */
export function canMerge(game: Game, seat: Seat, firstId: string, secondId: string): boolean {
  return validateMerge(game, seat, [firstId, secondId]).ok;
}

/**
 * Form a double from two unpaired tokens. Off a safe home square this needs a
 * token that landed this turn and may cut an opposing double on the square.
 * Merging costs no roll.
 */
export function mergeAction(game: Game, seat: Seat, tokenIds: readonly string[]): ActionResult {
  const check = validateMerge(game, seat, tokenIds);
  if (!check.ok) return { ok: false, error: check.error };

  const { player, first, second, safe } = check;
  const unitId = [first.id, second.id].sort().join("+");

  let next = replacePlayer(game, seat, {
    ...player,
    tokens: player.tokens.map((token) =>
      token.id === first.id || token.id === second.id ? { ...token, unitId } : token,
    ),
  });

  const events: GameEvent[] = [
    { type: "merge", seat, tokenIds: [first.id, second.id], unitId },
  ];

  if (!safe) {
    const resolved = resolveCapture(
      game,
      { seat, tokenIds: [first.id, second.id] },
      coordAt(first.zone, first.pos),
    );

    if (resolved.kind === "captured") {
      next = applyCapture(next, seat, resolved.victimIds);
      events.push({
        type: "capture",
        seat,
        victimIds: resolved.victimIds,
        victimSeats: seatsOfVictims(game, resolved.victimIds),
      });
    }
  }

  next = {
    ...next,
    landedThisTurn: next.landedThisTurn.filter((id) => id !== first.id && id !== second.id),
  };

  const settled = safe ? { game: next, events: [] } : settle(next, seat);

  return { ok: true, game: settled.game, events: [...events, ...settled.events] };
}

const isSplittableDouble = (game: Game, seat: Seat, tokenIds: readonly string[]): boolean => {
  if (game.phase !== "playing") return false;
  const player = game.players.find((candidate) => candidate.seat === seat);
  if (player === undefined || player.removed || player.place !== null) return false;
  if (tokenIds.length !== 2) return false;
  const [firstId, secondId] = tokenIds;
  const first = player.tokens.find((token) => token.id === firstId);
  const second = player.tokens.find((token) => token.id === secondId);
  if (first === undefined || second === undefined) return false;
  if (!isOnBoard(first) || !isOnBoard(second)) return false;
  if (first.unitId === null || first.unitId !== second.unitId) return false;
  if (first.zone !== second.zone || first.pos !== second.pos) return false;
  return isSafeSquare(first.zone, first.pos);
};

/** Doubles of `seat` that can be manually split now (safe home square; own turn not required). */
export function splitCandidates(game: Game, seat: Seat): [string, string][] {
  if (game.phase !== "playing") return [];
  const player = game.players.find((candidate) => candidate.seat === seat);
  if (player === undefined || player.removed || player.place !== null) return [];

  const byUnit = new Map<string, string[]>();
  for (const token of player.tokens) {
    if (token.unitId === null) continue;
    const group = byUnit.get(token.unitId) ?? [];
    group.push(token.id);
    byUnit.set(token.unitId, group);
  }

  const out: [string, string][] = [];
  for (const ids of byUnit.values()) {
    if (ids.length !== 2) continue;
    const pair: [string, string] = [ids[0], ids[1]];
    if (isSplittableDouble(game, seat, pair)) out.push(pair);
  }
  out.sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]));
  return out;
}

/** Split a double standing on a safe home square. Splitting costs no roll. */
export function splitAction(game: Game, seat: Seat, tokenIds: readonly string[]): ActionResult {
  const guarded = guard(game, seat);
  if (!guarded.ok) return { ok: false, error: guarded.error };
  if (tokenIds.length !== 2) return { ok: false, error: "A split needs exactly two tokens." };

  const [firstId, secondId] = tokenIds;
  const first = guarded.player.tokens.find((token) => token.id === firstId);
  const second = guarded.player.tokens.find((token) => token.id === secondId);
  if (first === undefined || second === undefined) {
    return { ok: false, error: "Both tokens must belong to that seat." };
  }
  if (!isSplittableDouble(game, seat, tokenIds)) {
    if (!isOnBoard(first) || !isOnBoard(second)) {
      return { ok: false, error: "Tokens in the goal cannot split." };
    }
    if (first.unitId === null || first.unitId !== second.unitId) {
      return { ok: false, error: "Those tokens are not a double." };
    }
    if (first.zone !== second.zone || first.pos !== second.pos) {
      return { ok: false, error: "Those tokens are not on the same square." };
    }
    return { ok: false, error: "A double can only split on a safe home square." };
  }

  const next = replacePlayer(game, seat, {
    ...guarded.player,
    tokens: guarded.player.tokens.map((token) =>
      token.id === first.id || token.id === second.id ? { ...token, unitId: null } : token,
    ),
  });

  return {
    ok: true,
    game: next,
    events: [{ type: "split", seat, tokenIds: [first.id, second.id], auto: false }],
  };
}

/** Close the open merge window for the seat and settle the turn. */
export function declineMergeAction(game: Game, seat: Seat): ActionResult {
  const guarded = guard(game, seat);
  if (!guarded.ok) return { ok: false, error: guarded.error };

  const cleared = new Set(pendingMergeIds(game, seat));
  const landedThisTurn = game.landedThisTurn.filter((id) => !cleared.has(id));
  const settled = settle({ ...game, landedThisTurn }, seat);

  return { ok: true, game: settled.game, events: settled.events };
}
