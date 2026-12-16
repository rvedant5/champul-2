import { describe, expect, it } from "vitest";
import type { EventBatch } from "../../shared/room/protocol";
import { makeLegal, makeMove, makePublicPlayer, makeState } from "./testKit";
import { autoSelectBankIndex, bankChips, rollerFromBatch } from "./play";

const batch = (events: EventBatch["events"]): EventBatch => ({ seq: 1, events });
const viewer = { role: "player" as const, seat: 0 as const, name: "A", session: "s", isHost: false };

describe("rollerFromBatch", () => {
  it("returns null for null/empty/no-roll batches", () => {
    expect(rollerFromBatch(null)).toBeNull();
    expect(rollerFromBatch(batch([]))).toBeNull();
    expect(rollerFromBatch(batch([{ type: "turn", seat: 1 }]))).toBeNull();
  });
  it("returns the latest roll seat", () => {
    expect(
      rollerFromBatch(
        batch([
          { type: "roll", seat: 2, roll: { shells: [true, true, true, true], up: 4, value: 4, bonus: true, seq: 1 }, wiped: false },
          { type: "turn", seat: 3 },
        ]),
      ),
    ).toBe(2);
  });
});

describe("bankChips", () => {
  it("maps bank with selectable/selected/bonus flags", () => {
    const legal = makeLegal({ moves: [makeMove({ bankIndex: 0, tokenIds: ["0-0"], to: { zone: "outer", pos: 1, loop: false }, path: [[0, 0]] })] });
    const state = makeState({
      turn: 0,
      legal,
      players: [makePublicPlayer(0, { rollBank: [{ value: 4, bonus: true }, { value: 2, bonus: false }] }), makePublicPlayer(1), null, null],
    });
    expect(bankChips(state, viewer, 0)).toEqual([
      { index: 0, value: 4, bonus: true, selectable: true, selected: true },
      { index: 1, value: 2, bonus: false, selectable: false, selected: false },
    ]);
  });
  it("returns empty when not playing or viewer not turn player", () => {
    const state = makeState({ phase: "lobby", turn: null });
    expect(bankChips(state, viewer, null)).toEqual([]);
    const playing = makeState({ turn: 1, players: [makePublicPlayer(0), makePublicPlayer(1, { rollBank: [{ value: 1, bonus: false }] }), null, null], legal: makeLegal() });
    expect(bankChips(playing, viewer, 0)[0]?.selectable).toBe(false);
  });
});

describe("autoSelectBankIndex", () => {
  it("keeps current if still usable, else auto picks single usable value", () => {
    const legal = makeLegal({ moves: [makeMove({ bankIndex: 1, tokenIds: ["0-0"], to: { zone: "outer", pos: 1, loop: false }, path: [[0, 0]] })] });
    expect(autoSelectBankIndex(legal, [1, 2], 1)).toBe(1);
    expect(autoSelectBankIndex(legal, [1, 2], 0)).toBe(1);
    expect(autoSelectBankIndex(makeLegal({ moves: [] }), [1, 2], 0)).toBeNull();
  });
});
