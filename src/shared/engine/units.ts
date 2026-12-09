import type { Game, Seat, Token } from "../types";

export interface Unit {
  seat: Seat;
  tokenIds: string[];
  zone: "home" | "outer" | "inner";
  pos: number;
  isDouble: boolean;
}

/** Zone of a token that is still on the board, null in the goal or removed. */
const playableZone = (zone: Token["zone"]): Unit["zone"] | null => {
  if (zone === "goal" || zone === "removed") return null;

  return zone;
};

/** Every unit of `seat` on the board: singles plus one unit per shared unitId. */
export function unitsOf(game: Game, seat: Seat): Unit[] {
  const player = game.players.find((candidate) => candidate.seat === seat);
  if (player === undefined) return [];

  const units: Unit[] = [];
  const seenUnitIds = new Set<string>();

  for (const token of player.tokens) {
    const zone = playableZone(token.zone);
    if (zone === null) continue;

    if (token.unitId === null) {
      units.push({ seat, tokenIds: [token.id], zone, pos: token.pos, isDouble: false });
      continue;
    }

    if (seenUnitIds.has(token.unitId)) continue;
    seenUnitIds.add(token.unitId);

    const members = player.tokens.filter(
      (candidate) => candidate.unitId === token.unitId && playableZone(candidate.zone) !== null,
    );

    units.push({
      seat,
      tokenIds: members.map((member) => member.id),
      zone,
      pos: token.pos,
      isDouble: members.length > 1,
    });
  }

  return units;
}

/**
 * True when every other token of the seat is already in the goal, which is the
 * only case where an inner-ring overshoot may loop (RULES-DECISIONS 7).
 */
export function isLastUnit(game: Game, unit: Unit): boolean {
  const player = game.players.find((candidate) => candidate.seat === unit.seat);
  if (player === undefined) return false;

  const members = new Set(unit.tokenIds);

  return player.tokens
    .filter((token) => !members.has(token.id))
    .every((token) => token.zone === "goal");
}
