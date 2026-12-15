import { useEffect, useState } from "react";
import { AppShell } from "./ui/AppShell";
import { PlaceholderCard } from "./ui/PlaceholderCard";
import { useRoute } from "./useRoute";
import { navigate } from "./router";
import { generateRoomCode, isValidRoomCode, sanitizeName } from "../shared/room/util";
import { loadName, saveName } from "./net/session";
import { useRoomSocket } from "./net/useRoomSocket";
import type { Seat } from "../shared/types";

const seatOptions: Array<{ value: string; label: string }> = [
  { value: "auto", label: "Auto seat" },
  { value: "0", label: "Red (0)" },
  { value: "1", label: "Green (1)" },
  { value: "2", label: "Yellow (2)" },
  { value: "3", label: "Blue (3)" },
];

function randomCode(): string {
  const values = new Uint32Array(1);
  const rng = (n: number) => {
    crypto.getRandomValues(values);
    return values[0] % n;
  };
  return generateRoomCode(rng);
}

function readSeat(value: string): Seat | undefined {
  if (value === "0" || value === "1" || value === "2" || value === "3") return Number(value) as Seat;
  return undefined;
}

export function App() {
  const route = useRoute();
  const [name, setName] = useState(() => loadName(window.localStorage) ?? "");
  const [joinCode, setJoinCode] = useState("");
  const [seat, setSeat] = useState("auto");
  const { net, join, send, leave } = useRoomSocket(window.localStorage);

  useEffect(() => { saveName(window.localStorage, sanitizeName(name)); }, [name]);

  const roomCode = route.name === "room" ? route.code : null;

  useEffect(() => {
    if (!roomCode) {
      leave();
      return;
    }
    join({
      origin: window.location.origin,
      code: roomCode,
      name: sanitizeName(name),
      seat: readSeat(seat),
      create: new URLSearchParams(window.location.search).get("create") === "1",
    });
  }, [roomCode, join, leave]); // name/seat intentionally not reactive to avoid reconnect loops

  const header = (
    <div className="status-line">
      <div className="brand">Champul <small>Slime Meadow</small></div>
      {route.name === "room" ? <span className="badge">Room {route.code}</span> : null}
      {route.name === "room" ? <span className="badge">{net.conn}</span> : null}
    </div>
  );

  const board = (
    <div className="board-frame panel">
      <div className="board-placeholder">
        <div>
          <div style={{ fontSize: "1.1rem", marginBottom: 8 }}>Board coming in M7</div>
          <div className="muted">Responsive square board area ({route.name === "room" ? route.code : "home"})</div>
        </div>
      </div>
    </div>
  );

  let panel = null;
  if (route.name === "home") {
    panel = (
      <PlaceholderCard title="Play Champul" action={
        <>
          <button className="btn primary" onClick={() => navigate(`/r/${randomCode()}?create=1`)}>Create room</button>
          <button className="btn" onClick={() => {
            const code = isValidRoomCode(joinCode);
            if (code) navigate(`/r/${code}`);
          }} disabled={isValidRoomCode(joinCode) === null}>Join room</button>
        </>
      }>
        <label className="field">Your name
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={20} placeholder="Guest" />
        </label>
        <label className="field">Room code
          <input value={joinCode} onChange={(e) => setJoinCode(e.target.value.toUpperCase())} maxLength={4} placeholder="ABCD" />
        </label>
        <label className="field">Preferred seat
          <select value={seat} onChange={(e) => setSeat(e.target.value)}>
            {seatOptions.map((opt) => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
          </select>
        </label>
        <p className="muted">No accounts. Share the room code with friends.</p>
      </PlaceholderCard>
    );
  } else if (route.name === "notfound") {
    panel = (
      <PlaceholderCard title="Page not found" action={<button className="btn primary" onClick={() => navigate("/")}>Go home</button>}>
        <p className="muted">That page does not exist.</p>
      </PlaceholderCard>
    );
  } else if (net.ended) {
    panel = (
      <PlaceholderCard title="Game ended" action={<button className="btn primary" onClick={() => navigate("/")}>Go home</button>}>
        <p>{net.ended}</p>
      </PlaceholderCard>
    );
  } else if (net.refused) {
    panel = (
      <PlaceholderCard title="Couldn't join" action={<button className="btn primary" onClick={() => navigate("/")}>Go home</button>}>
        <p className="error">{net.refused}</p>
      </PlaceholderCard>
    );
  } else if (net.replaced) {
    panel = (
      <PlaceholderCard title="Opened in another tab" action={<button className="btn" onClick={() => navigate(`/r/${route.code}`)}>Reconnect here</button>}>
        <p className="muted">This room session was opened somewhere else.</p>
      </PlaceholderCard>
    );
  } else if (net.removed) {
    panel = (
      <PlaceholderCard title="Removed from room" action={<button className="btn primary" onClick={() => navigate("/")}>Go home</button>}>
        <p className="muted">The host removed you from this game.</p>
      </PlaceholderCard>
    );
  } else if (route.name === "room") {
    const server = net.server;
    panel = (
      <PlaceholderCard title={server ? `Room ${server.state.code}` : "Connecting..."} action={
        <>
          <button className="btn" onClick={() => send({ type: "start" })} disabled={!server || server.state.phase !== "lobby" || !server.you.isHost}>Start</button>
          <button className="btn" onClick={() => send({ type: "roll" })} disabled={!server || server.state.phase !== "playing"}>Roll</button>
          <button className="btn" onClick={() => { leave(); navigate("/"); }}>Leave</button>
        </>
      }>
        <div className="status-line"><span className="badge">{net.conn}</span>{server ? <span className="badge">{server.state.phase}</span> : null}</div>
        {net.conn === "reconnecting" ? <p className="error">Reconnecting...</p> : null}
        {net.error ? <p className="error">{net.error.message}</p> : null}
        {server ? (
          <>
            <p className="muted">You: {server.you.name} ({server.you.role}{server.you.seat !== null ? `, seat ${server.you.seat}` : ""}{server.you.isHost ? ", host" : ""})</p>
            <p className="muted">Players: {server.state.players.filter(Boolean).length} / spectators: {server.state.spectators.length}</p>
            <p className="muted">Last roll: {server.state.lastRoll ? server.state.lastRoll.faces.join(", ") : "none"}</p>
            <p className="muted">Events: {net.events ? net.events.seq : "none"}{net.snap ? " (snap)" : ""}</p>
          </>
        ) : (
          <p className="muted">Waiting for room state...</p>
        )}
      </PlaceholderCard>
    );
  }

  return <AppShell header={header} board={board} panel={panel} footer={<span>Champul 2.0 M6a foundation</span>} />;
}




