import { test, expect, type Page } from "@playwright/test";
import { actorPage, createRoom, joinByLink, startMatch, waitForLobby, waitForPlay } from "./helpers";
import { assertClean, DEFAULT_BASE, ROOM_ERRORS } from "./common";

interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

async function expectGameFits(page: Page, label: string): Promise<void> {
  await page.waitForTimeout(200);
  const result = await page.evaluate(() => {
    const box = (selector: string): Box | null => {
      const el = document.querySelector(selector);
      if (!(el instanceof HTMLElement)) return null;
      const rect = el.getBoundingClientRect();
      return {
        left: rect.left,
        top: rect.top,
        right: rect.right,
        bottom: rect.bottom,
        width: rect.width,
        height: rect.height,
      };
    };
    return {
      viewW: window.innerWidth,
      viewH: window.innerHeight,
      scrollW: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
      board: box(".board-frame-wrap"),
      header: box(".game-header"),
      sound: box('.app-header [data-testid="mute-button"]'),
      side: box(".side-panel"),
      roll: box('[data-testid="roll-button"]'),
      footer: box(".app-footer"),
      playCard: box(".play-card"),
      dock: box(".game-dock"),
    };
  });
  expect(result, `game layout missing at ${label}`).not.toBeNull();
  if (!result) return;
  expect(result.scrollW, `no horizontal scroll at ${label}`).toBeLessThanOrEqual(result.viewW + 1);

  const visible: Array<[string, Box | null]> = [
    ["board", result.board],
    ["header", result.header],
    ["sound button", result.sound],
    ["side panel", result.side],
    ["roll button", result.roll],
    ["footer", result.footer],
  ];
  for (const [name, rect] of visible) {
    expect(rect, `${name} missing at ${label}`).not.toBeNull();
    if (!rect) continue;
    expect(rect.width, `${name} width at ${label}`).toBeGreaterThan(0);
    expect(rect.height, `${name} height at ${label}`).toBeGreaterThan(0);
    expect(rect.left, `${name} left at ${label}`).toBeGreaterThanOrEqual(-1);
    expect(rect.right, `${name} right at ${label}`).toBeLessThanOrEqual(result.viewW + 1);
  }

  const vertical: Array<[string, Box | null]> = [
    ["board", result.board],
    ["header", result.header],
    ["sound button", result.sound],
    ["side panel", result.side],
    ["footer", result.footer],
  ];
  for (const [name, rect] of vertical) {
    if (!rect) continue;
    expect(rect.top, `${name} top at ${label}`).toBeGreaterThanOrEqual(-1);
    expect(rect.bottom, `${name} bottom at ${label}`).toBeLessThanOrEqual(result.viewH + 1);
  }

  expect(result.playCard, `play card missing at ${label}`).not.toBeNull();
  expect(result.dock, `game dock missing at ${label}`).not.toBeNull();
  if (result.playCard && result.dock) {
    expect(result.dock.height, `game dock height at ${label}`).toBeGreaterThan(0);
    expect(result.dock.top, `game dock overlaps the play card at ${label}`).toBeGreaterThanOrEqual(result.playCard.bottom - 1);
  }
}

test("game page matches landing/lobby theme, chrome and controls", async ({ browser, baseURL }) => {
  test.slow();
  const base = baseURL ?? DEFAULT_BASE;
  const host = await createRoom(browser, "Host", 0);
  const guest = await joinByLink(browser, `${base}/r/${host.code}`, 1, "Guest");

  try {
    await waitForLobby(guest.page);
    await startMatch(host.page);
    await waitForPlay(host.page);
    await waitForPlay(guest.page);

    const page = host.page;
    await expect(page.locator(".game-screen")).toBeVisible();
    await expect(page.locator(".app-header .game-header")).toBeVisible();
    await expect(page.locator(".game-header")).toContainText("Host");
    await expect(page.locator(".game-room-code")).toHaveText(`Room ${host.code}`);
    await expect(page.locator('.app-header [data-testid="mute-button"]')).toBeVisible();
    await expect(page.getByTestId("connection-pill")).toHaveText("connected");
    await expect(page.getByTestId("leave-room")).toBeVisible();
    await expect(page.locator(".game-howto summary")).toHaveText("How to play");
    await expect(page.locator(".board-frame-wrap")).toBeVisible();
    await expect(page.getByTestId("turn-banner")).toBeVisible();
    await expect(page.getByTestId("roll-button")).toBeVisible();
    await expect(page.locator(".game-log")).toBeVisible();
    await expect(page.locator(".game-card.game-players")).toBeVisible();
    await expect(page.locator(".game-card-title")).toHaveText("Players");
    await expect(page.locator(".game-card-count")).toHaveText("2 / 4");
    for (let seat = 0; seat < 4; seat += 1) {
      await expect(page.getByTestId(`seat-card-${seat}`)).toBeVisible();
    }
    await expect(page.getByTestId("seat-card-0").locator(".player-name")).toHaveText("Host (you)");
    await expect(page.getByTestId("seat-card-0").getByTestId("host-badge")).toBeVisible();
    await expect(page.getByTestId("seat-card-1")).toContainText("Guest");
    await expect(page.getByTestId("spectator-list")).toContainText("nobody");

    const theme = await page.evaluate(() => {
      const root = document.querySelector(".game-screen");
      const card = document.querySelector(".game-card");
      const banner = document.querySelector(".turn-banner");
      const wrap = document.querySelector(".board-frame-wrap");
      if (!(root instanceof HTMLElement) || !(card instanceof HTMLElement) || !(banner instanceof HTMLElement) || !(wrap instanceof HTMLElement)) {
        return null;
      }
      const rs = getComputedStyle(root);
      const cs = getComputedStyle(card);
      const bs = getComputedStyle(banner);
      const ws = getComputedStyle(wrap);
      return {
        bgVar: rs.getPropertyValue("--game-bg").trim(),
        accentVar: rs.getPropertyValue("--game-accent").trim(),
        bgColor: rs.backgroundColor,
        fontFamily: rs.fontFamily,
        cardRadius: parseFloat(cs.borderTopLeftRadius),
        cardBackground: cs.backgroundImage,
        bannerBorder: parseFloat(bs.borderTopWidth),
        boardRadius: parseFloat(ws.borderTopLeftRadius),
      };
    });
    expect(theme, "game theme tokens missing").not.toBeNull();
    if (!theme) return;
    expect(theme.bgVar).toBe("#101923");
    expect(theme.accentVar).toBe("#20b894");
    expect(theme.bgColor).toBe("rgb(16, 25, 35)");
    expect(theme.fontFamily.toLowerCase()).toContain("system-ui");
    expect(theme.cardRadius).toBeGreaterThanOrEqual(16);
    expect(theme.cardBackground).toContain("gradient");
    expect(theme.bannerBorder).toBe(1);
    expect(theme.boardRadius).toBeGreaterThanOrEqual(18);

    const actor = await actorPage([host.page, guest.page]);
    const primary = await actor.getByTestId("roll-button").evaluate((el) => {
      const style = getComputedStyle(el);
      return {
        bg: style.backgroundColor,
        transform: style.textTransform,
        radius: parseFloat(style.borderTopLeftRadius),
      };
    });
    expect(primary.bg).toBe("rgb(32, 184, 148)");
    expect(primary.transform).toBe("uppercase");
    expect(primary.radius).toBeGreaterThanOrEqual(10);

    const viewports = [
      { width: 390, height: 844 },
      { width: 320, height: 568 },
      { width: 667, height: 375 },
      { width: 568, height: 320 },
      { width: 1366, height: 768 },
    ];
    for (const viewport of viewports) {
      await page.setViewportSize(viewport);
      await expectGameFits(page, `${viewport.width}x${viewport.height}`);
    }

    await actor.getByTestId("roll-button").click();
    await expect(page.locator('[data-testid^="bank-chip-"]').first()).toBeVisible({ timeout: 10000 });
    await expect(guest.page.locator('[data-testid^="bank-chip-"]').first()).toBeVisible({ timeout: 10000 });
    await expect(page.locator(".roll-chip").first()).toBeVisible();

    await page.getByTestId("leave-room").click();
    const dialog = page.getByRole("dialog", { name: "Leave room?" });
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Stay" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByTestId("leave-room")).toBeVisible();

    assertClean([["host", host.errors], ["guest", guest.errors]], ROOM_ERRORS);
  } finally {
    await host.context.close();
    await guest.context.close();
  }
});
