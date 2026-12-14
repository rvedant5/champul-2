import { innerCoord, isSafeCoord, outerCoord } from "../board";
import type { Coord, Game, Seat, Token } from "../types";

/** True while the token still stands on the board (not goal or removed). */
export const isOnBoard = (token: Token): boolean =>
  token.zone === "home" || token.zone === "outer" || token.zone === "inner";

/** Board coordinate of a token position; home `pos` is an outer-ring index. */
export const coordAt = (zone: Token["zone"], pos: number): Coord =>
  zone === "inner" ? innerCoord(pos) : outerCoord(pos);

/** True on the four home squares; goal and removed are never safe. */
export const isSafeSquare = (zone: Token["zone"], pos: number): boolean =>
  (zone === "home" || zone === "outer" || zone === "inner") && isSafeCoord(coordAt(zone, pos));

/**
 * Landed token ids of `seat` that still have an own unpaired token on their
 * square, so the player may still merge them (the open merge window).
 */
export function pendingMergeIds(game: Game, seat: Seat): string[] {
  const player = game.players.find((candidate) => candidate.seat === seat);
  if (player === undefined) return [];

  const landed = new Set(game.landedThisTurn);

  return player.tokens
    .filter((token) => landed.has(token.id) && token.unitId === null && isOnBoard(token))
    .filter((token) =>
      player.tokens.some(
        (partner) =>
          partner.id !== token.id &&
          partner.unitId === null &&
          isOnBoard(partner) &&
          partner.zone === token.zone &&
          partner.pos === token.pos,
      ),
    )
    .map((token) => token.id);
}

/** True while the player still has a live merge opportunity this turn. */
export function hasPendingMerge(game: Game, seat: Seat): boolean {
  return pendingMergeIds(game, seat).length > 0;
}
