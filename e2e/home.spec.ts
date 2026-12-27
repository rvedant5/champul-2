import { test, expect, type Page } from "@playwright/test";
import { attachConsoleErrors, gotoHome } from "./helpers";
import { cleanErrors } from "./common";

async function expectLandingFits(page: Page, label: string): Promise<void> {
  const result = await page.evaluate(() => {
    const fit = document.querySelector(".landing-fit");
    if (!(fit instanceof HTMLElement)) return null;
    const frame = fit.getBoundingClientRect();
    const viewW = window.innerWidth;
    const viewH = window.innerHeight;
    const ids = ["name-input", "create-room", "join-code", "join-room", "app-version"];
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

  expect(result, `landing layout missing at ${label}`).not.toBeNull();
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

test("landing loads with sprites and no console errors", async ({ page }) => {
  const errs = await attachConsoleErrors(page);
  await gotoHome(page);
  const slimes = page.locator(".slime[role=\"img\"]");
  await expect(slimes).toHaveCount(4);
  const count = await slimes.count();
  for (let i = 0; i < count; i += 1) {
    const slime = slimes.nth(i);
    await expect(slime).toBeVisible();
    const ok = await slime.evaluate((el) => {
      const strip = el.querySelector(".slime-strip") as HTMLElement | null;
      const probe = el.querySelector("img.slime-probe") as HTMLImageElement | null;
      const bg = strip ? getComputedStyle(strip).backgroundImage : "none";
      return bg.startsWith("url(") && !!probe && probe.complete && probe.naturalWidth > 0 && probe.naturalHeight > 0;
    });
    expect(ok, `slime sprite ${i} should be loaded`).toBe(true);
  }
  const bad = cleanErrors(errs);
  expect(bad, `console/page errors: ${bad.join("\n")}`).toEqual([]);
});

test("landing header holds player name and settings, hero holds brand and sample copy", async ({ page }) => {
  await gotoHome(page);
  const header = page.locator(".landing-header");
  const name = header.getByTestId("name-input");
  await expect(name).toBeVisible();
  await name.fill("Host");
  await expect(name).toHaveValue("Host");
  await expect(header.getByRole("button", { name: "Settings" })).toBeVisible();
  await expect(page.locator(".landing-title")).toHaveText("CHAMPUL");
  await expect(page.locator(".landing-tagline")).toContainText("Challenge your friends.");
  await expect(page.locator(".landing-tagline")).toContainText("Make your move. Claim victory.");
  await expect(page.locator(".landing-option-create input")).toHaveCount(0);
  await expect(page.locator(".landing-option-create .landing-option-description")).toHaveText(
    "Start a new room and invite your friends to join the battle.",
  );
});

test("landing fills a tall phone viewport instead of centering with top and bottom gaps", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await gotoHome(page);
  const metrics = await page.evaluate(() => {
    const box = (selector: string) => document.querySelector(selector)?.getBoundingClientRect() ?? null;
    const header = box(".landing-header");
    const hero = box(".landing-hero");
    const options = box(".landing-options");
    const footer = box(".landing-footer");
    if (!header || !hero || !options || !footer) return null;
    return {
      viewHeight: window.innerHeight,
      headerTop: header.top,
      footerBottom: footer.bottom,
      gaps: [hero.top - header.bottom, options.top - hero.bottom, footer.top - options.bottom],
    };
  });
  expect(metrics, "landing sections missing").not.toBeNull();
  if (!metrics) return;
  expect(metrics.headerTop, "header sits at the top of the screen").toBeLessThanOrEqual(20);
  expect(metrics.footerBottom, "footer sits at the bottom of the screen").toBeGreaterThanOrEqual(metrics.viewHeight - 20);
  for (const gap of metrics.gaps) {
    expect(gap, "no overlapping sections").toBeGreaterThan(0);
    expect(gap, "extra height is distributed instead of banked at the edges").toBeLessThanOrEqual(90);
  }
});

test("landing fits phone viewports without scrolling", async ({ page }) => {
  const viewports = [
    { width: 390, height: 844 },
    { width: 320, height: 568 },
    { width: 667, height: 375 },
    { width: 568, height: 320 },
  ];
  for (const viewport of viewports) {
    await page.setViewportSize(viewport);
    await gotoHome(page);
    await expectLandingFits(page, `${viewport.width}x${viewport.height}`);
  }
});
