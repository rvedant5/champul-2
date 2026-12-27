/** One place for every tunable number of the game. Nothing else lives here. */
export const CONFIG = {
  MAX_PLAYERS: 4,
  TOKENS_PER_PLAYER: 4,
  OPENING_ROLLS: 2,
  BONUS_VALUES: [4, 8],
  ROLL_VALUES: [1, 2, 3, 4, 8],
  SPECTATOR_MAX: 2,
  AWAY_AFTER_MS: 30000,
  REMOVE_PROMPT_AFTER_MS: 120000,
  ROOM_GRACE_MS: 60000,
  EMOJI_COUNT: 6,
  EMOJI_MIN_GAP_MS: 2000,
  EMOJI_BUBBLE_MS: 3000,
} as const;
