import { createRoomState, type RoomState } from "../shared/room/model";
import { handleMessage } from "../shared/room/handle";
import { joinRoom, leaveRoom, shouldEndRoom, sweep } from "../shared/room/membership";
import { parseFrame } from "../shared/room/parse";
import { projectState, dueRemoveSeats } from "../shared/room/projection";
import type { ServerMessage } from "../shared/room/protocol";
import { isValidRoomCode } from "../shared/room/util";
import { parseJoinParams } from "./params";
import { makeRandomBits, makeRandomInt } from "./random";
import { RateLimiter } from "./rateLimiter";
import { joinUrlTooLong, originAllowed } from "./security";

export interface Env {
  ASSETS: Fetcher;
  ROOMS: DurableObjectNamespace;
  VERSION?: string;
  BUILD?: string;
}

const SWEEP_EVERY_MS = 10_000;
const ENDED_REASON = "This game has ended. Create a new room.";

const text = (body: string, status: number): Response => new Response(body, { status });

export class RoomDO {
  private room: RoomState | null = null;
  private dueKey = "";
  private readonly sockets = new Map<WebSocket, string>();
  private readonly limiter = new RateLimiter(() => Date.now());
  private sweeper: ReturnType<typeof setInterval> | null = null;
  private readonly fill: (buffer: Uint32Array) => void;
  private readonly bits = makeRandomBits((buffer) => this.fill(buffer));
  private readonly int = makeRandomInt((buffer) => this.fill(buffer));

  constructor(_state: DurableObjectState, _env: Env) {
    this.fill = (buffer) => crypto.getRandomValues(buffer);
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const rawCode = url.pathname.split("/").pop() ?? "";
    const code = isValidRoomCode(rawCode);
    if (code === null) return text("Bad room code.", 400);
    if (joinUrlTooLong(request.url)) return text("Join URL too long.", 400);
    if (!originAllowed(request.headers.get("Origin"), request.url)) return text("Bad origin.", 403);

    if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
      return text("Expected a WebSocket upgrade request.", 426);
    }

    const params = parseJoinParams(url);
    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    server.accept();

    if (!params.ok) {
      this.send(server, { type: "error", message: params.error });
      this.close(server, 4002, "refused");
      return new Response(null, { status: 101, webSocket: client });
    }

    const now = Date.now();

    if (this.room === null) {
      if (!params.create) {
        this.send(server, { type: "ended", reason: ENDED_REASON });
        this.close(server, 4001, "ended");
        return new Response(null, { status: 101, webSocket: client });
      }
      this.room = createRoomState(code);
      this.dueKey = "";
    } else if (params.create) {
      this.send(server, { type: "error", message: "That room code is taken. Try another." });
      this.close(server, 4002, "refused");
      return new Response(null, { status: 101, webSocket: client });
    }

    const joined = joinRoom(this.room, params.req, now, this.int);
    if (!joined.ok) {
      this.send(server, { type: "error", message: joined.error });
      this.close(server, 4002, "refused");
      if (params.create) {
        this.room = null;
        this.dueKey = "";
      }
      return new Response(null, { status: 101, webSocket: client });
    }

    // A reconnect replaces the old live socket for the same session.
    for (const [other, session] of [...this.sockets.entries()]) {
      if (session === joined.session) {
        this.sockets.delete(other);
        this.limiter.forget(other);
        this.close(other, 4003, "replaced");
      }
    }

    this.room = joined.room;
    this.sockets.set(server, joined.session);
    this.ensureSweeper();
    this.broadcastState(now, null);

    server.addEventListener("message", (event) => this.onMessage(server, event.data));
    server.addEventListener("close", () => this.onClose(server));
    server.addEventListener("error", () => this.onClose(server));

    return new Response(null, { status: 101, webSocket: client });
  }

  private onMessage(socket: WebSocket, data: unknown): void {
    const verdict = this.limiter.admit(socket);
    if (verdict.kind === "drop") {
      if (verdict.warn) this.send(socket, { type: "error", message: "Slow down." });
      if (verdict.close) this.dropSocket(socket, 4004, "Too many messages");
      return;
    }

    if (this.room === null) return;
    const session = this.sockets.get(socket);
    if (session === undefined) return;

    if (typeof data !== "string") {
      this.send(socket, { type: "error", message: "Malformed message." });
      return;
    }

    const msg = parseFrame(data);
    if (msg === null) {
      this.send(socket, { type: "error", message: "Malformed message." });
      return;
    }

    const now = Date.now();
    const beforeSeq = this.room.eventSeq;
    const result = handleMessage(this.room, session, msg, { now, bits: this.bits, int: this.int });
    this.room = result.room;

    if (result.error !== null) {
      this.send(socket, { type: "error", message: result.error.message, choiceSeats: result.error.choiceSeats });
    }

    if (result.emoji !== null) {
      this.broadcastMessage({ type: "emoji", seat: result.emoji.seat, id: result.emoji.id });
    }

    if (result.broadcast) {
      const events = this.room.eventSeq !== beforeSeq ? this.room.lastEvents : null;
      this.broadcastState(now, events);
    }
  }

  private onClose(socket: WebSocket): void {
    this.dropSocket(socket);
  }

  /** Forget one socket and apply the room effect of losing it (close event or failed send). */
  private dropSocket(socket: WebSocket, closeCode?: number, reason?: string): void {
    const session = this.sockets.get(socket);
    this.sockets.delete(socket);
    this.limiter.forget(socket);
    if (closeCode !== undefined) this.close(socket, closeCode, reason ?? "");
    if (session === undefined) return;

    if (this.room === null) {
      this.stopSweeperIfEmpty();
      return;
    }

    const now = Date.now();
    this.room = leaveRoom(this.room, session, now);
    if (this.sockets.size === 0) {
      // Grace period: keep the room so a lone player can refresh or reconnect.
      this.ensureSweeper();
      return;
    }

    this.broadcastState(now, null);
  }

  private tick(): void {
    if (this.room === null) return;
    const now = Date.now();
    const swept = sweep(this.room, now);
    this.room = swept.room;

    const dueKey = dueRemoveSeats(this.room, now).join(",");
    const promptChanged = dueKey !== this.dueKey;
    this.dueKey = dueKey;
    if (swept.changed) this.dropOrphanSockets();
    if (swept.changed || promptChanged) {
      this.broadcastState(now, null);
    }

    if (shouldEndRoom(this.room, now)) {
      this.endRoom(ENDED_REASON);
    }
  }

  private dropOrphanSockets(): void {
    if (this.room === null) return;
    const sessions = new Set(this.room.members.map((member) => member.session));
    for (const [socket, session] of [...this.sockets.entries()]) {
      if (!sessions.has(session)) {
        this.sockets.delete(socket);
        this.limiter.forget(socket);
        this.close(socket, 1000, "left");
      }
    }
  }

  private endRoom(reason: string): void {
    this.broadcastMessage({ type: "ended", reason });
    for (const socket of [...this.sockets.keys()]) this.close(socket, 4001, "ended");
    this.sockets.clear();
    this.limiter.clear();
    this.room = null;
    this.dueKey = "";
    this.stopSweeper();
  }

  private broadcastState(now: number, events: RoomState["lastEvents"]): void {
    if (this.room === null) return;
    for (const [socket, session] of this.sockets.entries()) {
      this.sendState(socket, session, now, events);
    }
  }

  private sendState(socket: WebSocket, session: string, now: number, events: RoomState["lastEvents"]): void {
    if (this.room === null) return;
    const view = projectState(this.room, session, now);
    if (view === null) return;
    this.send(socket, { type: "state", state: view.state, you: view.you, events });
  }

  private broadcastMessage(message: ServerMessage): void {
    for (const socket of this.sockets.keys()) this.send(socket, message);
  }

  private send(socket: WebSocket, message: ServerMessage): void {
    try {
      socket.send(JSON.stringify(message));
    } catch (error) {
      console.error("WebSocket send failed; dropping socket.", error);
      this.dropSocket(socket, 1011, "error");
    }
  }

  private close(socket: WebSocket, code: number, reason: string): void {
    try {
      socket.close(code, reason);
    } catch (error) {
      console.error("WebSocket close failed.", error);
    }
  }

  private ensureSweeper(): void {
    if (this.sweeper !== null) return;
    this.sweeper = setInterval(() => {
      try {
        this.tick();
      } catch (error) {
        console.error("Room sweeper failed.", error);
      }
    }, SWEEP_EVERY_MS);
  }

  private stopSweeper(): void {
    if (this.sweeper === null) return;
    clearInterval(this.sweeper);
    this.sweeper = null;
  }

  private stopSweeperIfEmpty(): void {
    if (this.sockets.size === 0) this.stopSweeper();
  }
}
