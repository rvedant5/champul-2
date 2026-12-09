import { HOME_OUTER_INDEX, innerCoord, isSafeCoord, outerCoord } from "../board";
import type { Coord, Game, Seat, Token } from "../types";

/** Only the four seat home squares are safe. */
export const isSafe = isSafeCoord;

const SEATS: readonly Seat[] = [0, 1, 2, 3];

/** Board square of a token, or null when it is in the goal or off the board. */
export function tokenCoord(token: Token): Coord | null {
  switch (token.zone) {
    case "home":
      return outerCoord(HOME_OUTER_INDEX[token.seat]);
    case "outer":
      return outerCoord(token.pos);
    case "inner":
      return innerCoord(token.pos);
    case "goal":
      return null;
    case "removed":
      return null;
  }
}

/** Every token standing on `coord`, in seat order and then token id. */
export function tokensAt(game: Game, coord: Coord): Token[] {
  const found: Token[] = [];

  for (const seat of SEATS) {
    const tokens = game.players
      .filter((player) => player.seat === seat)
      .flatMap((player) => player.tokens)
      .filter((token) => {
        const at = tokenCoord(token);

        return at !== null && at[0] === coord[0] && at[1] === coord[1];
      })
      .sort((left, right) => left.id.localeCompare(right.id));

    found.push(...tokens);
  }

  return found;
}
