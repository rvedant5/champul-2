import { useCallback, useEffect, useReducer, useRef } from "react";
import type { ClientMessage, ServerMessage } from "../../shared/room/protocol";
import type { Seat } from "../../shared/types";
import { MAX_RECONNECTS, nextDelayMs } from "./backoff";
import { initialNet, reduce } from "./reducer";
import { loadSession, saveSession, type StorageLike } from "./session";
import { buildWsUrl } from "./url";

export interface JoinOptions {
  origin: string;
  code: string;
  name: string;
  seat?: Seat;
  role?: "spectator";
  create?: boolean;
  force?: boolean;
}

interface ActiveJoin extends JoinOptions {
  session?: string;
}

function parseServerMessage(data: unknown): ServerMessage | null {
  if (typeof data !== "string") return null;
  try {
    const value = JSON.parse(data) as { type?: unknown };
    if (!value || typeof value !== "object" || typeof value.type !== "string") return null;
    const type = value.type;
    if (type === "state" || type === "error" || type === "emoji" || type === "ended") return value as ServerMessage;
    return null;
  } catch (error) {
    console.error("invalid server message", error);
    return null;
  }
}

export function useRoomSocket(storage: StorageLike) {
  const [net, dispatch] = useReducer(reduce, initialNet);
  const wsRef = useRef<WebSocket | null>(null);
  const pingRef = useRef<number | null>(null);
  const reconnectRef = useRef<number | null>(null);
  const joinRef = useRef<ActiveJoin | null>(null);
  const attemptsRef = useRef(0);
  const manualCloseRef = useRef(false);

  const clearTimers = useCallback(() => {
    if (pingRef.current !== null) window.clearInterval(pingRef.current);
    if (reconnectRef.current !== null) window.clearTimeout(reconnectRef.current);
    pingRef.current = null;
    reconnectRef.current = null;
  }, []);

  const detach = useCallback((ws: WebSocket | null) => {
    if (!ws) return;
    ws.onopen = null; ws.onmessage = null; ws.onclose = null; ws.onerror = null;
  }, []);

  const connect = useCallback((active: ActiveJoin) => {
    clearTimers();
    const old = wsRef.current;
    wsRef.current = null;
    detach(old);
    if (old) { try { old.close(); } catch (error) { console.error("old socket close failed", error); } }

    dispatch({ type: "socket_connecting" });
    let ws: WebSocket;
    try {
      ws = new WebSocket(buildWsUrl(active.origin, active.code, { name: active.name, seat: active.seat, role: active.role, session: active.session, create: active.create }));
    } catch (error) {
      console.error("socket open failed", error);
      const hasSession = Boolean(active.session);
      dispatch({ type: "socket_closed", code: 1006, reason: "open-failed", hasSession });
      if (hasSession && attemptsRef.current < MAX_RECONNECTS) {
        const delay = nextDelayMs(attemptsRef.current);
        attemptsRef.current += 1;
        reconnectRef.current = window.setTimeout(() => {
          const latest = joinRef.current;
          if (latest?.session) connect({ ...latest, create: false });
        }, delay);
      } else {
        dispatch({ type: "socket_gave_up" });
      }
      return;
    }

    wsRef.current = ws;
    ws.onopen = () => {
      attemptsRef.current = 0;
      dispatch({ type: "socket_opened" });
      pingRef.current = window.setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          try { ws.send(JSON.stringify({ type: "ping" } satisfies ClientMessage)); } catch (error) { console.error("ping failed", error); }
        }
      }, 10000);
    };
    ws.onmessage = (event) => {
      const msg = parseServerMessage(event.data);
      if (!msg) { console.error("ignored server frame", event.data); return; }
      if (msg.type === "state") {
        saveSession(storage, active.code, msg.you.session);
        joinRef.current = { ...active, session: msg.you.session, create: false };
      }
      dispatch({ type: "server_message", message: msg, now: Date.now() });
    };
    ws.onerror = (event) => { console.error("socket error", event); };
    ws.onclose = (event) => {
      if (pingRef.current !== null) window.clearInterval(pingRef.current);
      pingRef.current = null;
      const hasSession = Boolean(joinRef.current?.session);
      dispatch({ type: "socket_closed", code: event.code, reason: event.reason, hasSession });
      const terminal = event.code === 4001 || event.code === 4002 || event.code === 4003 || event.code === 4004 || (event.code === 1000 && event.reason === "left") || manualCloseRef.current;
      const current = joinRef.current;
      if (!terminal && current?.session && attemptsRef.current < MAX_RECONNECTS) {
        const delay = nextDelayMs(attemptsRef.current);
        attemptsRef.current += 1;
        reconnectRef.current = window.setTimeout(() => {
          const latest = joinRef.current;
          if (latest?.session) connect({ ...latest, create: false });
        }, delay);
      } else if (!terminal || event.code === 4004) {
        dispatch({ type: "socket_gave_up" });
      }
    };
  }, [clearTimers, detach, storage]);

  const join = useCallback((opts: JoinOptions) => {
    const current = joinRef.current;
    const ws = wsRef.current;
    const sameRoom = current?.code === opts.code;
    const socketBusy = ws !== null && (ws.readyState === WebSocket.CONNECTING || ws.readyState === WebSocket.OPEN);
    if (!opts.force && sameRoom && socketBusy) return;

    manualCloseRef.current = false;
    attemptsRef.current = 0;
    const session = loadSession(storage, opts.code) ?? undefined;
    const active: ActiveJoin = { ...opts, session, create: opts.create };
    joinRef.current = active;
    connect(active);
  }, [connect, storage]);

  const send = useCallback((msg: ClientMessage) => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    try { ws.send(JSON.stringify(msg)); } catch (error) { console.error("send failed", error); }
  }, []);

  const leave = useCallback(() => {
    manualCloseRef.current = true;
    clearTimers();
    joinRef.current = null;
    attemptsRef.current = 0;
    const ws = wsRef.current;
    wsRef.current = null;
    detach(ws);
    if (ws) { try { ws.close(1000, "left"); } catch (error) { console.error("leave close failed", error); } }
    dispatch({ type: "reset" });
  }, [clearTimers, detach]);

  useEffect(() => () => {
    manualCloseRef.current = true;
    clearTimers();
    const ws = wsRef.current;
    wsRef.current = null;
    detach(ws);
    if (ws) { try { ws.close(1000, "left"); } catch (error) { console.error("unmount close failed", error); } }
  }, [clearTimers, detach]);

  return { net, join, send, leave, dismissError: () => dispatch({ type: "error_dismissed" }) };
}




