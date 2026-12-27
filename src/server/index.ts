import { isValidRoomCode } from "../shared/room/util";
import { RoomDO, type Env } from "./room-do";
import { CreateLimiter, joinUrlTooLong, originAllowed, withSecurityHeaders } from "./security";

export { RoomDO };
export type { Env };

const text = (body: string, status: number, extra?: Record<string, string>): Response =>
  new Response(body, { status, headers: extra });

// Best-effort per Worker instance: isolates never share this memory, so it only
// blunts bursts that keep reaching the same instance.
const createLimiter = new CreateLimiter();

async function handle(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);

  if (url.pathname === "/api/health") {
    if (request.method !== "GET") return text("Method Not Allowed", 405, { Allow: "GET" });
    return Response.json({
      ok: true,
      name: "champul2",
      version: env.VERSION ?? "dev",
      build: env.BUILD ?? "dev",
    });
  }

  const wsMatch = url.pathname.match(/^\/ws\/([^/]+)\/?$/);
  if (wsMatch) {
    const code = isValidRoomCode(wsMatch[1] ?? "");
    if (code === null) return text("Bad room code.", 400);
    if (joinUrlTooLong(request.url)) return text("Join URL too long.", 400);
    if (!originAllowed(request.headers.get("Origin"), request.url)) return text("Bad origin.", 403);

    if (request.method !== "GET" || request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
      return text("Expected a WebSocket upgrade request.", 426);
    }

    if (url.searchParams.get("create") === "1") {
      const ip = request.headers.get("CF-Connecting-IP") ?? "unknown";
      if (!createLimiter.allow(ip)) return text("Too many rooms. Wait a minute and try again.", 429);
    }

    const roomUrl = new URL(request.url);
    roomUrl.pathname = `/ws/${code}`;
    const id = env.ROOMS.idFromName(code);
    return env.ROOMS.get(id).fetch(new Request(roomUrl.toString(), request));
  }

  return env.ASSETS.fetch(request);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    return withSecurityHeaders(await handle(request, env));
  },
} satisfies ExportedHandler<Env>;
