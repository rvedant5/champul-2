import { describe, expect, it } from "vitest";
import { parseRoute } from "./router";

describe("parseRoute", () => {
  it("routes home, room and dev board", () => {
    expect(parseRoute("/")).toEqual({ name: "home" });
    expect(parseRoute("/r/abcd")).toEqual({ name: "room", code: "ABCD" });
    expect(parseRoute("/dev/board")).toEqual({ name: "devboard" });
    expect(parseRoute("/dev/board/")).toEqual({ name: "devboard" });
  });

  it("rejects bad room codes", () => {
    expect(parseRoute("/r/abc")).toEqual({ name: "notfound" });
    expect(parseRoute("/r/ab-c")).toEqual({ name: "notfound" });
  });
});
