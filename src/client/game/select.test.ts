import { describe, expect, it } from "vitest";
import { HOME_OUTER_INDEX, outerCoord } from "../../shared/board";
import { makeLegal, makeMove, makePublicPlayer, makeState } from "./testKit";
import {
  bankIsSelectable,
  highlightCells,
  legalForViewer,
  mergePairs,
  mergeRequired,
  moveForToken,
  pickBankIndex,
  rollButtonVisible,
  rollDisabled,
  selectedMoves,
  splitPairs,
  statusFor,
  tokenIsSelectable,
} from "./select";

describe("select helpers", () => {
  it("hides the Roll control from spectators but not players", () => {
    expect(rollButtonVisible("player")).toBe(true);
    expect(rollButtonVisible("spectator")).toBe(false);
  });

  it("rollDisabled follows phase/turn/legal.canRoll", () => {
    const legal = makeLegal({ canRoll: true });
    const state = makeState({ legal });
    expect(rollDisabled(state, 0)).toBe(false);
    expect(rollDisabled(state, 1)).toBe(true);
    expect(rollDisabled({ ...state, turn: 1 }, 0)).toBe(true);
    expect(rollDisabled({ ...state, phase: "lobby" }, 0)).toBe(true);
    expect(rollDisabled({ ...state, legal: makeLegal({ canRoll: false }) }, 0)).toBe(true);
  });

  it("selects moves by bank index and resolves token targets", () => {
    const home = outerCoord(HOME_OUTER_INDEX[0]);
    const moves = [
      makeMove({ bankIndex: 0, value: 1, tokenIds: ["0-0"], to: { zone: "outer", pos: 1, loop: false }, path: [home, [3, 1]] }),
      makeMove({ bankIndex: 1, value: 2, tokenIds: ["0-1"], to: { zone: "outer", pos: 2, loop: false }, path: [home, [4, 1], [3, 1]] }),
    ];
    const state = makeState({ legal: makeLegal({ moves }) });

    expect(selectedMoves(state, 0).map((m) => m.tokenIds)).toEqual([["0-0"]]);
    expect(moveForToken(state, 0, "0-0")?.to.zone).toBe("outer");
    expect(moveForToken(state, 0, "0-1")).toBeNull();
    expect(moveForToken(state, null, "0-0")).toBeNull();
  });

  it("computes selectable banks, tokens and highlight cells from selected move", () => {
    const moves = [
      makeMove({ bankIndex: 0, tokenIds: ["0-0"], to: { zone: "outer", pos: 1, loop: false }, path: [[4, 2], [3, 1]] }),
      makeMove({ bankIndex: 0, tokenIds: ["0-1"], to: { zone: "outer", pos: 1, loop: false }, path: [[4, 2], [3, 1]] }),
      makeMove({ bankIndex: 2, tokenIds: ["0-2"], to: { zone: "outer", pos: 3, loop: false }, path: [[4, 2], [4, 1]] }),
    ];
    const state = makeState({ legal: makeLegal({ moves }) });

    expect(bankIsSelectable(state, 0)).toBe(true);
    expect(bankIsSelectable(state, 1)).toBe(false);
    expect(bankIsSelectable(state, 2)).toBe(true);
    expect(tokenIsSelectable(state, 0, "0-0")).toBe(true);
    expect(tokenIsSelectable(state, 0, "0-2")).toBe(false);
    expect(highlightCells(state, 0)).toEqual([[3, 1]]);
    expect(highlightCells(state, 2)).toEqual([[4, 1]]);
    expect(highlightCells(state, null)).toEqual([]);
  });

  it("pickBankIndex toggles and ignores unselectable indices", () => {
    const legal = makeLegal({ moves: [makeMove({ bankIndex: 1, tokenIds: ["0-0"], to: { zone: "outer", pos: 1, loop: false }, path: [[4, 2]] })] });
    expect(pickBankIndex(null, 1, legal)).toBe(1);
    expect(pickBankIndex(1, 1, legal)).toBeNull();
    expect(pickBankIndex(1, 0, legal)).toBe(1);
    expect(pickBankIndex(null, 0, legal)).toBeNull();
    expect(pickBankIndex(1, 1, makeLegal({ moves: legal.moves, mustMergeOrDecline: true }))).toBe(1);
  });

  it("exposes merge/split pairs and mergeRequired from legal view", () => {
    const state = makeState({ legal: makeLegal({ mergePairs: [["0-0", "0-1"]], splitPairs: [["0-2", "0-3"]], mustMergeOrDecline: true }) });
    expect(mergePairs(state)).toEqual([["0-0", "0-1"]]);
    expect(splitPairs(state)).toEqual([["0-2", "0-3"]]);
    expect(mergeRequired(state)).toBe(true);
    expect(mergeRequired(makeState({ legal: null }))).toBe(false);
  });

  it("reports status for turn, waiting and finished", () => {
    expect(statusFor(makeState({ turn: 0 }), 0)).toEqual({ text: "Your turn", kind: "turn" });
    expect(statusFor(makeState({ turn: 1, players: [makePublicPlayer(0), makePublicPlayer(1, { name: "Blue" }), null, null] }), 0)).toEqual({ text: "Blue's turn", kind: "wait" });
    expect(statusFor(makeState({ phase: "finished", turn: null, places: [{ seat: 1, place: 1 }], players: [makePublicPlayer(0), makePublicPlayer(1, { name: "Blue" }), null, null] }), 0)).toEqual({ text: "Blue wins", kind: "done" });
    expect(statusFor(makeState({ phase: "lobby", turn: null }), null)).toEqual({ text: "Waiting in lobby", kind: "wait" });
  });

  it("legalForViewer returns legal only for active local seat", () => {
    const legal = makeLegal({ canRoll: true });
    const state = makeState({ legal, turn: 0 });
    expect(legalForViewer(state, 0)).toBe(legal);
    expect(legalForViewer(state, 1)).toBeNull();
    expect(legalForViewer({ ...state, turn: 1 }, 0)).toBeNull();
    expect(legalForViewer({ ...state, phase: "lobby" }, 0)).toBeNull();
  });
});
