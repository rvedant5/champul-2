import { CONFIG } from "../config";
import { placesOf } from "../engine/finish";
import { hasPendingMerge } from "../engine/landing";
import { legalMoves, mergeCandidates } from "../engine/moves";
import type { Player, Roll, Seat, Token } from "../types";
import type { Member, RoomState } from "./model";
import type { LegalView, PublicPlayer, PublicState, Viewer } from "./protocol";

const SEATS: readonly Seat[] = [0, 1, 2, 3];

const isBonus = (value: number): boolean => CONFIG.BONUS_VALUES.some((bonus) => bonus === value);

const memberForSeat = (room: RoomState, seat: Seat): Member | undefined =>
  room.members.find((member) => member.role === "player" && member.seat === seat);

const isAway = (member: Member, now: number): boolean =>
  !member.connected || now - member.lastSeenAt >= CONFIG.AWAY_AFTER_MS;

const publicPlayer = (room: RoomState, player: Player, now: number): PublicPlayer => {
  const member = memberForSeat(room, player.seat);

  return {
    seat: player.seat,
    name: member === undefined ? "Guest" : member.name,
    away: member === undefined ? true : isAway(member, now),
    unlockedGate: player.unlockedGate,
    rollBank: player.rollBank.map((entry) => ({ value: entry.value, bonus: isBonus(entry.value) })),
    pendingRolls: player.pendingRolls,
    place: player.place,
    removed: player.removed,
  };
};

const publicPlayers = (room: RoomState, now: number): Array<PublicPlayer | null> =>
  SEATS.map((seat) => {
    const player = room.game.players.find((candidate) => candidate.seat === seat);
    return player === undefined ? null : publicPlayer(room, player, now);
  });

const publicTokens = (room: RoomState): Token[] =>
  room.game.players.filter((player) => !player.removed).flatMap((player) => player.tokens);

const publicSpectators = (room: RoomState): PublicState["spectators"] =>
  room.members.flatMap((member, index) =>
    member.role === "spectator"
      ? [{ id: `spectator-${index + 1}`, name: member.name, connected: member.connected }]
      : [],
  );

const hostSeatOf = (room: RoomState): Seat | null => {
  const host = room.game.host;
  if (host === null) return null;

  const member = memberForSeat(room, host);
  return member !== undefined && member.connected ? host : null;
};

const lastRollOf = (room: RoomState): Roll | null => {
  const events = room.lastEvents?.events ?? [];

  for (let index = events.length - 1; index >= 0; index -= 1) {
    const event = events[index];
    if (event.type === "roll") return event.roll;
  }

  return null;
};

const legalViewOf = (room: RoomState, seat: Seat): LegalView => {
  const player = room.game.players.find((candidate) => candidate.seat === seat);

  return {
    moves: legalMoves(room.game, seat),
    merges: mergeCandidates(room.game, seat),
    canRoll: player !== undefined && player.pendingRolls >= 1,
    mustMergeOrDecline: hasPendingMerge(room.game, seat),
  };
};

/** The seat the host must be prompted about, longest waiting first, or null. */
const removePromptOf = (room: RoomState, now: number): Seat | null => {
  if (room.game.phase !== "playing") return null;

  let prompt: { seat: Seat; since: number } | null = null;

  for (const member of room.members) {
    if (member.role !== "player" || member.seat === null) continue;

    const player = room.game.players.find((candidate) => candidate.seat === member.seat);
    if (player === undefined || player.removed || player.place !== null) continue;
    if (!isAway(member, now)) continue;

    const since = Math.max(member.awayAt ?? -Infinity, member.waitUntil ?? -Infinity);
    if (!Number.isFinite(since)) continue;
    if (now - since < CONFIG.REMOVE_PROMPT_AFTER_MS) continue;

    if (
      prompt === null ||
      since < prompt.since ||
      (since === prompt.since && member.seat < prompt.seat)
    ) {
      prompt = { seat: member.seat, since };
    }
  }

  return prompt === null ? null : prompt.seat;
};

/**
 * Turn the room into what one viewer may see. Sessions of other members,
 * streak marks, `bonusStreak`, `lastSeenAt` and `awayAt` never cross the wire.
 * The legal view exists only for the player whose turn it is.
 */
export function projectState(
  room: RoomState,
  session: string,
  now: number,
): { state: PublicState; you: Viewer } | null {
  const viewer = room.members.find((member) => member.session === session);
  if (viewer === undefined) return null;

  const hostSeat = hostSeatOf(room);
  const isHost = hostSeat !== null && viewer.role === "player" && viewer.seat === hostSeat;
  const viewerTurn =
    room.game.phase === "playing" &&
    room.game.turn !== null &&
    viewer.role === "player" &&
    viewer.seat === room.game.turn;

  const state: PublicState = {
    code: room.code,
    phase: room.game.phase,
    players: publicPlayers(room, now),
    spectators: publicSpectators(room),
    tokens: publicTokens(room),
    landedThisTurn: room.game.landedThisTurn,
    turn: room.game.turn,
    hostSeat,
    lastRoll: lastRollOf(room),
    places: placesOf(room.game),
    removePrompt: isHost ? removePromptOf(room, now) : null,
    legal: viewerTurn && viewer.seat !== null ? legalViewOf(room, viewer.seat) : null,
  };

  return {
    state,
    you: {
      role: viewer.role,
      seat: viewer.seat,
      name: viewer.name,
      session: viewer.session,
      isHost,
    },
  };
}
