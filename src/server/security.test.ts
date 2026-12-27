import { describe, expect, it } from "vitest";

import {
  CSP_HEADER,
  CreateLimiter,
  SECURITY_HEADERS,
  joinUrlTooLong,
  originAllowed,
  withSecurityHeaders,
} from "./security";

describe("security headers", () => {
  it("uses the exact header set requested for the site", () => {
    expect(SECURITY_HEADERS).toEqual({
      "Content-Security-Policy":
        "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self' wss: ; font-src 'self'; frame-ancestors 'none'; base-uri 'none'",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
    });
    expect(SECURITY_HEADERS["Content-Security-Policy"]).toBe(CSP_HEADER);
  });

  it("wraps a normal response, keeps status and body, and adds headers", async () => {
    const original = new Response("hello", { status: 404, headers: { "X-Keep": "yes" } });
    const wrapped = withSecurityHeaders(original);

    expect(wrapped.status).toBe(404);
    expect(await wrapped.text()).toBe("hello");
    expect(wrapped.headers.get("X-Keep")).toBe("yes");
    expect(wrapped.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(wrapped.headers.get("Referrer-Policy")).toBe("no-referrer");
    expect(wrapped.headers.get("Permissions-Policy")).toBe("camera=(), microphone=(), geolocation=()");
    expect(wrapped.headers.get("Content-Security-Policy")).toBe(CSP_HEADER);
  });

  it("leaves WebSocket upgrade responses untouched", () => {
    const upgrade = { webSocket: {} } as unknown as Response;
    expect(withSecurityHeaders(upgrade)).toBe(upgrade);
  });
});

describe("originAllowed", () => {
  it("allows a missing Origin for non-browser clients", () => {
    expect(originAllowed(null, "https://champul2.champul.workers.dev/ws/ABCD")).toBe(true);
  });

  it("allows the site's own origin", () => {
    expect(originAllowed("https://champul2.champul.workers.dev", "https://champul2.champul.workers.dev/ws/ABCD")).toBe(true);
    expect(originAllowed("https://example.test:443", "https://example.test/ws/ABCD?create=1")).toBe(true);
  });

  it("rejects other origins and malformed Origin values", () => {
    expect(originAllowed("https://evil.test", "https://champul2.champul.workers.dev/ws/ABCD")).toBe(false);
    expect(originAllowed("http://champul2.champul.workers.dev", "https://champul2.champul.workers.dev/ws/ABCD")).toBe(false);
    expect(originAllowed("null", "https://champul2.champul.workers.dev/ws/ABCD")).toBe(false);
    expect(originAllowed("not a url", "https://champul2.champul.workers.dev/ws/ABCD")).toBe(false);
  });
});

describe("join URL length", () => {
  it("rejects URLs longer than 512 characters", () => {
    const base = "https://champul2.champul.workers.dev/ws/ABCD?name=";
    const pad = (length: number) => base + "a".repeat(length - base.length);
    expect(joinUrlTooLong(pad(512))).toBe(false);
    expect(joinUrlTooLong(pad(513))).toBe(true);
  });
});

describe("CreateLimiter", () => {
  it("allows 10 room creates per IP per minute", () => {
    let now = 0;
    const limiter = new CreateLimiter(() => now);
    for (let i = 0; i < 10; i += 1) expect(limiter.allow("1.2.3.4")).toBe(true);
    expect(limiter.allow("1.2.3.4")).toBe(false);
    expect(limiter.allow("5.6.7.8")).toBe(true);
  });

  it("frees a slot once the oldest create is a minute old", () => {
    let now = 0;
    const limiter = new CreateLimiter(() => now);
    for (let i = 0; i < 10; i += 1) {
      expect(limiter.allow("1.2.3.4")).toBe(true);
      now += 1000;
    }
    expect(limiter.allow("1.2.3.4")).toBe(false);
    now = 60_000;
    expect(limiter.allow("1.2.3.4")).toBe(true);
    expect(limiter.allow("1.2.3.4")).toBe(false);
  });
});
