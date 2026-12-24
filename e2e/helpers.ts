import { expect, type Browser, type BrowserContext, type Locator, type Page } from "@playwright/test";

export { HOME_SOURCE, clickSourceThenDestIfNeeded, ownSeat, rollAndMoveOwnHome, rollAndMoveSelectedToken, rollAndMoveToken } from "./roll";
export { assertWalkSamples, readWalkSamples, startWalkSampling, type WalkSample } from "./walk";

export async function gotoHome(page: Page): Promise<void> {
  await page.goto("/");
  await expect(page.getByTestId("create-room")).toBeVisible();
}

export async function createRoomOnPage(page: Page, name: string): Promise<string> {
  await gotoHome(page);
  await page.getByTestId("name-input").fill(name);
  await page.getByTestId("create-room").click();
  await expect(page).toHaveURL(/\/r\/[A-Z2-9]{4}\?create=1/);
  const code = page.url().match(/\/r\/([A-Z2-9]{4})/)?.[1];
  if (!code) throw new Error(`room code not found in ${page.url()}`);
  return code;
}

export async function confirmSeat(page: Page, seat: number | "any" | "spectator"): Promise<void> {
  const id = seat === "any" ? "seat-any" : seat === "spectator" ? "spectate" : `seat-${seat}`;
  await page.getByTestId(id).click();
  await expect(page.getByTestId("connection-pill")).toHaveText("connected", { timeout: 15000 });
}

export async function joinRoom(page: Page, baseURL: string, code: string, name: string, seat: number | "any" | "spectator"): Promise<void> {
  await page.goto(`${baseURL}/r/${code}`);
  await expect(page.getByTestId("seat-any")).toBeVisible();
  await page.getByTestId("name-input").fill(name);
  await confirmSeat(page, seat);
}

export async function waitForLobby(page: Page): Promise<void> {
  // start-match is host-only; lobby-card is present for host, guest, and spectator.
  await expect(page.locator(".lobby-card")).toBeVisible({ timeout: 15000 });
  await expect(page.getByTestId("connection-pill")).toHaveText("connected", { timeout: 15000 });
}

export async function startMatch(host: Page): Promise<void> {
  await expect(host.getByTestId("start-match")).toBeEnabled({ timeout: 15000 });
  await host.getByTestId("start-match").click();
}

export async function waitForPlay(page: Page): Promise<void> {
  await expect(page.getByTestId("roll-button")).toBeVisible({ timeout: 15000 });
}

export interface RoomPage {
  context: BrowserContext;
  page: Page;
  errors: string[];
}

export interface CreatedRoom extends RoomPage {
  code: string;
}

export async function createRoom(
  browser: Browser,
  name = "Host",
  seat: number | "any" = "any",
): Promise<CreatedRoom> {
  const context = await browser.newContext();
  const page = await context.newPage();
  const errors = await attachConsoleErrors(page);
  const code = await createRoomOnPage(page, name);
  await confirmSeat(page, seat);
  await waitForLobby(page);
  return { context, page, code, errors };
}

export async function joinByLink(
  browser: Browser,
  url: string,
  seat: number | "spectate" | "any",
  name?: string,
): Promise<RoomPage> {
  const context = await browser.newContext();
  const page = await context.newPage();
  const errors = await attachConsoleErrors(page);
  await page.goto(url);
  await expect(page.getByTestId("seat-any")).toBeVisible({ timeout: 15000 });
  if (name !== undefined) await page.getByTestId("name-input").fill(name);
  const id = seat === "any" ? "seat-any" : seat === "spectate" ? "spectate" : `seat-${seat}`;
  await page.getByTestId(id).click();
  return { context, page, errors };
}

export async function leaveTemporarily(page: Page): Promise<void> {
  await page.goto("about:blank");
}

export async function comeBack(page: Page): Promise<void> {
  await page.goBack();
}

const cleanSeatName = (value: string): string => value.replace(/\s*\(you\)\s*$/, "").trim();

export async function currentTurnSeat(page: Page): Promise<number> {
  const read = async (): Promise<number> => {
    const banner = page.getByTestId("turn-banner");
    if (!(await banner.isVisible())) return -1;
    const turnName = cleanSeatName(await banner.locator(".turn-name").innerText());
    if (turnName.length === 0) return -1;
    for (let seat = 0; seat < 4; seat += 1) {
      const nameEl = page.getByTestId(`seat-card-${seat}`).locator(".player-name");
      if (!(await nameEl.isVisible())) continue;
      if (cleanSeatName(await nameEl.innerText()) === turnName) return seat;
    }
    return -1;
  };
  await expect.poll(read, { timeout: 15000, message: "turn banner matches a seat card" }).not.toBe(-1);
  const seat = await read();
  if (seat < 0) throw new Error("current turn seat not found");
  return seat;
}

interface TurnSnapshot {
  myTurn: boolean;
  rollEnabled: boolean;
  keepApart: boolean;
  captureChoice: boolean;
  selectable: string[];
  destinations: string[];
  optional: string[];
  core: string;
  signature: string;
  uiSig: string;
  logSig: string;
}

async function readTurnSnapshot(page: Page): Promise<TurnSnapshot> {
  return page.evaluate(() => {
    const banner = document.querySelector('[data-testid="turn-banner"]');
    const myTurn = banner !== null && banner.classList.contains("yours");
    const roll = document.querySelector('[data-testid="roll-button"]') as HTMLButtonElement | null;
    const rollEnabled = roll !== null && !roll.disabled;
    const chips = Array.from(document.querySelectorAll('[data-testid^="bank-chip-"]')).map((el) => {
      const chip = el as HTMLButtonElement;
      return `${el.getAttribute("data-testid")}:${chip.disabled ? "d" : "o"}:${el.className}`;
    });
    const selectable = Array.from(document.querySelectorAll(".board-tile.selectable")).map(
      (el) => el.getAttribute("data-testid") ?? "",
    );
    const destinations = Array.from(
      document.querySelectorAll(".board-tile.dest-move, .board-tile.dest-capture, .board-tile.dest-goal, .board-tile.dest-choice"),
    ).map((el) => `${el.getAttribute("data-testid")}:${el.className}`);
    const keepApart = Array.from(document.querySelectorAll("button")).some(
      (button) => button.textContent?.trim() === "Keep apart",
    );
    const captureChoice = document.querySelectorAll(".capture-choice").length > 0;
    const optional = Array.from(document.querySelectorAll(".action-buttons .quiet-row button")).map(
      (button) => button.textContent?.trim() ?? "",
    );
    const tokens = Array.from(document.querySelectorAll('[data-testid^="token-"]')).map(
      (el) => `${el.getAttribute("data-testid")}@${el.getAttribute("data-source-row")},${el.getAttribute("data-source-col")}`,
    );
    const killScene = document.querySelector('[data-testid="kill-scene"]') !== null;
    const bannerClass = banner?.className ?? "";
    const bannerText = banner?.textContent ?? "";
    const rollState = roll === null ? "no-roll" : `${roll.disabled ? "off" : "on"}:${roll.textContent ?? ""}`;
    const core = [bannerClass, bannerText, rollState, chips.join(","), tokens.join("|")].join(";");
    const logSig = Array.from(document.querySelectorAll('[data-testid="log-line"]'))
      .map((el) => el.textContent ?? "")
      .join("\n");
    const uiSig = [
      core,
      selectable.join(","),
      destinations.join(","),
      keepApart ? "apart" : "",
      captureChoice ? "capture" : "",
      optional.join(","),
    ].join(";");
    const signature = [uiSig, killScene ? "kill" : ""].join(";");
    return {
      myTurn,
      rollEnabled,
      keepApart,
      captureChoice,
      selectable,
      destinations,
      optional,
      core,
      signature,
      uiSig,
      logSig,
    };
  });
}

async function skipKillScene(page: Page): Promise<void> {
  const kill = page.getByTestId("kill-scene");
  if (await kill.isVisible()) {
    await kill.click({ timeout: 5000 });
    await expect(kill).toBeHidden({ timeout: 5000 });
  }
}

async function clickOrSkip(page: Page, target: Locator): Promise<boolean> {
  try {
    await target.click({ timeout: 4000 });
    return true;
  } catch (err) {
    if (!/Timeout/i.test(String(err))) throw err;
    // A kill cutscene can mount while a click waits for actionability, or the state can move on.
    // Dismiss any cutscene and let the caller re-read the board instead of retrying a stale target.
    await skipKillScene(page);
    return false;
  }
}

export async function takeTurn(page: Page): Promise<void> {
  const banner = page.getByTestId("turn-banner");
  await expect(banner).toHaveClass(/yours/, { timeout: 15000 });
  for (let attempts = 0; attempts < 80; attempts += 1) {
    await skipKillScene(page);
    const state = await readTurnSnapshot(page);
    if (!state.myTurn) return;

    let target: Locator | null = null;
    let effect: "server" | "decline" | "local" = "server";
    if (state.captureChoice) {
      target = page.locator(".capture-choice").first();
    } else if (state.keepApart) {
      target = page.getByRole("button", { name: "Keep apart" });
      effect = "decline";
    } else if (state.rollEnabled) {
      target = page.getByTestId("roll-button");
    } else if (state.destinations.length > 0) {
      target = page.locator(".board-tile.dest-move, .board-tile.dest-capture, .board-tile.dest-goal, .board-tile.dest-choice").first();
    } else if (state.selectable.length > 0) {
      target = page.locator(".board-tile.selectable").first();
      effect = "local";
    } else if (state.optional.length > 0) {
      target = page.locator(".action-buttons .quiet-row button").first();
    }
    if (target === null) {
      throw new Error(
        `takeTurn: no action (roll=${state.rollEnabled}, selectable=${state.selectable.length}, destinations=${state.destinations.length})`,
      );
    }

    const clicked = await clickOrSkip(page, target);
    if (!clicked) continue;

    if (effect === "local") {
      await expect.poll(async () => {
        const next = await readTurnSnapshot(page);
        return !next.myTurn || next.uiSig !== state.uiSig;
      }, { timeout: 15000, message: "waiting for the selection to land" }).toBe(true);
    } else if (effect === "decline") {
      await expect.poll(async () => {
        const next = await readTurnSnapshot(page);
        return !next.myTurn || !next.keepApart || next.logSig !== state.logSig;
      }, { timeout: 15000, message: "waiting for the merge decision to land" }).toBe(true);
    } else {
      await expect.poll(async () => {
        const next = await readTurnSnapshot(page);
        return !next.myTurn || next.logSig !== state.logSig;
      }, { timeout: 15000, message: "waiting for the action to land" }).toBe(true);
    }
  }
  throw new Error("takeTurn: turn did not end within 80 action attempts");
}

export async function actorPage(pages: Page[]): Promise<Page> {
  await expect.poll(async () => {
    for (const p of pages) {
      const btn = p.getByTestId("roll-button");
      if (await btn.isVisible().catch(() => false)) {
        const enabled = await btn.isEnabled().catch(() => false);
        if (enabled) return pages.indexOf(p);
      }
    }
    return -1;
  }, { timeout: 15000, message: "no actor page with enabled roll" }).not.toBe(-1);
  for (const p of pages) {
    const btn = p.getByTestId("roll-button");
    if (await btn.isVisible().catch(() => false) && await btn.isEnabled().catch(() => false)) return p;
  }
  throw new Error("actor page not found");
}

export async function attachConsoleErrors(page: Page): Promise<string[]> {
  // E2E must not depend on sound: start every test page muted.
  await page.addInitScript(() => {
    try { window.localStorage.setItem("champul2:muted", "1"); } catch { /* e2e init best effort */ }
  });
  const errs: string[] = [];
  page.on("pageerror", (err) => errs.push(String(err)));
  page.on("console", (msg) => { if (msg.type() === "error") errs.push(msg.text()); });
  return errs;
}