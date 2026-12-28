import { SEAT_COLOR_KEYS } from "../../shared/board";
import type { Viewer } from "../../shared/room/protocol";
import { defaultSkin } from "../skin/skin";
import { MuteButton } from "../ui/MuteButton";

interface Props {
  roomCode: string | null;
  you: Viewer | null;
}

/** Game-room header styled like the landing/lobby header: who you are, room code and sound. */
export function GameHeader({ roomCode, you }: Props) {
  const seatColor =
    you && you.role === "player" && you.seat !== null ? defaultSkin.seats[SEAT_COLOR_KEYS[you.seat]].main : null;

  return (
    <div className="game-header">
      <div className="game-you">
        {you ? (
          <>
            {seatColor ? <span className="game-you-dot" style={{ backgroundColor: seatColor }} aria-hidden="true" /> : null}
            <span className="game-you-name">{you.name || "Player"}</span>
            {you.isHost ? <span className="game-you-role">Host</span> : null}
            {you.role === "spectator" ? <span className="game-you-role">Watching</span> : null}
          </>
        ) : (
          <span className="game-brand">Champul</span>
        )}
        {roomCode ? <span className="game-room-code">Room {roomCode}</span> : null}
      </div>
      <MuteButton iconOnly className="game-sound" />
    </div>
  );
}
