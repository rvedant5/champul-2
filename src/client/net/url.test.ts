import { describe, expect, it } from "vitest";
import { buildWsUrl } from "./url";

describe("buildWsUrl", () => {
  it("builds a create/join url with params", () => {
    const url = buildWsUrl("https://champul2.champul.workers.dev", "ABCD", {
      name: "Rv", seat: 2, create: true, session: "sess1",
    });
    expect(url).toBe("wss://champul2.champul.workers.dev/ws/ABCD?name=Rv&seat=2&session=sess1&create=1");
  });
  it("uses ws for http and supports spectator", () => {
    const url = buildWsUrl("http://localhost:5173", "WXYZ", { name: "Guest", role: "spectator" });
    expect(url).toBe("ws://localhost:5173/ws/WXYZ?name=Guest&role=spectator");
  });
});
