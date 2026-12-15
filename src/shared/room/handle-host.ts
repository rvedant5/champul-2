import { CONFIG } from "../config";
import type { GameEvent } from "../engine/events";
import { removePlayer } from "../engine/game";
import { rematch } from "../engine/rematch";
import { removeFromGame } from "../engine/remove";
import type { Seat } from "../types";
import { recordBatch } from "./batch";
import { syncPresence } from "./membership";
import type { Member, RoomState } from "./model";
import type { HandleContext, HandleResult } from "./result";

const refuse = (room: RoomState, message: string, broadcast = false): HandleResult => ({
  room,
  error: { message },
  broadcast,
  emoji: null,
});

const accept = (touched: RoomState, game: RoomState["game"], events: GameEvent[], now: number): HandleResult => ({
  room: syncPresence(recordBatch({ ...touched, game }, events), now),
  error: null,
  broadcast: true,
  emoji: null,
});

const isPresent = (member: Member, now: number): boolean =>
  member.connected && now - member.lastSeenAt < CONFIG.AWAY_AFTER_MS;

const isAway = (member: Member, now: number): boolean => !isPresent(member, now) || member.awayAt !== null;

const hostOnly = (room: RoomState, member: Member, text: string, touched: RoomState, endedAway: boolean): HandleResult | null => {
  if (member.role === "player" && member.connected && member.seat !== null && member.seat === room.game.host) {
    return null;
  }
  return refuse(touched, text, endedAway);
};

export function handleRemove(room: RoomState, member: Member, targetSeat: Seat, touched: RoomState, ctx: HandleContext, endedAway: boolean): HandleResult {
  const denied = hostOnly(room, member, "Only the host can remove a player.", touched, endedAway);
  if (denied !== null) return denied;

  if (targetSeat === member.seat) return refuse(touched, "You cannot remove yourself.", endedAway);

  const target = touched.members.find((candidate) => candidate.role === "player" && candidate.seat === targetSeat);
  if (target === undefined) return refuse(touched, "Only an away player can be removed.", endedAway);
  if (!isAway(target, ctx.now)) return refuse(touched, "Only an away player can be removed.", endedAway);

  if (room.game.phase === "finished") return refuse(touched, "The game is not in progress.", endedAway);

  const withoutTarget = { ...touched, members: touched.members.filter((candidate) => candidate.session !== target.session) };

  if (room.game.phase === "lobby") {
    const removed = removePlayer(withoutTarget.game, targetSeat);
    if (!removed.ok) return refuse(touched, removed.error, endedAway);
    return accept(withoutTarget, removed.game, [{ type: "remove", seat: targetSeat }], ctx.now);
  }

  const since = Math.max(target.awayAt ?? -Infinity, target.waitUntil ?? -Infinity);
  if (!Number.isFinite(since) || ctx.now - since < CONFIG.REMOVE_PROMPT_AFTER_MS) {
    return refuse(touched, "That player has not been away long enough.", endedAway);
  }

  const result = removeFromGame(withoutTarget.game, targetSeat);
  return accept(withoutTarget, result.game, result.events, ctx.now);
}

export function handleWaitMore(room: RoomState, member: Member, targetSeat: Seat, touched: RoomState, ctx: HandleContext, endedAway: boolean): HandleResult {
  const denied = hostOnly(room, member, "Only the host can keep waiting for a player.", touched, endedAway);
  if (denied !== null) return denied;

  if (room.game.phase !== "playing") return refuse(touched, "The game is not in progress.", endedAway);

  const target = touched.members.find((candidate) => candidate.role === "player" && candidate.seat === targetSeat);
  if (target === undefined || !isAway(target, ctx.now)) {
    return refuse(touched, "Only an away player can be removed.", endedAway);
  }

  const members = touched.members.map((candidate) =>
    candidate.session === target.session ? { ...candidate, waitUntil: ctx.now } : candidate,
  );
  return { room: syncPresence({ ...touched, members }, ctx.now), error: null, broadcast: true, emoji: null };
}

export function handleRematch(room: RoomState, member: Member, touched: RoomState, ctx: HandleContext, endedAway: boolean): HandleResult {
  const denied = hostOnly(room, member, "Only the host can start a rematch.", touched, endedAway);
  if (denied !== null) return denied;

  if (room.game.phase !== "finished") return refuse(touched, "The match is not finished yet.", endedAway);

  const nextGame = rematch(room.game, ctx.int);
  const remainingSeats = new Set(nextGame.players.map((player) => player.seat));
  const members = touched.members.filter((candidate) => candidate.role !== "player" || (candidate.seat !== null && remainingSeats.has(candidate.seat)));
  const base: RoomState = { ...touched, game: nextGame, members, lastRoll: null };

  const events: GameEvent[] = nextGame.phase === "playing" && nextGame.turn !== null ? [{ type: "turn", seat: nextGame.turn }] : [];
  return accept(base, nextGame, events, ctx.now);
}
