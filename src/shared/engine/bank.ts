import { CONFIG } from "../config";
import type { BankEntry, Player, Roll } from "../types";

/** The slice of a player the roll bank needs; every other field is passed through. */
export type BankPlayer = Pick<Player, "pendingRolls" | "rollBank" | "bonusStreak">;

export type ApplyRollResult<T extends BankPlayer> =
  | { ok: true; player: T; wiped?: boolean }
  | { ok: false; error: string };

export type SpendRollResult<T extends BankPlayer> =
  | { ok: true; player: T; value: number }
  | { ok: false; error: string };

const clearMarks = (entries: readonly BankEntry[]): BankEntry[] =>
  entries.map((entry) => (entry.streakMark ? { ...entry, streakMark: false } : entry));

/** Value of the current bonus streak, read from the newest streak-marked entry. */
const streakValue = (entries: readonly BankEntry[]): number | null => {
  for (let index = entries.length - 1; index >= 0; index -= 1) {
    const entry = entries[index];
    if (entry.streakMark) return entry.value;
  }
  return null;
};

/** Give a player the opening rolls of a first turn. */
export function grantOpeningRolls<T extends BankPlayer>(player: T): T {
  return { ...player, pendingRolls: CONFIG.OPENING_ROLLS };
}

/**
 * Apply one rolled roll: consume a pending roll, bank the value, grant the bonus
 * reroll, track the same-value streak and wipe a third matching unspent bonus.
 */
export function applyRoll<T extends BankPlayer>(player: T, roll: Roll): ApplyRollResult<T> {
  if (player.pendingRolls < 1) {
    return { ok: false, error: "No pending roll left to apply." };
  }

  let pendingRolls = player.pendingRolls - 1;
  let entries = player.rollBank.slice();
  let bonusStreak = player.bonusStreak;

  if (!roll.bonus) {
    entries = clearMarks(entries);
    entries.push({ value: roll.value, streakMark: false });
    return { ok: true, player: { ...player, pendingRolls, rollBank: entries, bonusStreak: 0 } };
  }

  pendingRolls += 1;

  const continuesStreak = bonusStreak > 0 && streakValue(entries) === roll.value;
  if (!continuesStreak) {
    entries = clearMarks(entries);
    bonusStreak = 0;
  }

  bonusStreak += 1;
  entries.push({ value: roll.value, streakMark: true });

  if (bonusStreak < 3) {
    return { ok: true, player: { ...player, pendingRolls, rollBank: entries, bonusStreak } };
  }

  let removed = 0;
  for (let index = entries.length - 1; index >= 0 && removed < 3; index -= 1) {
    if (entries[index].streakMark) {
      entries.splice(index, 1);
      removed += 1;
    }
  }

  if (pendingRolls === 0) {
    pendingRolls = 1;
  }

  return {
    ok: true,
    wiped: true,
    player: { ...player, pendingRolls, rollBank: clearMarks(entries), bonusStreak: 0 },
  };
}

/** Remove one banked roll (a move spends it) and break the bonus streak. */
export function spendRoll<T extends BankPlayer>(player: T, bankIndex: number): SpendRollResult<T> {
  if (!Number.isInteger(bankIndex) || bankIndex < 0 || bankIndex >= player.rollBank.length) {
    return { ok: false, error: `No banked roll at index ${bankIndex}.` };
  }

  const value = player.rollBank[bankIndex].value;
  const entries = clearMarks(player.rollBank.filter((_, index) => index !== bankIndex));

  return {
    ok: true,
    value,
    player: { ...player, rollBank: entries, bonusStreak: 0 },
  };
}
