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
      moves: [makeMove({ bankIndex: 0, tokenIds: ["0-0"], to: { zone: "outer", pos: 1, loop: false }, path: [[0, 2], [0, 1]] })],
    }),
  });

describe("rollerFromBatch / bankChips / autoSelectBankIndex", () => {
  it("reads the latest roller only", () => {
    expect(rollerFromBatch(null)).toBeNull();
    expect(rollerFromBatch(batch([]))).toBeNull();
    expect(
      rollerFromBatch(
        batch([
          { type: "roll", seat: 2 as Seat, roll: { shells: [true, true, true, true], up: 4, value: 4, bonus: true, seq: 1 }, wiped: false },
          { type: "turn", seat: 3 as Seat },
        ]),
      ),
    ).toBe(2);
  });

  it("maps bank chips for the turn viewer only", () => {
    const state = oneMoveState();
    expect(bankChips(state, me, 0)).toEqual([
      { index: 0, value: 1, bonus: false, selectable: true, selected: true },
    ]);
    expect(bankChips(state, other, 0)[0]?.selectable).toBe(false);
    expect(bankChips(state, spectator, 0)[0]?.selectable).toBe(false);
  });

  it("keeps a still-usable roll and auto-picks a single usable value", () => {
    expect(autoSelectBankIndex(makeLegal({ moves: [makeMove({ bankIndex: 1, tokenIds: ["0-0"], to: { zone: "outer", pos: 1, loop: false } })] }), [1, 3], 1)).toBe(1);
    expect(autoSelectBankIndex(makeLegal({ moves: [makeMove({ bankIndex: 1, tokenIds: ["0-0"], to: { zone: "outer", pos: 1, loop: false } })] }), [1, 3], null)).toBe(1);
    expect(autoSelectBankIndex(makeLegal(), [1], null)).toBeNull();
  });
});

describe("selectableCells", () => {
  it("returns source squares of movable units only", () => {
    const state = oneMoveState();
    expect(selectableCells(state, null)).toEqual([]);
    expect(selectableCells(state, 0)).toEqual([[0, 2]]);
  });
});

describe("reduceCellTap", () => {
  it("shows a hint and sends nothing without a chosen roll", () => {
    const state = oneMoveState();
    const result = reduceCellTap(playSelectionStart(null), [0, 2], state, me, boardUnits(state));
    expect(result.hint).toBe("Choose a roll first.");
    expect(result.send).toBeNull();
  });

  it("selects the single on the first tap of a movable square", () => {
    const state = oneMoveState();
    const result = reduceCellTap(sel(0), [0, 2], state, me, boardUnits(state));
    expect(result.sel.unit).toEqual(["0-0"]);
    expect(result.send).toBeNull();
  });

  it("clears on a tap of a non-movable square", () => {
    const state = oneMoveState();
    const result = reduceCellTap(sel(0, ["0-0"]), [4, 4], state, me, boardUnits(state));
    expect(result.sel.unit).toBeNull();
    expect(result.send).toBeNull();
  });

  it("sends the selected move when a destination square is tapped", () => {
    const state = oneMoveState();
    const result = reduceCellTap(sel(0, ["0-0"]), [0, 1], state, me, boardUnits(state));
    expect(result.send).toEqual({ type: "move", bankIndex: 0, tokenIds: ["0-0"] });
    expect(result.sel.unit).toBeNull();
  });

  it("confirms by second tap only when the unit has exactly one destination", () => {
    const state = oneMoveState();
    expect(reduceCellTap(sel(0, ["0-0"]), [0, 2], state, me, boardUnits(state)).send).toEqual({ type: "move", bankIndex: 0, tokenIds: ["0-0"] });
    const two = makeState({
      players: [makePublicPlayer(0, { rollBank: [{ value: 1, bonus: false }] }), makePublicPlayer(1)],
      legal: makeLegal({
        moves: [
          makeMove({ bankIndex: 0, tokenIds: ["0-0"], to: { zone: "outer", pos: 1, loop: false }, path: [[0, 2], [0, 1]] }),
          makeMove({ bankIndex: 0, tokenIds: ["0-0"], to: { zone: "outer", pos: 2, loop: false }, path: [[0, 2], [0, 1], [0, 0]] }),
        ],
      }),
    });
    expect(reduceCellTap(sel(0, ["0-0"]), [0, 2], two, me, boardUnits(two)).send).toBeNull();
  });

  it("cycles single/double on the same square", () => {
    const state = makeState({
      tokens: [makeToken(0, 0, "outer", 5), makeToken(0, 1, "outer", 5, "u"), makeToken(0, 2, "outer", 5, "u")],
      legal: makeLegal({
        moves: [
          makeMove({ bankIndex: 0, tokenIds: ["0-0"], to: { zone: "outer", pos: 6, loop: false }, path: [[3, 0], [4, 0]] }),
          makeMove({ bankIndex: 0, tokenIds: ["0-1", "0-2"], to: { zone: "outer", pos: 6, loop: false }, path: [[3, 0], [4, 0]] }),
        ],
      }),
    });
    const units = boardUnits(state);
    const first = reduceCellTap(sel(0), [3, 0], state, me, units);
    expect(first.sel.unit).toEqual(["0-0"]);
    const second = reduceCellTap(first.sel, [3, 0], state, me, units);
    expect(second.sel.unit).toEqual(["0-1", "0-2"]);
    expect(second.send).toBeNull();
    const third = reduceCellTap(second.sel, [3, 0], state, me, units);
    expect(third.sel.unit).toEqual(["0-0"]);
  });

  it("asks for a capture choice and sends only after a seat is chosen", () => {
    const state = makeState({
      tokens: [makeToken(0, 0, "outer", 5), makeToken(1, 0, "outer", 6), makeToken(2, 0, "outer", 6)],
      legal: makeLegal({
        moves: [makeMove({
          bankIndex: 0,
          tokenIds: ["0-0"],
          to: { zone: "outer", pos: 6, loop: false },
          path: [[3, 0], [4, 0]],
          capture: { kind: "needs_choice", seats: [1, 2] },
        })],
      }),
    });
    const result = reduceCellTap(sel(0, ["0-0"]), [4, 0], state, me, boardUnits(state));
    expect(result.send).toBeNull();
    expect(result.ask?.seats).toEqual([1, 2]);
    const chosen = result.ask !== null ? captureMessage(result.ask, 2) : null;
    expect(chosen).toEqual({ type: "move", bankIndex: 0, tokenIds: ["0-0"], captureSeat: 2 });
  });

  it("never sends for a spectator or a player whose turn it is not", () => {
    const state = oneMoveState();
    const units = boardUnits(state);
    expect(reduceCellTap(sel(0, ["0-0"]), [0, 1], state, spectator, units).send).toBeNull();
    expect(reduceCellTap(sel(0, ["0-0"]), [0, 1], state, other, units).send).toBeNull();
  });
});

describe("destinationInfo", () => {
  it("labels move/capture/goal/choice straight from legal moves", () => {
    const state = makeState({
      legal: makeLegal({
        moves: [
          makeMove({ bankIndex: 0, tokenIds: ["0-0"], to: { zone: "outer", pos: 1, loop: false }, path: [[0, 2], [0, 1]] }),
          makeMove({ bankIndex: 0, tokenIds: ["0-1"], to: { zone: "outer", pos: 2, loop: false }, path: [[0, 2], [0, 1], [0, 0]], capture: { kind: "captured", victimIds: ["1-0"] } }),
          makeMove({ bankIndex: 0, tokenIds: ["0-2"], to: { zone: "goal", pos: 0, loop: false }, path: [[0, 2], [1, 2]], entersGoal: true }),
          makeMove({ bankIndex: 0, tokenIds: ["0-3"], to: { zone: "outer", pos: 3, loop: false }, path: [[0, 2], [1, 0]], capture: { kind: "needs_choice", seats: [1, 2] } }),
        ],
      }),
    });
    expect(destinationInfo(state, 0, ["0-0"]).map((d) => d.kind)).toEqual(["move"]);
    expect(destinationInfo(state, 0, ["0-1"]).map((d) => d.kind)).toEqual(["capture"]);
    expect(destinationInfo(state, 0, ["0-2"]).map((d) => d.kind)).toEqual(["goal"]);
    expect(destinationInfo(state, 0, ["0-3"]).map((d) => d.kind)).toEqual(["choice"]);
  });

  it("uses a double's given path without applying rules in the client", () => {
    const state = makeState({
      legal: makeLegal({
        moves: [makeMove({ bankIndex: 0, tokenIds: ["0-1", "0-2"], to: { zone: "outer", pos: 7, loop: false }, path: [[0, 2], [0, 1], [0, 0]] })],
      }),
    });
    const info = destinationInfo(state, 0, ["0-1", "0-2"]);
    expect(info[0]?.path).toEqual([[0, 2], [0, 1], [0, 0]]);
    expect(info[0]?.cell).toEqual([0, 0]);
  });
});
