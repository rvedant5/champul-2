import { CONFIG } from "../config";
import type { Roll } from "../types";

/** Injected source of shell tosses: `true` = mouth up. */
export interface RandomBits {
  bit(): boolean;
}

/** Canonical roll value for a number of mouths up: 0 mouths up counts as 8. */
export function cowrieValue(mouthsUp: number): number {
  return mouthsUp === 0 ? 8 : mouthsUp;
}

/** Toss four shells and build the roll record. `seq` is the room's roll id. */
export function rollShells(source: RandomBits, seq: number): Roll {
  const shells: [boolean, boolean, boolean, boolean] = [
    source.bit(),
    source.bit(),
    source.bit(),
    source.bit(),
  ];
  const up = shells.filter(Boolean).length;
  const value = cowrieValue(up);
  const bonus = (CONFIG.BONUS_VALUES as readonly number[]).includes(value);

  return { shells, up, value, bonus, seq };
}
