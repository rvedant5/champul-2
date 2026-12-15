import { CONFIG } from "../config";
import { moveAction, rollAction } from "../engine/actions";
import { declineMergeAction, mergeAction, splitAction } from "../engine/doubles";
import type { GameEvent } from "../engine/events";
import { startGame } from "../engine/game";
import { recordBatch } from "./batch";
import { handleEmoji } from "./emoji";
import { handleRematch, handleRemove, handleWaitMore } from "./handle-host";
import { syncPresence, touch } from "./membership";
import type { Member, RoomState } from "./model";
import type { ClientMessage } from "./protocol";
import type { HandleContext, HandleResult } from "./result";

export type { HandleContext, HandleError, HandleResult } from "./result";

const isPresent = (member: Member, now: number): boolean =>
  member.connected && now - member.lastSeenAt < CONFIG.AWAY_AFTER_MS;
const wasAway = (member: Member, now: number): boolean => !isPresent(member, now) || member.awayAt !== null;

const refuse = (room: RoomState, message: string, broadcast = false, choiceSeats?: HandleResult["error"] extends infer E ? (E extends { choiceSeats?: infer S } ? S : never) : never): HandleResult => ({
  room,
  error: choiceSeats === undefined ? { message } : { message, choiceSeats },
  broadcast,
  emoji: null,
});

const accept = (touched: RoomState, game: RoomState["game"], events: GameEvent[], now: number): HandleResult => ({
  room: syncPresence(recordBatch({ ...touched, game }, events), now),
  error: null,
  broadcast: true,
  emoji: null,
});

const spectatorMessage = (type: "roll" | "move" | "merge" | "split" | "declineMerge"): string => {
  switch (type) {
    case "roll":
      return "Spectators cannot roll.";
    case "move":
      return "Spectators cannot move.";
    case "merge":
      return "Spectators cannot merge tokens.";
    case "split":
      return "Spectators cannot split tokens.";
    case "declineMerge":
      return "Spectators cannot decline merges.";
  }
};

const dispatch = (room: RoomState, member: Member, msg: ClientMessage, ctx: HandleContext, touched: RoomState, endedAway: boolean): HandleResult => {
  switch (msg.type) {
    case "ping":
      return { room: touched, error: null, broadcast: endedAway, emoji: null };
    case "start": {
      if (member.role !== "player" || member.seat === null || member.seat !== room.game.host) {
        return refuse(touched, "Only the host can start the match.", endedAway);
      }
      const started = startGame(touched.game, ctx.int);
      if (!started.ok) return refuse(touched, started.error, endedAway);
      const first = started.game.turn;
      if (first === null) throw new Error("A started game must have a first turn.");
      return accept(touched, started.game, [{ type: "turn", seat: first }], ctx.now);
    }
    case "roll":
    case "move":
    case "merge":
    case "split":
    case "declineMerge": {
      if (member.role !== "player" || member.seat === null) return refuse(touched, spectatorMessage(msg.type), endedAway);
      const seat = member.seat;
      if (msg.type === "roll") {
        const result = rollAction(touched.game, seat, ctx.bits);
        if (!result.ok) return refuse(room, result.error, false, result.choiceSeats);
        return accept(touched, result.game, result.events, ctx.now);
      }
      if (msg.type === "move") {
        const result = moveAction(touched.game, seat, { bankIndex: msg.bankIndex, tokenIds: msg.tokenIds, captureSeat: msg.captureSeat });
        if (!result.ok) return refuse(room, result.error, false, result.choiceSeats);
        return accept(touched, result.game, result.events, ctx.now);
      }
      if (msg.type === "merge") {
        const result = mergeAction(touched.game, seat, msg.tokenIds);
        if (!result.ok) return refuse(room, result.error, false, result.choiceSeats);
        return accept(touched, result.game, result.events, ctx.now);
      }
      if (msg.type === "split") {
        const result = splitAction(touched.game, seat, msg.tokenIds);
        if (!result.ok) return refuse(room, result.error, false, result.choiceSeats);
        return accept(touched, result.game, result.events, ctx.now);
      }
      const result = declineMergeAction(touched.game, seat);
      if (!result.ok) return refuse(room, result.error, false, result.choiceSeats);
      return accept(touched, result.game, result.events, ctx.now);
    }
    case "remove":
      return handleRemove(room, member, msg.seat, touched, ctx, endedAway);
    case "waitMore":
      return handleWaitMore(room, member, msg.seat, touched, ctx, endedAway);
    case "rematch":
      return handleRematch(room, member, touched, ctx, endedAway);
    case "emoji":
      return handleEmoji(room, member, touched, msg.id, ctx.now, endedAway);
  }
};

/** Turn one incoming message into the next room state. */
export function handleMessage(room: RoomState, session: string, msg: ClientMessage, ctx: HandleContext): HandleResult {
  const member = room.members.find((candidate) => candidate.session === session);
  if (member === undefined) return refuse(room, "You are not in this room.");
  try {
    const touched = touch(room, session, ctx.now);
    const after = touched.members.find((candidate) => candidate.session === session) ?? member;
    const endedAway = wasAway(member, ctx.now) && !wasAway(after, ctx.now);
    return dispatch(room, member, msg, ctx, touched, endedAway);
  } catch (error) {
    console.error("Room message handling failed.", error);
    return refuse(room, "Something went wrong.");
  }
}
