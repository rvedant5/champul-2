import { test, expect, type Page } from "@playwright/test";
import { attachConsoleErrors, confirmSeat, createRoomOnPage, waitForLobby } from "./helpers";
import { cleanErrors } from "./common";

async function openLobby(page: Page): Promise<string> {
  const code = await createRoomOnPage(page, "Host");
  await confirmSeat(page, "any");
  await waitForLobby(page);
  return code;
}

async function expectLobbyFits(page: Page, label: string): Promise<void> {
  await page.waitForTimeout(150);
  const result = await page.evaluate(() => {
    const fit = document.querySelector(".lobby-fit");
    if (!(fit instanceof HTMLElement)) return null;
    const frame = fit.getBoundingClientRect();
    const viewW = window.innerWidth;
    const viewH = window.innerHeight;
    const ids = ["copy-invite", "start-match", "leave-room", "mute-button", "connection-pill", "app-version"];
    const controls = ids.map((id) => {
      const el = document.querySelector(`[data-testid="${id}"]`);
      if (!(el instanceof HTMLElement)) return { id, ok: false };
      const box = el.getBoundingClientRect();
      const ok = box.width > 0 && box.height > 0
        && box.left >= -1 && box.top >= -1 && box.right <= viewW + 1 && box.bottom <= viewH + 1;
      return { id, ok };
    });
    return {
      scrollW: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
      scrollH: Math.max(document.documentElement.scrollHeight, document.body.scrollHeight),
      viewW,
      viewH,
      frameLeft: frame.left,
      frameTop: frame.top,
      frameRight: frame.right,
      frameBottom: frame.bottom,
      controls,
    };
  });

  expect(result, `lobby layout missing at ${label}`).not.toBeNull();
  if (!result) return;
  expect(result.scrollW, `no horizontal scroll at ${label}`).toBeLessThanOrEqual(result.viewW + 1);
  expect(result.scrollH, `no vertical scroll at ${label}`).toBeLessThanOrEqual(result.viewH + 1);
  expect(result.frameLeft, `frame left at ${label}`).toBeGreaterThanOrEqual(-1);
  expect(result.frameTop, `frame top at ${label}`).toBeGreaterThanOrEqual(-1);
  expect(result.frameRight, `frame right at ${label}`).toBeLessThanOrEqual(result.viewW + 1);
  expect(result.frameBottom, `frame bottom at ${label}`).toBeLessThanOrEqual(result.viewH + 1);
  for (const control of result.controls) {
    expect(control.ok, `${control.id} visible inside viewport at ${label}`).toBe(true);
  }
}

test("waiting room matches landing chrome, copy, seat states and dock controls", async ({ page }) => {
  const errs = await attachConsoleErrors(page);
  const code = await openLobby(page);

  await expect(page.locator(".lobby-screen")).toBeVisible();
  await expect(page.locator(".lobby-card")).toBeVisible();
  await expect(page.locator(".lobby-title")).toHaveText(code);
  await expect(page.locator(".lobby-eyebrow")).toHaveText("Waiting for players");
  await expect(page.locator(".lobby-tagline")).toContainText("Share the code. Gather your friends.");
  await expect(page.locator(".lobby-header")).toContainText("Host");
  await expect(page.getByTestId("mute-button")).toBeVisible();
  await expect(page.locator(".lobby-screen .player-card")).toHaveCount(4);
  await expect(page.locator(".lobby-screen .player-card:not(.empty)")).toHaveCount(1);
  await expect(page.locator(".lobby-screen .player-card .slime[role=\"img\"]")).toHaveCount(1);
  await expect(page.locator(".lobby-screen .player-card [data-testid=\"host-badge\"]")).toBeVisible();
  await expect(page.getByTestId("copy-invite")).toHaveText("Copy invite link");
  await expect(page.getByTestId("start-match")).toBeVisible();
  await expect(page.getByTestId("start-match")).toBeDisabled();
  await expect(page.locator(".lobby-action")).toContainText("Need at least 2 players.");
  await expect(page.getByTestId("connection-pill")).toHaveText("connected");
  await expect(page.locator(".lobby-howto summary")).toHaveText("How to play");

  await page.getByTestId("leave-room").click();
  const dialog = page.getByRole("dialog", { name: "Leave room?" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Stay" }).click();
  await expect(dialog).toHaveCount(0);

  const bad = cleanErrors(errs, { socket: true });
  expect(bad, `console/page errors: ${bad.join("\n")}`).toEqual([]);
});

test("waiting room fits every phone size and desktop without scrolling", async ({ page }) => {
  await openLobby(page);
  const viewports = [
    { width: 390, height: 844 },
    { width: 320, height: 568 },
    { width: 667, height: 375 },
    { width: 568, height: 320 },
    { width: 1366, height: 768 },
  ];
  for (const viewport of viewports) {
    await page.setViewportSize(viewport);
    await expectLobbyFits(page, `${viewport.width}x${viewport.height}`);
  }
});

test("waiting room fills a tall portrait phone instead of leaving top and bottom gaps", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openLobby(page);
  await page.waitForTimeout(150);
  const metrics = await page.evaluate(() => {
    const box = (selector: string) => document.querySelector(selector)?.getBoundingClientRect() ?? null;
    const header = box(".lobby-header");
    const hero = box(".lobby-hero");
    const invite = box(".lobby-invite");
    const players = box(".lobby-players");
    const action = box(".lobby-action");
    const dock = box(".lobby-dock");
    const footer = box(".lobby-footer");
    if (!header || !hero || !invite || !players || !action || !dock || !footer) return null;
    return {
      viewHeight: window.innerHeight,
      headerTop: header.top,
      footerBottom: footer.bottom,
      gaps: [
        hero.top - header.bottom,
        invite.top - hero.bottom,
        players.top - invite.bottom,
        action.top - players.bottom,
        dock.top - action.bottom,
        footer.top - dock.bottom,
      ],
    };
  });
  expect(metrics, "lobby sections missing").not.toBeNull();
  if (!metrics) return;
  expect(metrics.headerTop, "header sits at the top of the screen").toBeLessThanOrEqual(20);
  expect(metrics.footerBottom, "footer sits at the bottom of the screen").toBeGreaterThanOrEqual(metrics.viewHeight - 20);
  for (const gap of metrics.gaps) {
    expect(gap, "no overlapping sections").toBeGreaterThan(0);
    expect(gap, "extra height is distributed instead of banked at the edges").toBeLessThanOrEqual(90);
  }
});
