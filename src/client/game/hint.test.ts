import { describe, expect, it } from "vitest";
import type { Viewer } from "../../shared/room/protocol";
import { makeLegal, makeMove, makePublicPlayer, makeState } from "./testKit";
import { turnHint } from "./hint";

const viewer = (over: Partial<Viewer> = {}): Viewer => ({
  role: "player",
  seat: 0,
  name: "Ann",
  session: "s1",
  isHost: false,
  ...over,
});

describe("turnHint", () => {
  it("covers finished/lobby/spectator/not-your-turn", () => {
    expect(turnHint(makeState({ phase: "finished" }), viewer())).toBe("The match is over.");
    expect(turnHint(makeState({ phase: "lobby", turn: null }), viewer())).toBe("Waiting in the lobby.");
    expect(turnHint(makeState(), viewer({ role: "spectator", seat: null }))).toBe("You are spectating.");
    const state = makeState({ turn: 1, players: [makePublicPlayer(0), makePublicPlayer(1, { name: "Ben" }), null, null] });
    expect(turnHint(state, viewer())).toBe("Waiting for Ben...");
  });

  it("covers your turn branches", () => {
    const base = makeState({ turn: 0, players: [makePublicPlayer(0, { rollBank: [{ value: 2, bonus: false }] }), makePublicPlayer(1), null, null] });
    expect(turnHint({ ...base, legal: makeLegal({ mustMergeOrDecline: true }) }, viewer())).toBe("Merge your slimes or choose Keep apart.");
    expect(turnHint({ ...base, legal: makeLegal({ canRoll: true }) }, viewer())).toBe("Roll the shells.");

    const twoValues = makeLegal({
      moves: [
        makeMove({ bankIndex: 0, value: 2, tokenIds: ["0-0"], to: { zone: "outer", pos: 1, loop: false }, path: [[0, 0]] }),
        makeMove({ bankIndex: 1, value: 3, tokenIds: ["0-0"], to: { zone: "outer", pos: 2, loop: false }, path: [[0, 0]] }),
      ],
    });
    const two = { ...base, players: [makePublicPlayer(0, { rollBank: [{ value: 2, bonus: false }, { value: 3, bonus: false }] }), makePublicPlayer(1), null, null], legal: twoValues };
    expect(turnHint(two, viewer())).toBe("Tap a slime to move it.");

    const oneValue = makeLegal({ moves: [makeMove({ bankIndex: 0, value: 2, tokenIds: ["0-0"], to: { zone: "outer", pos: 1, loop: false }, path: [[0, 0]] })] });
    expect(turnHint({ ...base, legal: oneValue }, viewer())).toBe("Tap a slime to move it.");
    expect(turnHint({ ...base, legal: makeLegal({ moves: [] }) }, viewer())).toBe("No moves for these rolls.");
  });

  it("shows away tag when waiting for an away player", () => {
    const state = makeState({
      turn: 1,
      players: [makePublicPlayer(0), makePublicPlayer(1, { name: "Ben", away: true }), null, null],
    });
    expect(turnHint(state, viewer())).toBe("Waiting for Ben (away)...");
  });
});
