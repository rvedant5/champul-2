import { useEffect, useRef, useState } from "react";
import { AppShell } from "./ui/AppShell";
import { PlaceholderCard } from "./ui/PlaceholderCard";
import { Slime } from "./ui/Slime";
import { useRoute } from "./useRoute";
import { navigate } from "./router";
import { generateRoomCode, isValidRoomCode, sanitizeName } from "../shared/room/util";
import { clearSession, loadName, loadSession, saveName } from "./net/session";
import { useRoomSocket } from "./net/useRoomSocket";
import { normalizeCode, seatOptions, urlWithoutCreate } from "./screens/helpers";
import { screenFor, shouldAutoJoin } from "./screens/flow";
import { defaultSkin } from "./skin/skin";
import { Lobby, RoomDock } from "./screens/Lobby";
import { PlayPanel } from "./screens/PlayPanel";
import { DevBoard } from "./screens/DevBoard";
import { useEmojiBubbles } from "./screens/useEmojiBubbles";
import { useGameSounds } from "./audio/useGameSounds";
import { Board } from "./board/Board";
import type { MotionControls } from "./board/motion/useBoardMotion";
import { previewState } from "./board/lobbyPreview";
import { usePlaySelection } from "./game/usePlaySelection";
import { useKillScenes } from "./game/useKillScenes";
import { scenesFromBatch } from "./game/killScene";
import { KillScene } from "./ui/KillScene";
import { KillToast } from "./ui/KillToast";
import type { Seat } from "../shared/types";

function randomCode(): string {
  const values = new Uint32Array(1);
  const rng = (n: number) => { crypto.getRandomValues(values); return values[0] % n; };
  return generateRoomCode(rng);
}

export function App() {
  const route = useRoute();
  const [name, setName] = useState(() => loadName(window.localStorage) ?? "");
  const [joinCode, setJoinCode] = useState("");
  const [joinHint, setJoinHint] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showLink, setShowLink] = useState(false);
  const [slow, setSlow] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [lastEmojiAt, setLastEmojiAt] = useState<number | null>(null);
  const [pulsePair, setPulsePair] = useState<string[] | null>(null);
  const { net, join, send, leave, dismissError } = useRoomSocket(window.localStorage);
  const [motionControls, setMotionControls] = useState<MotionControls | null>(null);
  const motionRef = useRef<MotionControls | null>(null);
  motionRef.current = motionControls;
  const kill = useKillScenes(net, net.server?.state ?? null, motionRef);
  useGameSounds(net, net.server?.you.seat ?? null, kill.droppedCaptureIds);
  const emojis = useEmojiBubbles(net);
  const autoJoinRef = useRef<string | null>(null);

  useEffect(() => { saveName(window.localStorage, sanitizeName(name)); }, [name]);

  const roomCode = route.name === "room" ? route.code : null;
  const createRequested = route.name === "room" && new URLSearchParams(window.location.search).get("create") === "1";
  const hasSession = roomCode ? loadSession(window.localStorage, roomCode) !== null : false;
  const screen = screenFor({ route, net, hasSession, confirmed: confirmed || hasSession });
  const server = net.server;
  const play = usePlaySelection(server?.state ?? null, server?.you ?? null, send);

  useEffect(() => {
    setConfirmed(false);
    setSlow(false);
    setCopied(false);
    setShowLink(false);
    setConfirmLeave(false);
    setLastEmojiAt(null);
    autoJoinRef.current = null;
  }, [roomCode]);

  useEffect(() => {
    if (!roomCode) {
      leave();
      return;
    }
    // Auto-join only when a session exists (refresh/reconnect). New joins are explicit via confirm.
    const hasSessionNow = loadSession(window.localStorage, roomCode) !== null;
    if (shouldAutoJoin({ roomCode, hasSession: hasSessionNow, confirmed, conn: net.conn, autoJoinedFor: autoJoinRef.current })) {
      autoJoinRef.current = roomCode;
      join({ origin: window.location.origin, code: roomCode, name: sanitizeName(name), create: false });
    }
  }, [roomCode, confirmed, net.conn, join, leave]); // name intentionally stable for auto-rejoin

  useEffect(() => {
    if (route.name === "room" && net.server && new URLSearchParams(window.location.search).get("create") === "1") {
      window.history.replaceState({}, "", `/r/${route.code}${urlWithoutCreate(window.location.search)}`);
    }
  }, [route, net.server]);

  useEffect(() => {
    if (screen !== "connecting") { setSlow(false); return; }
    const timer = window.setTimeout(() => setSlow(true), 8000);
    return () => window.clearTimeout(timer);
  }, [screen, roomCode]);

  const startJoin = (code: string) => {
    const valid = isValidRoomCode(code);
    if (!valid) { setJoinHint("Enter a 4-letter room code."); return; }
    setJoinHint(null);
    navigate(`/r/${valid}`);
  };

  const confirmSeat = (pick: Seat | "auto" | "spectator") => {
    if (!roomCode) return;
    autoJoinRef.current = roomCode;
    setConfirmed(true);
    join({
      origin: window.location.origin,
      code: roomCode,
      name: sanitizeName(name),
      seat: pick === "auto" || pick === "spectator" ? undefined : pick,
      role: pick === "spectator" ? "spectator" : undefined,
      create: createRequested,
    });
  };

  const leaveHome = () => {
    setConfirmLeave(false);
    if (roomCode) clearSession(window.localStorage, roomCode);
    leave();
    navigate("/");
  };

  const copyInvite = async () => {
    if (!roomCode) return;
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/r/${roomCode}`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch (error) {
      console.error("copy failed", error);
      setShowLink(true);
    }
  };

  const reconnectHere = () => {
    if (!roomCode) return;
    autoJoinRef.current = roomCode;
    setConfirmed(true);
    join({ origin: window.location.origin, code: roomCode, name: sanitizeName(name), create: false, force: true });
  };

  const sendEmoji = (id: number) => {
    send({ type: "emoji", id });
    setLastEmojiAt(Date.now());
  };

  const header = (
    <div className="status-line">
      <div className="brand">Champul <small>Slime Meadow</small></div>
      {roomCode ? <span className="badge">Room {roomCode}</span> : null}
      {roomCode ? <span className="badge">{net.conn}</span> : null}
    </div>
  );

  const toast = net.error && screen === "room" ? (
    <div className="toast" role="status">
      <span>{net.error.message}</span>
      <button className="btn" onClick={dismissError} aria-label="Dismiss">x</button>
    </div>
  ) : null;

  if (route.name === "devboard") return <DevBoard />;

  const stage = (() => {
    if (screen === "room" && server) {
      const boardState = server.state.phase === "lobby" ? previewState(server.state) : server.state;
      const playing = server.state.phase === "playing";
      return (
        <Board
          state={boardState}
          viewSeat={server.you.seat}
          interactive={playing && play.canAct && play.ask === null}
          selectable={play.selectable}
          selected={play.selected}
          destinations={play.destinations}
          onCellTap={play.onCellTap}
          pulseUnits={pulsePair}
          events={net.events}
          snap={net.snap}
          sceneIds={net.events && server ? scenesFromBatch(net.events, server.state).map((s) => s.id) : undefined}
          onMotionControls={setMotionControls}
          onJobFinished={kill.onWalkFinished}
        />
      );
    }
    if (screen === "home") {
      return (
        <div className="board-placeholder">
          <div>
            <div style={{ fontFamily: "var(--font-display)", fontSize: "2rem", color: "var(--accent)", marginBottom: 8 }}>Champul</div>
            <div className="muted" style={{ marginBottom: 16 }}>A cozy Ludo-like race for friends.</div>
            <div className="slime-row" aria-label="Slimes">
              {(["red", "blue", "yellow", "green"] as const).map((c) => <Slime key={c} color={c} anim="idle" scale={2} label={`${c} slime`} />)}
            </div>
          </div>
        </div>
      );
    }
    return (
      <div className="board-placeholder">
        <div>
          <div style={{ fontFamily: "var(--font-display)", fontSize: "2rem", color: "var(--accent)", marginBottom: 8 }}>Champul</div>
          <div className="muted" style={{ marginBottom: 16 }}>A cozy Ludo-like race for friends.</div>
          <div className="slime-row" aria-label="Slimes">
            {(["red", "blue", "yellow", "green"] as const).map((c) => <Slime key={c} color={c} anim="idle" scale={2} label={`${c} slime`} />)}
          </div>
        </div>
      </div>
    );
  })();

  const board = (
    <div className="board-frame panel">
      {toast}
      <div className="stage-content">{stage}</div>
    </div>
  );

  let panel = null;
  if (screen === "home") {
    panel = (
      <PlaceholderCard title="Play Champul" action={
        <>
          <button className="btn primary" data-testid="create-room" onClick={() => navigate(`/r/${randomCode()}?create=1`)}>Create room</button>
          <button className="btn" data-testid="join-room" onClick={() => startJoin(joinCode)} disabled={isValidRoomCode(joinCode) === null}>Join room</button>
        </>
      }>
        <p className="muted">Roll shells, race your tokens, and get everyone home.</p>
        <ul className="feature-list">
          <li>2-4 players with spectator seats</li>
          <li>Server-rolled shells and validated moves</li>
          <li>No accounts, no saves</li>
        </ul>
        <label className="field">Your name
          <input data-testid="name-input" value={name} onChange={(e) => setName(e.target.value)} maxLength={20} placeholder="Guest" />
        </label>
        <label className="field">Room code
          <input data-testid="join-code" value={joinCode} onChange={(e) => { setJoinCode(normalizeCode(e.target.value)); setJoinHint(null); }} maxLength={4} placeholder="ABCD" />
        </label>
        {joinHint ? <p className="error">{joinHint}</p> : null}
      </PlaceholderCard>
    );
  } else if (screen === "notfound") {
    panel = (
      <PlaceholderCard title="Page not found" action={<button className="btn primary" onClick={() => navigate("/")}>Go home</button>}>
        <p className="muted">That page does not exist.</p>
      </PlaceholderCard>
    );
  } else if (screen === "choose" && roomCode) {
    panel = (
      <PlaceholderCard title={`Room ${roomCode}`} action={<button className="btn linkish" onClick={() => navigate("/")}>Back</button>}>
        <p className="muted">Choose your seat to join this room.</p>
        {net.refused ? <p className="error">{net.refused}</p> : null}
        <label className="field">Your name
          <input data-testid="name-input" value={name} onChange={(e) => setName(e.target.value)} maxLength={20} placeholder="Guest" />
        </label>
        <div className="seat-grid">
          {seatOptions().map((opt) => (
            <button key={opt.seat} className="seat-btn" data-testid={`seat-${opt.seat}`} style={{ borderColor: defaultSkin.seats[opt.colorKey].main }} onClick={() => confirmSeat(opt.seat)}>
              <Slime color={opt.colorKey} anim="idle" scale={1} label={opt.label} />
              <span><div className="seat-name">{opt.label}</div><div className="seat-sub">Seat {opt.seat}</div></span>
            </button>
          ))}
        </div>
        <div className="card-action">
          <button className="btn primary" data-testid="seat-any" onClick={() => confirmSeat("auto")}>Any free seat</button>
          <button className="btn" data-testid="spectate" onClick={() => confirmSeat("spectator")}>Spectate</button>
        </div>
      </PlaceholderCard>
    );
  } else if (screen === "connecting" && roomCode) {
    panel = (
      <PlaceholderCard title="Connecting" action={<button className="btn" onClick={leaveHome}>Cancel</button>}>
        <div className="connecting-row"><div className="spinner" aria-hidden="true" /><p>Opening room {roomCode}...</p></div>
        {slow ? <p className="muted">This is taking longer than usual. You can cancel and try again.</p> : <p className="muted">Hang on a moment.</p>}
      </PlaceholderCard>
    );
  } else if (screen === "ended") {
    panel = (
      <PlaceholderCard title="Game ended" testId="ended-screen" action={<><button className="btn primary" onClick={() => navigate(`/r/${randomCode()}?create=1`)}>Create a new room</button><button className="btn" onClick={() => navigate("/")}>Home</button></>}>
        <p>{net.ended ?? "This game has ended. Create a new room."}</p>
      </PlaceholderCard>
    );
  } else if (screen === "replaced" && roomCode) {
    panel = (
      <PlaceholderCard title="Opened in another tab" action={<button className="btn primary" onClick={reconnectHere}>Use this tab</button>}>
        <p className="muted">This room session was opened somewhere else.</p>
      </PlaceholderCard>
    );
  } else if (screen === "removed") {
    panel = (
      <PlaceholderCard title="Removed from match" action={<button className="btn primary" onClick={() => navigate("/")}>Home</button>}>
        <p className="muted">You were removed from this match.</p>
      </PlaceholderCard>
    );
  } else if (screen === "lost" && roomCode) {
    panel = (
      <PlaceholderCard title="Connection lost" action={<button className="btn primary" onClick={reconnectHere}>Try again</button>}>
        <p className="muted">We couldn't reconnect to the room.</p>
      </PlaceholderCard>
    );
  } else if (screen === "room" && server && roomCode) {
    panel = (
      <div className="room-panel">
        {server.state.phase === "lobby" ? (
          <Lobby
            state={server.state}
            you={server.you}
            emojis={emojis}
            copied={copied}
            showLink={showLink}
            onCopy={copyInvite}
            onStart={() => send({ type: "start" })}
            onRemove={(seat) => send({ type: "remove", seat })}
          />
        ) : (
          <PlayPanel
            state={server.state}
            you={server.you}
            events={net.events}
            snap={net.snap}
            emojis={emojis}
            conn={net.conn}
            lastEmojiAt={lastEmojiAt}
            confirmLeave={confirmLeave}
            copied={copied}
            showLink={showLink}
            play={play}
            onRoll={() => send({ type: "roll" })}
            onSend={send}
            onPulsePair={setPulsePair}
            onEmoji={sendEmoji}
            onCopy={copyInvite}
            onAskLeave={() => setConfirmLeave(true)}
            onCancelLeave={() => setConfirmLeave(false)}
            onConfirmLeave={leaveHome}
            onRemove={(seat) => send({ type: "remove", seat })}
          />
        )}
        {server.state.phase === "lobby" ? (
          <RoomDock
            conn={net.conn}
            showEmoji={server.you.role === "player"}
            lastSentAt={lastEmojiAt}
            confirmLeave={confirmLeave}
            onAskLeave={() => setConfirmLeave(true)}
            onCancelLeave={() => setConfirmLeave(false)}
            onConfirmLeave={leaveHome}
            onEmoji={sendEmoji}
          />
        ) : null}
      </div>
    );
  } else if (screen === "room" && roomCode) {
    panel = (
      <PlaceholderCard title={`Room ${roomCode}`}>
        <p className="muted">Waiting for room state...</p>
      </PlaceholderCard>
    );
  }

  return (
    <>
      <AppShell header={header} board={board} panel={panel} footer={<span>Champul 2.0</span>} />
      <KillToast toasts={kill.toasts} onDismiss={kill.dismissToast} />
      {kill.current ? <KillScene scene={kill.current} onSkip={kill.skip} /> : null}
    </>
  );
}





