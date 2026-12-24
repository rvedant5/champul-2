import { expect, type BrowserContext, type Page } from "@playwright/test";

export const HOME_SOURCE: Record<number, [number, number]> = {
  0: [0, 2],
  1: [2, 4],
  2: [4, 2],
  3: [2, 0],
};

export async function gotoHome(page: Page): Promise<void> {
  await page.goto("/");
  await expect(page.getByTestId("create-room")).toBeVisible();
}

export async function createRoom(page: Page, name: string): Promise<string> {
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

export async function ownSeat(page: Page): Promise<number> {
  const seat = await page.locator('[data-testid^="token-"].own').first().getAttribute("data-seat");
  if (seat === null) throw new Error("own seat not found");
  const n = Number(seat);
  if (!Number.isInteger(n) || n < 0 || n > 3) throw new Error(`bad own seat ${seat}`);
  return n;
}

export async function clickSourceThenDestIfNeeded(page: Page, sourceRow: number, sourceCol: number): Promise<void> {
  await page.getByTestId(`tile-${sourceRow}-${sourceCol}`).click({ timeout: 10000 });
  const dest = page.locator(".board-tile.dest-move, .board-tile.dest-capture, .board-tile.dest-goal, .board-tile.dest-choice").first();
  const appeared = await dest.waitFor({ state: "visible", timeout: 1200 }).then(() => true).catch(() => false);
  if (appeared) {
    await dest.click({ timeout: 10000 });
  }
}

export async function rollAndMoveOwnHome(page: Page): Promise<{ seat: number; tokenId: string }> {
  const seat = await ownSeat(page);
  const home = HOME_SOURCE[seat];
  const token = page.locator(`[data-testid^="token-"][data-seat="${seat}"]`).first();
  const tokenId = await token.getAttribute("data-testid");
  if (!tokenId) throw new Error("own token not found");
  await expect(page.getByTestId("roll-button")).toBeEnabled({ timeout: 15000 });
  await page.getByTestId("roll-button").click();
  await expect(page.locator('[data-testid^="bank-chip-"]').first()).toBeVisible({ timeout: 10000 });
  await clickSourceThenDestIfNeeded(page, home[0], home[1]);
  return { seat, tokenId };
}

export async function rollAndMoveSelectedToken(page: Page, tokenTestId: string): Promise<void> {
  const token = page.getByTestId(tokenTestId);
  await expect(token).toBeVisible({ timeout: 10000 });
  const src = await token.evaluate((el) => ({
    row: el.getAttribute("data-source-row"),
    col: el.getAttribute("data-source-col"),
  }));
  if (src.row === null || src.col === null) throw new Error("token source coords missing");
  await expect(page.getByTestId("roll-button")).toBeEnabled({ timeout: 15000 });
  await page.getByTestId("roll-button").click();
  await expect(page.locator('[data-testid^="bank-chip-"]').first()).toBeVisible({ timeout: 10000 });
  await clickSourceThenDestIfNeeded(page, Number(src.row), Number(src.col));
}

export async function rollAndMoveToken(page: Page, tokenTestId: string): Promise<void> {
  const roll = page.getByTestId("roll-button");
  await expect(roll).toBeEnabled({ timeout: 15000 });
  await roll.click();
  await expect(page.locator('[data-testid^="bank-chip-"]').first()).toBeVisible({ timeout: 10000 });
  // click the token's current tile by clicking token center (token sits on tile)
  await page.getByTestId(tokenTestId).click({ timeout: 10000, force: true });
}

export type WalkSample = {
  t: number;
  page: string;
  token: string;
  seat: string | null;
  rect: { x: number; y: number; width: number; height: number };
  boardRect: { x: number; y: number; width: number; height: number };
  opacity: number;
  visibility: string;
  display: string;
  centerInViewport: boolean;
  hitInside: boolean;
  hitToken: string | null;
  inBoard: boolean;
  slimeVisible: boolean;
  spriteReady: boolean;
  spriteFrameInSheet: boolean;
  spriteBg: string;
  slimeOpacity: number;
  slimeRect: { width: number; height: number };
};

export async function startWalkSampling(page: Page, label: string, durationMs: number): Promise<void> {
  // Bring the board that owns walking tokens into view before sampling (dev page has two boards).
  await page.locator(".board-stage").last().scrollIntoViewIfNeeded();
  await page.evaluate(({ label, durationMs }) => {
    const w = window as any;
    w.__walkSamples = w.__walkSamples || {};
    w.__walkDone = w.__walkDone || {};
    w.__walkSamples[label] = [];
    w.__walkDone[label] = false;
    const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
    void (async () => {
      const start = performance.now();
      while (performance.now() - start < durationMs) {
        const walkers = Array.from(document.querySelectorAll('[data-testid^="token-"][data-walking="true"]'));
        if (walkers.length > 0) {
          for (const el of walkers) {
            // Dev board has two boards; measure against the one that owns this walking token.
            const boardEl = el.closest(".board-frame-wrap") ?? document.querySelector(".board-frame-wrap");
            if (!boardEl) continue;
            const b = boardEl.getBoundingClientRect();
            const r = el.getBoundingClientRect();
            const cs = getComputedStyle(el);
            const cx = r.left + r.width / 2;
            const cy = r.top + r.height / 2;
            const vv = window.visualViewport;
            const vw = vv ? vv.width : window.innerWidth;
            const vh = vv ? vv.height : window.innerHeight;
            const centerInViewport = cx >= 0 && cx <= vw && cy >= 0 && cy <= vh;
            const hit = document.elementFromPoint(cx, cy);
            const hitToken = hit?.closest('[data-testid^="token-"]')?.getAttribute("data-testid") ?? null;
            const inBoard = r.left >= b.left - b.width / 5 && r.top >= b.top - b.height / 5 && r.right <= b.right + b.width / 5 && r.bottom <= b.bottom + b.height / 5;
            const tokenId = el.getAttribute("data-testid");
            const cxIn = cx >= r.left && cx <= r.right && cy >= r.top && cy <= r.bottom;
            const hitIsToken = hitToken === tokenId;
            const hitIsTile = !!hit?.closest('[data-testid^="tile-"]');
            const stack = (document.elementsFromPoint ? document.elementsFromPoint(cx, cy) : [hit]).filter(Boolean) as Element[];
            const stackHasToken = stack.some((n) => n.closest?.('[data-testid^="token-"]')?.getAttribute("data-testid") === tokenId);
            // Slime sprite diagnostics: catch an off-sheet frame or an unloaded/paint-starved sheet.
            const slime = el.querySelector(".slime") as HTMLElement | null;
            const strip = slime?.querySelector(".slime-strip") as HTMLElement | null;
            const slimeCs = slime ? getComputedStyle(slime) : null;
            const stripCs = strip ? getComputedStyle(strip) : null;
            const spriteBg = stripCs ? stripCs.backgroundImage : "none";
            const slimeRect = slime ? slime.getBoundingClientRect() : { width: 0, height: 0 };
            const slimeOpacity = slimeCs ? Number.parseFloat(slimeCs.opacity || "1") : 0;
            // data-sprite-ready is set by preload/onload; a freshly mounted probe can lag a frame even when sheet is decoded.
            const spriteReady = !!slime
              && slime.getAttribute("data-sprite-ready") === "true"
              && !slime.classList.contains("slime-loading")
              && spriteBg.startsWith("url(");
            let spriteFrameInSheet = false;
            if (strip && stripCs && slimeCs) {
              try {
                const startX = Number.parseFloat(slimeCs.getPropertyValue("--slime-start-x"));
                const shift = Number.parseFloat(slimeCs.getPropertyValue("--slime-shift"));
                const matrix = new DOMMatrixReadOnly(stripCs.transform);
                spriteFrameInSheet = Number.isFinite(startX) && Number.isFinite(shift)
                  && matrix.m41 >= startX + shift - 1 && matrix.m41 <= startX + 1;
              } catch { /* transform unreadable -> fail the sample */ }
            }
            const slimeVisible = spriteReady && spriteFrameInSheet
              && slimeOpacity >= 0.9
              && !!slimeCs && slimeCs.visibility === "visible" && slimeCs.display !== "none"
              && slimeRect.width > 0 && slimeRect.height > 0;
            w.__walkSamples[label].push({
              t: Math.round(performance.now() - start),
              page: label,
              token: tokenId,
              seat: el.getAttribute("data-seat"),
              rect: { x: r.x, y: r.y, width: r.width, height: r.height },
              boardRect: { x: b.x, y: b.y, width: b.width, height: b.height },
              opacity: Number.parseFloat(cs.opacity || "1"),
              visibility: cs.visibility,
              display: cs.display,
              centerInRect: cxIn,
              centerInViewport,
              hitInside: hitIsToken || stackHasToken || (cxIn && hitIsTile),
              hitToken,
              inBoard,
              slimeVisible,
              spriteReady,
              spriteFrameInSheet,
              spriteBg,
              slimeOpacity,
              slimeRect: { width: slimeRect.width, height: slimeRect.height },
            });
          }
        }
        await sleep(50);
      }
      w.__walkDone[label] = true;
    })();
  }, { label, durationMs });
}

export async function readWalkSamples(page: Page, label: string, durationMs: number): Promise<WalkSample[]> {
  await page.waitForTimeout(durationMs + 150);
  return await page.evaluate((label) => {
    const w = window as any;
    return (w.__walkSamples && w.__walkSamples[label]) ? w.__walkSamples[label] : [];
  }, label) as WalkSample[];
}

export function assertWalkSamples(samples: WalkSample[], label: string): void {
  expect(samples.length, `${label} should have walking samples`).toBeGreaterThanOrEqual(3);
  const bad = samples.filter((s) =>
    s.rect.width <= 0 ||
    s.rect.height <= 0 ||
    !s.inBoard ||
    s.opacity < 0.9 ||
    s.visibility !== "visible" ||
    s.display === "none" ||
    (s.centerInViewport && !s.hitInside) ||
    !s.slimeVisible,
  );
  expect(bad, `${label} bad walk samples: ${JSON.stringify(bad.slice(0, 3))}`).toEqual([]);
}

export async function dismissErrors(page: Page): Promise<void> {
  // no-op placeholder; keep helper small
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