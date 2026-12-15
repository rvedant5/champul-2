import { describe, expect, it } from "vitest";
import { HOME_OUTER_INDEX } from "../../shared/board";
import type { PublicPlayer, PublicState } from "../../shared/room/protocol";
import type { Seat } from "../../shared/types";
import { previewState } from "./lobbyPreview";

const player = (seat: Seat, removed = false): PublicPlayer => ({
  seat,
  name: `P${seat}`,
  away: false,
  unlockedGate: false,
  rollBank: [],
  pendingRolls: 0,
  place: null,
  removed,
});

const base = (phase: PublicState["phase"], players: Array<PublicPlayer | null>): PublicState => ({
  code: "ABCD",
  phase,
  players,
  spectators: [],
  tokens: [],
  landedThisTurn: [],
  turn: null,
  hostSeat: 0,
  lastRoll: null,
  places: [],
  removePrompt: null,
  legal: null,
});

describe("lobby preview", () => {
  it("gives each seated player four home tokens in the lobby", () => {
    const result = previewState(base("lobby", [player(0), null, player(2), player(3, true)]));
    expect(result.tokens).toHaveLength(8);
    expect(result.tokens.filter((token) => token.seat === 0).map((token) => token.id)).toEqual(["0-0", "0-1", "0-2", "0-3"]);
    expect(result.tokens.every((token) => token.zone === "home")).toBe(true);
    expect(result.tokens[0].pos).toBe(HOME_OUTER_INDEX[0]);
    expect(result.tokens.every((token) => token.seat !== 3)).toBe(true);
    expect(result.players).toHaveLength(4);
  });

  it("leaves non-lobby states untouched", () => {
    const state = base("playing", [player(0), player(1), null, null]);
    expect(previewState(state)).toBe(state);
    expect(previewState(base("finished", [])).tokens).toEqual([]);
  });
});
