import { isValidRoomCode } from "../shared/room/util";

export type Route =
  | { name: "home" }
  | { name: "room"; code: string }
  | { name: "devboard" }
  | { name: "notfound" };

export function parseRoute(pathname: string): Route {
  if (pathname === "/" || pathname === "") return { name: "home" };
  if (pathname === "/dev/board" || pathname === "/dev/board/") return { name: "devboard" };
  const match = pathname.match(/^\/r\/([^/]+)\/?$/);
  if (match) {
    const code = isValidRoomCode(match[1] ?? "");
    if (code !== null) return { name: "room", code };
  }
  return { name: "notfound" };
}

export function navigate(path: string): void {
  if (window.location.pathname === path) return;
  window.history.pushState({}, "", path);
  window.dispatchEvent(new PopStateEvent("popstate"));
}
