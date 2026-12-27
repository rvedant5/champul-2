import { CONFIG } from "../shared/config";

export const CSP_HEADER =
  "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self' wss: ; font-src 'self'; frame-ancestors 'none'; base-uri 'none'";

export const SECURITY_HEADERS: Readonly<Record<string, string>> = {
  "Content-Security-Policy": CSP_HEADER,
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
};

/** Attach site security headers to every response except WebSocket upgrades. */
export function withSecurityHeaders(response: Response): Response {
  if (response.webSocket) return response;
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) headers.set(name, value);
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

/** A missing Origin is allowed (node smoke tests); a present Origin must match the site. */
export function originAllowed(origin: string | null, requestUrl: string): boolean {
  if (origin === null) return true;
  try {
    return new URL(origin).origin === new URL(requestUrl).origin;
  } catch {
    return false;
  }
}

export function joinUrlTooLong(requestUrl: string): boolean {
  return requestUrl.length > CONFIG.MAX_JOIN_URL_CHARS;
}

/**
 * Best-effort per-IP room-create limit. Worker memory is per instance, so this
 * only blunts bursts that reach the same instance; it is not a global quota.
 */
export class CreateLimiter {
  private readonly hits = new Map<string, number[]>();

  constructor(private readonly clock: () => number = Date.now) {}

  allow(ip: string): boolean {
    const now = this.clock();
    const cutoff = now - CONFIG.CREATE_WINDOW_MS;
    const recent = (this.hits.get(ip) ?? []).filter((at) => at > cutoff);

    if (recent.length >= CONFIG.MAX_CREATE_ROOMS_PER_MINUTE) {
      this.hits.set(ip, recent);
      return false;
    }

    recent.push(now);
    this.hits.set(ip, recent);
    if (this.hits.size > 1000) this.prune(now);
    return true;
  }

  private prune(now: number): void {
    const cutoff = now - CONFIG.CREATE_WINDOW_MS;
    for (const [ip, times] of this.hits) {
      if (!times.some((at) => at > cutoff)) this.hits.delete(ip);
    }
  }
}
