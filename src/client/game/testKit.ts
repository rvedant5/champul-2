import type { BankEntry, Game, Player, Seat, Token, Zone } from "../../shared/types";
import type { LegalMove } from "../../shared/engine/moves";
import type { LegalView, PublicPlayer, PublicState } from "../../shared/room/protocol";

export const makeToken = (
  seat: Seat,
  index: number,
  zone: Zone,
  pos: number,
  unitId: string | null = null,
): Token => ({ id: `${seat}-${index}`, seat, zone, pos, unitId });

export const makePublicPlayer = (seat: Seat, over: Partial<PublicPlayer> = {}): PublicPlayer => ({
  seat,
  name: `P${seat}`,
  away: false,
  unlockedGate: false,
  rollBank: [],
  pendingRolls: 0,
  place: null,
  removed: false,
  ...over,
});

export const makeState = (over: Partial<PublicState> = {}): PublicState => ({
  code: "ABCD",
  phase: "playing",
  players: [makePublicPlayer(0), makePublicPlayer(1), null, null],
  spectators: [],
  tokens: [0, 1, 2, 3].map((i) => makeToken(0, i, "home", 0)) as Token[],
  landedThisTurn: [],
  turn: 0,
  hostSeat: 0,
  lastRoll: null,
  places: [],
  removePrompt: null,
  legal: null,
  ...over,
});

export const makeMove = (over: Partial<LegalMove> & Pick<LegalMove, "bankIndex" | "tokenIds" | "to">): LegalMove => ({
  value: 1,
  from: { zone: "home", pos: 0 },
  path: [[4, 2]],
  capture: { kind: "none" },
  entersGoal: false,
  ...over,
});

export const makeLegal = (over: Partial<LegalView> = {}): LegalView => ({
  canRoll: false,
  moves: [],
  mergePairs: [],
  splitPairs: [],
  mustMergeOrDecline: false,
  ...over,
});
