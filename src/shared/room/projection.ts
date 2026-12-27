import { CONFIG } from "../config";
import { placesOf } from "../engine/finish";
import { hasPendingMerge, splitCandidates } from "../engine/doubles";
import { legalMoves, mergeCandidates } from "../engine/moves";
import type { Player, Seat, Token } from "../types";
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
  const removedName = player.removed ? room.removedNames[player.seat] : undefined;

  return {
    seat: player.seat,
    name: member?.name ?? removedName ?? "Guest",
    away: player.removed ? false : member === undefined ? !player.connected : isAway(member, now),
    unlockedGate: player.unlockedGate,
    rollBank: player.rollBank.map((entry) => ({ value: entry.value, bonus: isBonus(entry.value) })),
    pendingRolls: player.pendingRolls,
    place: player.place,
    removed: player.removed,
  };
};

const visibleTokens = (room: RoomState): Token[] => {
  return room.game.players
    .filter((player) => !player.removed)
    .flatMap((player) => player.tokens.filter((token) => token.zone !== "removed"));
};

/** Seats whose away clock has reached the remove-prompt delay, in member order. */
export function dueRemoveSeats(room: RoomState, now: number): Seat[] {
  if (room.game.phase !== "playing") return [];

  const due: Seat[] = [];
  for (const member of room.members) {
    if (member.role !== "player" || member.seat === null) continue;
    if (!isAway(member, now) || member.awayAt === null) continue;
    // The away clock restarts at the later of going away and the host's last "keep waiting".
    const since = Math.max(member.awayAt, member.waitUntil ?? member.awayAt);
    if (now - since < CONFIG.REMOVE_PROMPT_AFTER_MS) continue;

    const player = room.game.players.find((candidate) => candidate.seat === member.seat);
    if (player === undefined || player.removed || player.place !== null) continue;
    due.push(member.seat);
  }

  return due;
}

const removePrompt = (room: RoomState, now: number, viewer: Viewer): Seat | null => {
  if (room.game.phase !== "playing" || !viewer.isHost) return null;
  return dueRemoveSeats(room, now)[0] ?? null;
};

const legalViewOf = (room: RoomState, seat: Seat): LegalView => {
  const player = room.game.players.find((candidate) => candidate.seat === seat);
  if (player === undefined) {
    return { canRoll: false, moves: [], mergePairs: [], splitPairs: [], mustMergeOrDecline: false };
  }

  const moves = legalMoves(room.game, seat);
  const mergePairs = mergeCandidates(room.game, seat);
  const splitPairs = splitCandidates(room.game, seat);
  const mustMergeOrDecline = hasPendingMerge(room.game, seat);
  const canRoll =
    room.game.phase === "playing" &&
    room.game.turn === seat &&
    !player.removed &&
    player.place === null &&
    player.pendingRolls > 0 &&
    !mustMergeOrDecline;

  return { canRoll, moves, mergePairs, splitPairs, mustMergeOrDecline };
};

/** Build the public state and the viewer's own metadata. */
export function projectState(
  room: RoomState,
  session: string,
  now: number,
): { state: PublicState; you: Viewer } | null {
  const member = room.members.find((candidate) => candidate.session === session);
  if (member === undefined) return null;

  const bySeat = new Map(room.game.players.map((player) => [player.seat, player]));
  const players = SEATS.map((seat) => {
    const player = bySeat.get(seat);
    return player === undefined ? null : publicPlayer(room, player, now);
  });

  const hostSeat = room.game.host;
  const you: Viewer = {
    role: member.role,
    seat: member.role === "player" ? member.seat : null,
    name: member.name,
    session: member.session,
    isHost: member.role === "player" && member.seat !== null && member.seat === hostSeat,
  };

  const legal =
    you.role === "player" && you.seat !== null && room.game.turn === you.seat
      ? legalViewOf(room, you.seat)
      : null;

  return {
    state: {
      code: room.code,
      phase: room.game.phase,
      players,
      spectators: room.members
        .filter((candidate) => candidate.role === "spectator")
        .map((candidate, index) => ({
          // Position-based label: never derived from the session id.
          id: `spectator-${index + 1}`,
          name: candidate.name,
          connected: candidate.connected,
        })),
      tokens: visibleTokens(room),
      landedThisTurn: room.game.landedThisTurn,
      turn: room.game.turn,
      hostSeat,
      lastRoll: room.lastRoll,
      places: placesOf(room.game).map(({ seat, place }) => ({ seat, place })),
      removePrompt: removePrompt(room, now, you),
      legal,
    },
    you,
  };
}
