import { useEffect, useRef, useState } from "react";
import { generateRoomCode, isValidRoomCode, sanitizeName } from "../shared/room/util";
import type { Seat } from "../shared/types";
import { useGameSounds } from "./audio/useGameSounds";
import { Board } from "./board/Board";
import { previewState } from "./board/lobbyPreview";
import type { MotionControls } from "./board/motion/useBoardMotion";
import { useKillScenes } from "./game/useKillScenes";
import { scenesFromBatch } from "./game/killScene";
import { usePlaySelection } from "./game/usePlaySelection";
import { clearSession, loadName, loadSession, saveName } from "./net/session";
import { useRoomSocket } from "./net/useRoomSocket";
import { navigate } from "./router";
import { screenFor, shouldAutoJoin } from "./screens/flow";
import { ChooseScreen } from "./screens/ChooseScreen";
import { LandingScreen } from "./screens/LandingScreen";
import { LobbyScreen } from "./screens/LobbyScreen";
import { normalizeCode, urlWithoutCreate } from "./screens/helpers";
import { DevBoard } from "./screens/DevBoard";
import { RoomPanel } from "./screens/RoomPanel";
import {
  ConnectingPanel,
  EndedPanel,
  LostPanel,
  NotFoundPanel,
  RemovedPanel,
  ReplacedPanel,
  WaitingPanel,
} from "./screens/StatusPanels";
import { useEmojiBubbles } from "./screens/useEmojiBubbles";
import { AppFooter } from "./ui/AppFooter";
import { AppShell } from "./ui/AppShell";
import { BoardPlaceholder } from "./ui/BoardPlaceholder";
import { KillScene } from "./ui/KillScene";
import { KillToast } from "./ui/KillToast";
import { useRoute } from "./useRoute";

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

  if (screen === "home") {
    return (
      <LandingScreen
        name={name}
        joinCode={joinCode}
        joinHint={joinHint}
        onName={setName}
        onJoinCode={(value) => { setJoinCode(normalizeCode(value)); setJoinHint(null); }}
        onCreate={() => navigate(`/r/${randomCode()}?create=1`)}
        onJoin={() => startJoin(joinCode)}
      />
    );
  }

  if (screen === "choose" && roomCode) {
    return (
      <ChooseScreen
        roomCode={roomCode}
        name={name}
        refused={net.refused}
        onName={setName}
        onSeat={confirmSeat}
        onBack={() => navigate("/")}
      />
    );
  }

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
    return <BoardPlaceholder />;
  })();

  if (screen === "room" && server && server.state.phase === "lobby") {
    return (
      <LobbyScreen
        state={server.state} you={server.you} emojis={emojis} conn={net.conn}
        lastEmojiAt={lastEmojiAt} confirmLeave={confirmLeave} copied={copied} showLink={showLink}
        toast={toast} board={stage} onCopy={copyInvite}
        onStart={() => send({ type: "start" })} onRemove={(seat) => send({ type: "remove", seat })}
        onEmoji={sendEmoji} onAskLeave={() => setConfirmLeave(true)}
        onCancelLeave={() => setConfirmLeave(false)} onConfirmLeave={leaveHome}
      />
    );
  }

  const board = (
    <div className="board-frame panel">
      {toast}
      <div className="stage-content">{stage}</div>
    </div>
  );

  let panel = null;
  if (screen === "notfound") {
    panel = <NotFoundPanel onHome={() => navigate("/")} />;
  } else if (screen === "connecting" && roomCode) {
    panel = <ConnectingPanel roomCode={roomCode} slow={slow} onCancel={leaveHome} />;
  } else if (screen === "ended") {
    panel = <EndedPanel ended={net.ended} onNew={() => navigate(`/r/${randomCode()}?create=1`)} onHome={() => navigate("/")} />;
  } else if (screen === "replaced" && roomCode) {
    panel = <ReplacedPanel onUse={reconnectHere} />;
  } else if (screen === "removed") {
    panel = <RemovedPanel onHome={() => navigate("/")} />;
  } else if (screen === "lost" && roomCode) {
    panel = <LostPanel onRetry={reconnectHere} />;
  } else if (screen === "room" && server && roomCode) {
    panel = (
      <RoomPanel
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
        send={send}
        onPulsePair={setPulsePair}
        onCopy={copyInvite}
        onEmoji={sendEmoji}
        onAskLeave={() => setConfirmLeave(true)}
        onCancelLeave={() => setConfirmLeave(false)}
        onConfirmLeave={leaveHome}
      />
    );
  } else if (screen === "room" && roomCode) {
    panel = <WaitingPanel roomCode={roomCode} />;
  }

  return (
    <>
      <AppShell header={header} board={board} panel={panel} footer={<AppFooter />} />
      <KillToast toasts={kill.toasts} onDismiss={kill.dismissToast} />
      {kill.current ? <KillScene scene={kill.current} onSkip={kill.skip} /> : null}
    </>
  );
}
