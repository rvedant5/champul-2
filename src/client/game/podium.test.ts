import { describe, expect, it } from "vitest";
import type { Viewer } from "../../shared/room/protocol";
import { makePublicPlayer, makeState } from "./testKit";
import { hostChange, placeLabel, podiumRows, removePromptView } from "./podium";

const youHost: Viewer = { role: "player", seat: 0, name: "Red", session: "s", isHost: true };
const youOther: Viewer = { role: "player", seat: 1, name: "Blue", session: "t", isHost: false };

describe("podiumRows / placeLabel", () => {
  it("orders finished players by place and puts removed last", () => {
    const state = makeState({
      phase: "finished",
      players: [
        makePublicPlayer(0, { name: "Ann", place: 2 }),
        makePublicPlayer(1, { name: "Ben", place: 1 }),
        makePublicPlayer(2, { name: "", place: null, removed: true }),
        makePublicPlayer(3, { name: "Dee", place: 3 }),
      ],
      places: [{ seat: 1, place: 1 }, { seat: 0, place: 2 }, { seat: 3, place: 3 }],
    });
    expect(placeLabel(1)).toBe("1st");
    expect(placeLabel(4)).toBe("4th");
    expect(podiumRows(state).map((row) => ({ seat: row.seat, place: row.place, name: row.name, removed: row.removed }))).toEqual([
      { seat: 1, place: 1, name: "Ben", removed: false },
      { seat: 0, place: 2, name: "Ann", removed: false },
      { seat: 3, place: 3, name: "Dee", removed: false },
      { seat: 2, place: null, name: "Yellow", removed: true },
    ]);
  });

  it("handles a 2-player finish with fallback names", () => {
    const state = makeState({
      phase: "finished",
      players: [makePublicPlayer(0, { name: "", place: 1 }), makePublicPlayer(1, { name: "", place: 2 }), null, null],
      places: [{ seat: 0, place: 1 }, { seat: 1, place: 2 }],
    });
    expect(podiumRows(state).map((row) => row.name)).toEqual(["Red", "Blue"]);
  });
});

describe("removePromptView", () => {
  it("returns the prompt only for host during playing", () => {
    const state = makeState({ phase: "playing", removePrompt: 1, players: [makePublicPlayer(0), makePublicPlayer(1, { name: "Ben", away: true }), null, null] });
    expect(removePromptView(state, youHost)).toEqual({ seat: 1, name: "Ben", color: "blue" });
    expect(removePromptView(state, youOther)).toBeNull();
    expect(removePromptView({ ...state, phase: "finished" }, youHost)).toBeNull();
    expect(removePromptView({ ...state, removePrompt: null }, youHost)).toBeNull();
  });
});

describe("hostChange", () => {
  it("reports host succession only on real change", () => {
    const a = makeState({ hostSeat: 0, players: [makePublicPlayer(0, { name: "Ann" }), makePublicPlayer(1, { name: "Ben" }), null, null] });
    const b = makeState({ hostSeat: 1, players: [makePublicPlayer(0, { name: "Ann" }), makePublicPlayer(1, { name: "Ben" }), null, null] });
    expect(hostChange(null, b, false)).toBeNull();
    expect(hostChange(0, a, true)).toBeNull();
    expect(hostChange(0, b, true)).toBe("Ben is now the host.");
  });
});
