import { describe, expect, it } from "vitest";
import { SEAT_COLOR_KEYS, SEAT_NAMES } from "../../shared/board";
import { CONFIG } from "../../shared/config";
import type { PublicPlayer, PublicState, Viewer } from "../../shared/room/protocol";
import type { Seat } from "../../shared/types";
import {
  canRemove,
  canStart,
  emojiCooldownLeft,
  nextBubbleDelay,
  pruneBubbles,
  seatCards,
  startHint,
  type Bubble,
} from "./lobby";

const host: Viewer = { role: "player", seat: 0, name: "Rv", session: "s", isHost: true };
const guest: Viewer = { ...host, seat: 1, name: "Ann", isHost: false };

function player(seat: Seat, over: Partial<PublicPlayer> = {}): PublicPlayer {
  return {
    seat,
    name: SEAT_NAMES[seat],
    away: false,
    unlockedGate: false,
    rollBank: [],
    pendingRolls: 0,
    place: null,
    removed: false,
    ...over,
  };
}

function state(players: Array<PublicPlayer | null>, over: Partial<PublicState> = {}): PublicState {
  return {
    code: "ABCD",
    phase: "lobby",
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
    ...over,
  };
}

const bubble = (id: number, at: number, seat: Seat = 0): Bubble => ({ id, seat, emoji: id % 6, at });

describe("lobby view model", () => {
  it("allows only the host to start with at least two players in the lobby", () => {
    expect(canStart(state([player(0)]), host)).toBe(false);
    expect(canStart(state([player(0), player(1)]), host)).toBe(true);
    expect(canStart(state([player(0), player(1)]), guest)).toBe(false);
    expect(canStart(state([player(0), player(1)], { phase: "playing" }), host)).toBe(false);
    expect(canStart(state([player(0), player(1), null, player(3, { removed: true })]), host)).toBe(true);
  });

  it("returns the exact lobby hints", () => {
    expect(startHint(state([player(0)]), host)).toBe("Need at least 2 players.");
    expect(startHint(state([player(0), player(1)]), host)).toBe("");
    expect(startHint(state([player(0), player(1)]), guest)).toBe("Waiting for the host to start the match...");
  });

  it("builds four seat cards from shared seat order and colours", () => {
    const cards = seatCards(state([player(0, { away: true }), null, player(2, { place: 1 }), player(3, { removed: true })]), host);
    expect(cards.map((card) => card.seat)).toEqual([0, 1, 2, 3]);
    expect(cards.map((card) => card.colorKey)).toEqual([...SEAT_COLOR_KEYS]);
    expect(cards[0]).toMatchObject({ isYou: true, isHost: true, away: true, empty: false });
    expect(cards[1]).toMatchObject({ name: "Waiting for a player", empty: true });
    expect(cards[2].place).toBe(1);
    expect(cards[3].removed).toBe(true);
  });

  it("offers Remove only for an away seat that is not the viewer", () => {
    const away = player(1, { away: true });
    expect(canRemove(state([player(0), away]), host, 1)).toBe(true);
    expect(canRemove(state([player(0, { away: true }), player(1)]), host, 0)).toBe(false);
    expect(canRemove(state([player(0), player(1)]), host, 1)).toBe(false);
    expect(canRemove(state([player(0), away]), guest, 1)).toBe(false);
    expect(canRemove(state([player(0), away], { phase: "playing" }), host, 1)).toBe(false);
    expect(canRemove(state([player(0), away, player(2, { away: true, removed: true })]), host, 2)).toBe(false);
  });

  it("expires bubbles exactly at the TTL and keeps their order", () => {
    const list = [bubble(1, 1000), bubble(2, 1500), bubble(3, 2000)];
    expect(pruneBubbles(list, 2500, 500)).toEqual([]);
    expect(pruneBubbles(list, 2500, 600)).toEqual([bubble(3, 2000)]);
    expect(pruneBubbles(list, 4000, 3000)).toEqual([bubble(2, 1500), bubble(3, 2000)]);
    expect(pruneBubbles(list, 0, 3000)).toEqual(list);
  });

  it("finds the delay until the earliest live bubble expires", () => {
    const list = [bubble(1, 1000), bubble(2, 1500), bubble(3, 2000)];
    expect(nextBubbleDelay(list, 0, 500)).toBe(1500);
    expect(nextBubbleDelay(list, 2400, 500)).toBe(100);
    expect(nextBubbleDelay(list, 2500, 500)).toBeNull();
    expect(nextBubbleDelay([], 2500, 500)).toBeNull();
  });

  it("counts down the emoji cooldown from CONFIG", () => {
    const gap = CONFIG.EMOJI_MIN_GAP_MS;
    expect(emojiCooldownLeft(null, 5000)).toBe(0);
    expect(emojiCooldownLeft(1000, 1000)).toBe(gap);
    expect(emojiCooldownLeft(1000, 1000 + gap - 1)).toBe(1);
    expect(emojiCooldownLeft(1000, 1000 + gap)).toBe(0);
    expect(emojiCooldownLeft(1000, 2000 + gap)).toBe(0);
  });
});
