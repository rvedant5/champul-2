import { describe, expect, it } from "vitest";
import type { EventBatch, PublicState } from "../../shared/room/protocol";
import type { GameEvent } from "../../shared/engine/events";
import { makePublicPlayer, makeState } from "./testKit";
import { describeBatch, describeEvent } from "./log";

const stateWithNames = (): PublicState =>
  makeState({
    players: [
      makePublicPlayer(0, { name: "Ann" }),
      makePublicPlayer(1, { name: "Ben" }),
      makePublicPlayer(2, { name: "Cal" }),
      makePublicPlayer(3, { name: "Dee" }),
    ],
  });

describe("describeEvent", () => {
  it("describes rolls, bonus rolls and wipes", () => {
    const s = stateWithNames();
    const roll = (value: number, wiped = false): GameEvent => ({
      type: "roll",
      seat: 0,
      roll: { shells: [false, false, false, false], up: value === 8 ? 0 : value, value, bonus: value === 4 || value === 8, seq: 1 },
      wiped,
    });
    expect(describeEvent(roll(3), s)).toBe("Ann rolled 3.");
    expect(describeEvent(roll(8), s)).toBe("Ann rolled 8 and gets an extra roll.");
    expect(describeEvent(roll(4), s)).toBe("Ann rolled 4 and gets an extra roll.");
    expect(describeEvent(roll(8, true), s)).toBe("Ann's three 8s were wiped.");
  });

  it("describes moves and goals for single and double", () => {
    const s = stateWithNames();
    expect(describeEvent({ type: "move", seat: 0, tokenIds: ["0-0"], from: { zone: "home", pos: 0 }, to: { zone: "outer", pos: 1, loop: false }, path: [[0, 2]] }, s)).toBe("Ann moved a Red slime.");
    expect(describeEvent({ type: "move", seat: 0, tokenIds: ["0-0", "0-1"], from: { zone: "outer", pos: 0 }, to: { zone: "outer", pos: 2, loop: false }, path: [[0, 2]] }, s)).toBe("Ann moved a Red double.");
    expect(describeEvent({ type: "goal", seat: 0, tokenIds: ["0-0"] }, s)).toBe("Ann's Red slime reached the goal.");
    expect(describeEvent({ type: "goal", seat: 0, tokenIds: ["0-0", "0-1"] }, s)).toBe("Ann's Red double reached the goal.");
  });

  it("describes captures", () => {
    const s = stateWithNames();
    expect(describeEvent({ type: "capture", seat: 0, victimIds: ["1-0"], victimSeats: [1] }, s)).toBe("Ann cut Ben's Blue slime!");
    expect(describeEvent({ type: "capture", seat: 0, victimIds: ["1-0", "1-1"], victimSeats: [1] }, s)).toBe("Ann cut Ben's 2 Blue slimes!");
  });

  it("describes discard, turn, merge, split, remove, finish, gameEnd", () => {
    const s = stateWithNames();
    expect(describeEvent({ type: "discard", seat: 0, values: [3] }, s)).toBe("Ann's unusable roll 3 was dropped.");
    expect(describeEvent({ type: "discard", seat: 0, values: [3, 1] }, s)).toBe("Ann's unusable rolls 3, 1 were dropped.");
    expect(describeEvent({ type: "turn", seat: 1 }, s)).toBe("It is Ben's turn.");
    expect(describeEvent({ type: "merge", seat: 0, tokenIds: ["0-0", "0-1"], unitId: "0-0+0-1" }, s)).toBe("Ann merged two slimes.");
    expect(describeEvent({ type: "split", seat: 0, tokenIds: ["0-0", "0-1"], auto: false }, s)).toBe("Ann split a double.");
    expect(describeEvent({ type: "split", seat: 0, tokenIds: ["0-0", "0-1"], auto: true }, s)).toBe("Ann's double split on a home square.");
    expect(describeEvent({ type: "remove", seat: 1 }, s)).toBe("Ben was removed from the match.");
    expect(describeEvent({ type: "finish", seat: 0, place: 1 }, s)).toBe("Ann finished 1st.");
    expect(describeEvent({ type: "finish", seat: 1, place: 2 }, s)).toBe("Ben finished 2nd.");
    expect(describeEvent({ type: "finish", seat: 2, place: 3 }, s)).toBe("Cal finished 3rd.");
    expect(describeEvent({ type: "finish", seat: 3, place: 4 }, s)).toBe("Dee finished 4th.");
    expect(describeEvent({ type: "gameEnd", places: [{ seat: 0, place: 1 }] }, s)).toBe("Game over.");
  });

  it("falls back to colour name when player name missing", () => {
    const s = makeState({ players: [makePublicPlayer(0, { name: "" }), makePublicPlayer(1, { name: "Ben" }), null, null] });
    expect(describeEvent({ type: "turn", seat: 0 }, s)).toBe("It is Red's turn.");
  });
});

describe("describeBatch", () => {
  it("returns [] for null and preserves order", () => {
    const s = stateWithNames();
    expect(describeBatch(null, s)).toEqual([]);
    const batch: EventBatch = {
      seq: 1,
      events: [
        { type: "roll", seat: 0, roll: { shells: [true, false, false, false], up: 1, value: 1, bonus: false, seq: 1 }, wiped: false },
        { type: "turn", seat: 1 },
      ],
    };
    expect(describeBatch(batch, s)).toEqual(["Ann rolled 1.", "It is Ben's turn."]);
  });
});

