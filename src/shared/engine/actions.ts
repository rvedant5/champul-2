import { HOME_OUTER_INDEX } from "../board";
import type { Game, Player, Seat, Token } from "../types";
import { applyRoll, spendRoll } from "./bank";
import { applyCapture, resolveCapture } from "./capture";
import { rollShells, type RandomBits } from "./dice";
import type { GameEvent } from "./events";
import { checkFinish } from "./finish";
import { isSafeSquare } from "./landing";
import { legalMovesForRoll } from "./moves";
import type { Destination } from "./path";
import { settle } from "./settle";

export { settle };

export type ActionResult =
  | { ok: true; game: Game; events: GameEvent[] }
  | { ok: false; error: string; choiceSeats?: Seat[] };

export interface MoveActionInput {
  bankIndex: number;
  tokenIds: string[];
  captureSeat?: Seat;
}

const fail = (error: string, choiceSeats?: Seat[]): ActionResult =>
  choiceSeats === undefined ? { ok: false, error } : { ok: false, error, choiceSeats };

const playerOf = (game: Game, seat: Seat): Player | undefined =>
  game.players.find((candidate) => candidate.seat === seat);

const replacePlayer = (game: Game, seat: Seat, player: Player): Game => ({
  ...game,
  players: game.players.map((candidate) => (candidate.seat === seat ? player : candidate)),
});

const sameTokenSet = (left: readonly string[], right: readonly string[]): boolean =>
  left.length === right.length && left.every((id) => right.includes(id));

/** Move a token, folding a landing on its own home square back into the home zone. */
const movedToken = (token: Token, destination: Destination): Token => {
  if (destination.zone === "goal") {
    return { ...token, zone: "goal", pos: 0, unitId: null };
  }

  if (destination.zone === "outer" && destination.pos === HOME_OUTER_INDEX[token.seat]) {
    return { ...token, zone: "home", pos: HOME_OUTER_INDEX[token.seat] };
  }

  return { ...token, zone: destination.zone, pos: destination.pos };
};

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

/** Drop the unit id of the given tokens (auto-split after landing on a home square). */
const clearUnitIds = (game: Game, seat: Seat, tokenIds: readonly string[]): Game => {
  const ids = new Set(tokenIds);

  return {
    ...game,
    players: game.players.map((player) =>
      player.seat === seat
        ? {
            ...player,
            tokens: player.tokens.map((token) =>
              ids.has(token.id) ? { ...token, unitId: null } : token,
            ),
          }
        : player,
    ),
  };
};

const hasFriendlySingle = (
  game: Game,
  seat: Seat,
  zone: Token["zone"],
  pos: number,
  movedId: string,
): boolean => {
  const player = playerOf(game, seat);
  if (player === undefined) return false;

  return player.tokens.some(
    (token) => token.id !== movedId && token.unitId === null && token.zone === zone && token.pos === pos,
  );
};

/** Roll the cowries for the active seat, bank the value and settle. */
export function rollAction(game: Game, seat: Seat, bits: RandomBits): ActionResult {
  if (game.phase === "finished") return fail("The game has ended.");
  const player = playerOf(game, seat);
  if (player === undefined) return fail("That seat is not playing.");
  if (game.phase !== "playing") return fail("The game is not playing.");
  if (game.turn !== seat) return fail("It is not that seat's turn.");
  if (player.removed || player.place !== null) return fail("That player cannot act now.");
  if (player.pendingRolls < 1) return fail("No pending roll left.");

  const seq = game.rollSeq + 1;
  const roll = rollShells(bits, seq);
  const applied = applyRoll(player, roll);
  if (!applied.ok) return fail(applied.error);

  const rolled = replacePlayer({ ...game, rollSeq: seq }, seat, applied.player);
  const settled = settle(rolled, seat);

  return {
    ok: true,
    game: settled.game,
    events: [{ type: "roll", seat, roll, wiped: applied.wiped === true }, ...settled.events],
  };
}

/** Spend one banked roll, move the chosen unit and resolve a capture. */
export function moveAction(game: Game, seat: Seat, input: MoveActionInput): ActionResult {
  if (game.phase === "finished") return fail("The game has ended.");
  const player = playerOf(game, seat);
  if (player === undefined) return fail("That seat is not playing.");
  if (game.phase !== "playing") return fail("The game is not playing.");
  if (game.turn !== seat) return fail("It is not that seat's turn.");
  if (player.removed || player.place !== null) return fail("That player cannot act now.");

  const { bankIndex, tokenIds, captureSeat } = input;
  if (!Number.isInteger(bankIndex) || bankIndex < 0 || bankIndex >= player.rollBank.length) {
    return fail(`No banked roll at index ${bankIndex}.`);
  }

  const move = legalMovesForRoll(game, seat, bankIndex).find((candidate) =>
    sameTokenSet(candidate.tokenIds, tokenIds),
  );
  if (move === undefined) return fail("That move is not legal.");

  if (
    move.capture.kind === "needs_choice" &&
    (captureSeat === undefined || !move.capture.seats.includes(captureSeat))
  ) {
    return fail("Choose which opponent to cut.", move.capture.seats);
  }

  const destination = move.path[move.path.length - 1];
  const resolved = resolveCapture(game, { seat, tokenIds: move.tokenIds }, destination, captureSeat);
  if (resolved.kind === "needs_choice") {
    return fail("Choose which opponent to cut.", resolved.seats);
  }

  const spent = spendRoll(player, bankIndex);
  if (!spent.ok) return fail(spent.error);

  const movedPlayer: Player = {
    ...spent.player,
    tokens: spent.player.tokens.map((token) =>
      move.tokenIds.includes(token.id) ? movedToken(token, move.to) : token,
    ),
  };
  let next = replacePlayer(game, seat, movedPlayer);

  const events: GameEvent[] = [
    { type: "move", seat, tokenIds: move.tokenIds, from: move.from, to: move.to, path: move.path },
  ];

  if (resolved.kind === "captured") {
    next = applyCapture(next, seat, resolved.victimIds);
    events.push({
      type: "capture",
      seat,
      victimIds: resolved.victimIds,
      victimSeats: seatsOfVictims(game, resolved.victimIds),
    });
  }

  if (move.entersGoal) {
    events.push({ type: "goal", seat, tokenIds: move.tokenIds });
  }

  if (move.tokenIds.length === 2) {
    if (move.to.zone !== "goal" && isSafeSquare(move.to.zone, move.to.pos)) {
      next = clearUnitIds(next, seat, move.tokenIds);
      events.push({ type: "split", seat, tokenIds: move.tokenIds, auto: true });
    }
  } else if (move.to.zone !== "goal" && !isSafeSquare(move.to.zone, move.to.pos)) {
    const movedId = move.tokenIds[0];
    if (
      hasFriendlySingle(next, seat, move.to.zone, move.to.pos, movedId) &&
      !next.landedThisTurn.includes(movedId)
    ) {
      next = { ...next, landedThisTurn: [...next.landedThisTurn, movedId] };
    }
  }

  const finished = checkFinish(next, seat);
  next = finished.game;
  events.push(...finished.events);

  if (next.phase !== "playing") return { ok: true, game: next, events };

  const settled = settle(next, seat);

  return { ok: true, game: settled.game, events: [...events, ...settled.events] };
}
