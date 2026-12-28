import { test, expect, type Page } from "@playwright/test";
import { attachConsoleErrors, confirmSeat, createRoomOnPage, waitForLobby } from "./helpers";
import { cleanErrors, ROOM_ERRORS } from "./common";

async function openChoose(page: Page, code = "ABCD"): Promise<void> {
  await page.goto(`/r/${code}`);
  await expect(page.getByTestId("seat-any")).toBeVisible();
}

async function expectChooseFits(page: Page, label: string): Promise<void> {
  await page.waitForTimeout(150);
  const result = await page.evaluate(() => {
    const fit = document.querySelector(".choose-fit");
    if (!(fit instanceof HTMLElement)) return null;
    const frame = fit.getBoundingClientRect();
    const viewW = window.innerWidth;
    const viewH = window.innerHeight;
    const ids = ["name-input", "seat-0", "seat-1", "seat-2", "seat-3", "seat-any", "spectate", "mute-button", "app-version"];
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

  expect(result, `seat picker layout missing at ${label}`).not.toBeNull();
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

test("seat picker matches landing chrome and exposes all seat controls", async ({ page }) => {
  const errs = await attachConsoleErrors(page);
  await openChoose(page, "WXYZ");

  await expect(page.locator(".choose-screen")).toBeVisible();
  await expect(page.locator(".choose-card")).toBeVisible();
  await expect(page.locator(".choose-eyebrow")).toHaveText("Room found");
  await expect(page.locator(".choose-title")).toHaveText("WXYZ");
  await expect(page.locator(".choose-tagline")).toContainText("Choose your seat to join this room.");
  await expect(page.locator(".choose-tagline")).toContainText("Pick a color, or let us find a free one.");
  await expect(page.locator(".choose-header").getByRole("button", { name: "Back" })).toBeVisible();
  await expect(page.getByTestId("mute-button")).toBeVisible();

  const name = page.getByTestId("name-input");
  await expect(name).toBeVisible();
  await expect(name).toHaveAttribute("placeholder", "Guest");
  await name.fill("Robin");
  await expect(name).toHaveValue("Robin");

  await expect(page.locator(".choose-seat")).toHaveCount(4);
  await expect(page.locator(".choose-seat .slime[role=\"img\"]")).toHaveCount(4);
  const labels = ["Red", "Blue", "Yellow", "Green"];
  for (let seat = 0; seat < 4; seat += 1) {
    const button = page.getByTestId(`seat-${seat}`);
    await expect(button).toBeVisible();
    await expect(button).toContainText(labels[seat]);
    await expect(button).toContainText(`Seat ${seat}`);
  }
  await expect(page.getByTestId("seat-any")).toHaveText("Any free seat");
  await expect(page.getByTestId("spectate")).toHaveText("Spectate");
  await expect(page.locator(".choose-footer .app-version")).toBeVisible();

  await page.locator(".choose-header").getByRole("button", { name: "Back" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByTestId("create-room")).toBeVisible();

  const bad = cleanErrors(errs);
  expect(bad, `console/page errors: ${bad.join("\n")}`).toEqual([]);
});

test("seat picker shows the refused-seat message and lets you pick another color", async ({ browser, page }) => {
  const hostErrs = await attachConsoleErrors(page);
  const code = await createRoomOnPage(page, "Alice");
  await confirmSeat(page, 0);
  await waitForLobby(page);

  const guestContext = await browser.newContext();
  const guest = await guestContext.newPage();
  const guestErrs = await attachConsoleErrors(guest);
  try {
    await guest.goto(`/r/${code}`);
    await expect(guest.getByTestId("seat-any")).toBeVisible({ timeout: 15000 });
    await expect(guest.locator(".choose-screen")).toBeVisible();
    await guest.getByTestId("name-input").fill("Bob");
    await guest.getByTestId("seat-0").click();

    const alert = guest.locator(".choose-error");
    await expect(alert).toBeVisible({ timeout: 15000 });
    await expect(alert).toHaveAttribute("role", "alert");
    await expect(guest.getByText("Red is already taken. Choose another color or spectate.", { exact: true })).toBeVisible();
    await expect(guest.locator(".choose-title")).toHaveText(code);
    await expect(guest.getByTestId("seat-1")).toBeVisible();

    await guest.getByTestId("seat-1").click();
    await waitForLobby(guest);
    await expect(page.locator(".lobby-screen .player-card:not(.empty)")).toHaveCount(2, { timeout: 15000 });
    await expect(page.getByTestId("seat-card-1")).toContainText("Bob");
  } finally {
    await guestContext.close();
  }

  const hostBad = cleanErrors(hostErrs, ROOM_ERRORS);
  expect(hostBad, `host console/page errors: ${hostBad.join("\n")}`).toEqual([]);
  const guestBad = cleanErrors(guestErrs, ROOM_ERRORS);
  expect(guestBad, `guest console/page errors: ${guestBad.join("\n")}`).toEqual([]);
});

test("seat picker fits every phone, tablet and desktop viewport without scrolling", async ({ page }) => {
  await openChoose(page);
  const viewports = [
    { width: 390, height: 844 },
    { width: 320, height: 568 },
    { width: 667, height: 375 },
    { width: 568, height: 320 },
    { width: 768, height: 1024 },
    { width: 1366, height: 768 },
  ];
  for (const viewport of viewports) {
    await page.setViewportSize(viewport);
    await expectChooseFits(page, `${viewport.width}x${viewport.height}`);
  }
});

test("seat picker fills a tall portrait phone instead of leaving top and bottom gaps", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openChoose(page);
  await page.waitForTimeout(150);
  const metrics = await page.evaluate(() => {
    const box = (selector: string) => document.querySelector(selector)?.getBoundingClientRect() ?? null;
    const header = box(".choose-header");
    const hero = box(".choose-hero");
    const nameCard = box(".choose-name-card");
    const seats = box(".choose-seats");
    const actions = box(".choose-actions");
    const footer = box(".choose-footer");
    if (!header || !hero || !nameCard || !seats || !actions || !footer) return null;
    return {
      viewHeight: window.innerHeight,
      headerTop: header.top,
      footerBottom: footer.bottom,
      gaps: [
        hero.top - header.bottom,
        nameCard.top - hero.bottom,
        seats.top - nameCard.bottom,
        actions.top - seats.bottom,
        footer.top - actions.bottom,
      ],
    };
  });
  expect(metrics, "seat picker sections missing").not.toBeNull();
  if (!metrics) return;
  expect(metrics.headerTop, "header sits at the top of the screen").toBeLessThanOrEqual(20);
  expect(metrics.footerBottom, "footer sits at the bottom of the screen").toBeGreaterThanOrEqual(metrics.viewHeight - 20);
  for (const gap of metrics.gaps) {
    expect(gap, "no overlapping sections").toBeGreaterThan(0);
    expect(gap, "extra height is distributed instead of banked at the edges").toBeLessThanOrEqual(90);
  }
});
