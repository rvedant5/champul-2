import { describe, expect, it } from "vitest";

import { parseJoinParams } from "./params";

const parse = (query: string) => parseJoinParams(new URL(`https://example.test/ws/ABCD${query}`));

describe("parseJoinParams", () => {
  it("defaults to guest, no create, no optional fields", () => {
    expect(parse("")).toEqual({ ok: true, create: false, req: { name: "Guest", seat: undefined, role: undefined, session: undefined } });
  });

  it("reads create flag, name, seat, role and session", () => {
    const result = parse("?create=1&name=Rv&seat=2&role=spectator&session=abc123");
    expect(result).toEqual({ ok: true, create: true, req: { name: "Rv", seat: 2, role: "spectator", session: "abc123" } });
  });

  it("sanitizes the name", () => {
    const result = parse("?name=%20%20A%00B%20%20");
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.req.name).toBe("AB");
  });

  it("rejects bad seat values", () => {
    expect(parse("?seat=4")).toEqual({ ok: false, error: "Bad seat." });
    expect(parse("?seat=-1")).toEqual({ ok: false, error: "Bad seat." });
    expect(parse("?seat=01")).toEqual({ ok: false, error: "Bad seat." });
    expect(parse("?seat=x")).toEqual({ ok: false, error: "Bad seat." });
  });

  it("rejects bad roles and sessions", () => {
    expect(parse("?role=player")).toEqual({ ok: false, error: "Bad role." });
    expect(parse("?session=")).toEqual({ ok: false, error: "Bad session." });
    expect(parse("?session=" + "a".repeat(33))).toEqual({ ok: false, error: "Bad session." });
  });
});
