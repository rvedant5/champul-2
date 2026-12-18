import { describe, expect, it } from "vitest";
import type { EventBatch, PublicState, Viewer } from "../../shared/room/protocol";
import type { Seat } from "../../shared/types";
import { boardUnits } from "../board/units";
import { makeLegal, makeMove, makePublicPlayer, makeState, makeToken } from "./testKit";
import {
  autoSelectBankIndex,
  bankChips,
  captureMessage,
  destinationInfo,
  playSelectionStart,
  reduceCellTap,
  rollerFromBatch,
  selectableCells,
  type CellSelection,
} from "./play";

const me: Viewer = { role: "player", seat: 0, name: "A", session: "s", isHost: false };
const other: Viewer = { role: "player", seat: 1, name: "B", session: "t", isHost: false };
const spectator: Viewer = { role: "spectator", seat: null, name: "S", session: "u", isHost: false };
const batch = (events: EventBatch["events"]): EventBatch => ({ seq: 1, events });
const sel = (bankIndex: number | null, unit: string[] | null = null): CellSelection => ({ bankIndex, unit, cycle: 0 });

const oneMoveState = (): PublicState =>
  makeState({
    players: [makePublicPlayer(0, { rollBank: [{ value: 1, bonus: false }] }), makePublicPlayer(1)],
    legal: makeLegal({
      moves: [makeMove({ bankIndex: 0, tokenIds: ["0-0"], to: { zone: "outer", pos: 0 }, path: [{ zone: "outer", pos: 9 }, { zone: "outer", pos: 0 }] })],
    }),
  });

describe("bankChips", () => {
  it("maps the acting player's bank and disables chips when not your turn", () => {
    const state = makeState({
      players: [
        makePublicPlayer(0, { rollBank: [{ value: 2, bonus: false }, { value: 8, bonus: true }] }),
        makePublicPlayer(1),
      ],
      legal: makeLegal({ moves: [makeMove({ bankIndex: 0, value: 2 })] }),
    });

    expect(bankChips(state, me, 0).map((chip) => ({ value: chip.value, selectable: chip.selectable, selected: chip.selected }))).toEqual([
      { value: 2, selectable: true, selected: true },
      { value: 8, selectable: false, selected: false },
    ]);
    expect(bankChips(state, other, 0).every((chip) => !chip.selectable && !chip.selected)).toBe(true);
    expect(bankChips(state, spectator, 0).every((chip) => !chip.selectable)).toBe(true);
  });
});

describe("autoSelectBankIndex", () => {
  it("picks the lowest usable index and keeps a valid selection", () => {
    const legal = makeLegal({ moves: [makeMove({ bankIndex: 1, value: 3 }), makeMove({ bankIndex: 2, value: 4 })] });
    expect(autoSelectBankIndex(legal, [1, 3, 4], null)).toBe(1);
    expect(autoSelectBankIndex(legal, [1, 3, 4], 2)).toBe(2);
    expect(autoSelectBankIndex(legal, [1, 3, 4], 0)).toBe(1);
  });

  it("returns null when nothing is usable", () => {
    expect(autoSelectBankIndex(makeLegal({ canRoll: true }), [3], null)).toBe(null);
  });
});

describe("reduceCellTap", () => {
  it("selects a movable slime, then sends a move when its destination is tapped", () => {
    const state = oneMoveState();
    const units = boardUnits(state);
    const home = [2, 3] as const;

    const first = reduceCellTap(sel(null), home, state, me, units);
    expect(first.sel).toEqual({ bankIndex: 0, unit: ["0-0"], cycle: 0 });
    expect(first.send).toBeNull();

    const second = reduceCellTap(first.sel, [4, 2], state, me, units);
    expect(second.send).toEqual({ type: "move", bankIndex: 0, tokenIds: ["0-0"] });
    expect(second.ask).toBeNull();
  });

  it("moves immediately when a selected roll has one destination for that slime", () => {
    const state = oneMoveState();
    const units = boardUnits(state);
    const home = [2, 3] as const;
    const result = reduceCellTap(sel(0), home, state, me, units);
    expect(result.send).toEqual({ type: "move", bankIndex: 0, tokenIds: ["0-0"] });
  });

  it("moves immediately when no roll is selected but only one roll value fits", () => {
    const state = oneMoveState();
    const units = boardUnits(state);
    const home = [2, 3] as const;
    const result = reduceCellTap(sel(null), home, state, me, units);
    expect(result.send).toEqual({ type: "move", bankIndex: 0, tokenIds: ["0-0"] });
  });

  it("selects unit and exposes destinations when several roll values fit and no roll is chosen", () => {
    const state = makeState({
      players: [makePublicPlayer(0, { rollBank: [{ value: 1, bonus: false }, { value: 2, bonus: false }] }), makePublicPlayer(1)],
      legal: makeLegal({
        moves: [
          makeMove({ bankIndex: 0, tokenIds: ["0-0"], to: { zone: "outer", pos: 0 }, path: [{ zone: "outer", pos: 9 }, { zone: "outer", pos: 0 }] }),
          makeMove({ bankIndex: 1, tokenIds: ["0-0"], to: { zone: "outer", pos: 1 }, path: [{ zone: "outer", pos: 9 }, { zone: "outer", pos: 0 }, { zone: "outer", pos: 1 }] }),
        ],
      }),
    });
    const units = boardUnits(state);
    const home = [2, 3] as const;
    const first = reduceCellTap(sel(null), home, state, me, units);
    expect(first.send).toBeNull();
    expect(first.sel.unit).toEqual(["0-0"]);
    const dests = destinationInfo(state, null, ["0-0"]);
    expect(dests).toHaveLength(2);
    expect(dests.map((d) => d.rollValue).sort()).toEqual([1, 2]);
    // tap destination for value 2
    const second = reduceCellTap(first.sel, [4, 1], state, me, units);
    expect(second.send).toEqual({ type: "move", bankIndex: 1, tokenIds: ["0-0"] });
  });

  it("cycles a stack on the same cell, then moves the selected unit", () => {
    const state = makeState({
      tokens: [
        makeToken({ id: "0-0", seat: 0, zone: "outer", pos: 2 }),
        makeToken({ id: "0-1", seat: 0, zone: "outer", pos: 2 }),
        makeToken({ id: "0-2", seat: 0, zone: "outer", pos: 2, unitId: "0-double" }),
        makeToken({ id: "0-3", seat: 0, zone: "outer", pos: 2, unitId: "0-double" }),
      ],
      players: [makePublicPlayer(0, { rollBank: [{ value: 1, bonus: false }] }), makePublicPlayer(1)],
      legal: makeLegal({
        moves: [
          makeMove({ bankIndex: 0, tokenIds: ["0-0"], to: { zone: "outer", pos: 3 }, path: [{ zone: "outer", pos: 2 }, { zone: "outer", pos: 3 }] }),
          makeMove({ bankIndex: 0, tokenIds: ["0-2", "0-3"], to: { zone: "outer", pos: 3 }, path: [{ zone: "outer", pos: 2 }, { zone: "outer", pos: 3 }], isDouble: true }),
        ],
      }),
    });
    const units = boardUnits(state);
    const cell = [4, 0] as const;

    const first = reduceCellTap(sel(null), cell, state, me, units);
    expect(first.sel.unit).toEqual(["0-0"]);
    const cycled = reduceCellTap(first.sel, cell, state, me, units);
    expect(cycled.sel.unit).toEqual(["0-2", "0-3"]);
    expect(cycled.send).toBeNull();
    const moved = reduceCellTap(cycled.sel, [4, 1], state, me, units);
    expect(moved.send).toEqual({ type: "move", bankIndex: 0, tokenIds: ["0-2", "0-3"] });
  });

  it("opens capture chooser on a choice landing and completes the move", () => {
    const move = makeMove({
      bankIndex: 0,
      tokenIds: ["0-0"],
      to: { zone: "outer", pos: 5 },
      path: [{ zone: "outer", pos: 4 }, { zone: "outer", pos: 5 }],
      capture: { kind: "needs_choice", options: [1, 2] },
    });
    const state = makeState({
      players: [makePublicPlayer(0, { rollBank: [{ value: 1, bonus: false }] }), makePublicPlayer(1), makePublicPlayer(2)],
      tokens: [makeToken({ id: "0-0", seat: 0, zone: "outer", pos: 4 })],
      legal: makeLegal({ moves: [move] }),
    });
    const units = boardUnits(state);
    const first = reduceCellTap(sel(0), [4, 2], state, me, units);
    expect(first.send).toBeNull();
    expect(first.ask?.seats).toEqual([1, 2]);

    const chosen = first.ask ? captureMessage(first.ask, 2) : null;
    expect(chosen).toEqual({ type: "move", bankIndex: 0, tokenIds: ["0-0"], captureChoice: 2 });
  });

  it("clears selection on unrelated tap and ignores taps when not actionable", () => {
    const state = oneMoveState();
    const units = boardUnits(state);
    const selected = reduceCellTap(sel(0), [2, 3], state, me, units);
    expect(reduceCellTap(selected.sel, [0, 0], state, me, units).sel.unit).toBeNull();

    const waiting = makeState({ turn: 1, legal: makeLegal({ moves: [] }) });
    expect(reduceCellTap(sel(0), [2, 3], waiting, me, boardUnits(waiting))).toEqual({ sel: sel(0), send: null, ask: null, hint: null });
  });
});

describe("helpers", () => {
  it("reports selectable cells and destinations from legal moves", () => {
    const state = oneMoveState();
    expect(selectableCells(state, 0)).toEqual([[2, 3]]);
    expect(destinationInfo(state, 0, ["0-0"])).toEqual([{ cell: [4, 2], path: [[2, 3], [4, 2]], kind: "move", bankIndex: 0, rollValue: 1, bonus: false }]);
    expect(destinationInfo(state, 0, null)).toEqual([]);
  });

  it("finds the latest roller and resets selection", () => {
    expect(rollerFromBatch(batch([{ type: "turn_start", seat: 0 }, { type: "roll", seat: 1, die: [1, 1, 0, 0], value: 2, bonus: false }]))).toBe(1);
    expect(rollerFromBatch(null)).toBeNull();
    expect(playSelectionStart(2)).toEqual({ bankIndex: 2, unit: null, cycle: 0 });
  });
});
