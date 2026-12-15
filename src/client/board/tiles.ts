import { GOAL, HOME_OUTER_INDEX, INNER_RING, OUTER_RING, SEAT_COLOR_KEYS, outerCoord } from "../../shared/board";
import type { Coord, Seat } from "../../shared/types";
import type { Skin } from "../skin/skin";

export type TileKind =
  | { kind: "outer" }
  | { kind: "inner" }
  | { kind: "goal" }
  | { kind: "home"; seat: Seat };

const same = (left: Coord, right: Coord): boolean => left[0] === right[0] && left[1] === right[1];

export function tileKind(coord: Coord): TileKind {
  if (same(coord, GOAL)) return { kind: "goal" };

  for (let index = 0; index < HOME_OUTER_INDEX.length; index += 1) {
    if (same(coord, outerCoord(HOME_OUTER_INDEX[index]))) return { kind: "home", seat: index as Seat };
  }

  if (INNER_RING.some((inner) => same(coord, inner))) return { kind: "inner" };
  return { kind: "outer" };
}

export function tileImageFor(skin: Skin, kind: TileKind): string {
  switch (kind.kind) {
    case "outer":
      return skin.board.tiles.normal;
    case "inner":
      return skin.board.tiles.inner;
    case "goal":
      return skin.board.tiles.goal;
    case "home":
      return skin.board.tiles.home[SEAT_COLOR_KEYS[kind.seat]];
  }
}

export const ALL_CELLS: readonly Coord[] = [...OUTER_RING, ...INNER_RING, GOAL];
