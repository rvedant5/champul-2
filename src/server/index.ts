import { isValidRoomCode } from "../shared/room/util";
import { RoomDO, type Env } from "./room-do";

export { RoomDO };
export type { Env };

const text = (body: string, status: number): Response => new Response(body, { status });

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/api/health") {
      if (request.method !== "GET") {
        return new Response("Method Not Allowed", {
          status: 405,
          headers: { Allow: "GET" },
        });
      }
      return Response.json({ ok: true, name: "champul2" });
    }

    const wsMatch = url.pathname.match(/^\/ws\/([^/]+)\/?$/);
    if (wsMatch) {
      const code = isValidRoomCode(wsMatch[1] ?? "");
      if (code === null) return text("Bad room code.", 400);

      if (request.method !== "GET" || request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
        return text("Expected a WebSocket upgrade request.", 426);
      }

      const roomUrl = new URL(request.url);
      roomUrl.pathname = `/ws/${code}`;
      const id = env.ROOMS.idFromName(code);
      return env.ROOMS.get(id).fetch(new Request(roomUrl.toString(), request));
    }

    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
