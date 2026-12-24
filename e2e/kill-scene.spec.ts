import { test, expect, type Locator, type Page } from "@playwright/test";
import { attachConsoleErrors } from "./helpers";

const cleanErrors = (errs: string[]): string[] =>
  errs.filter((e) => !/favicon/i.test(e) && !/third-party/i.test(e) && !/WebSocket/i.test(e) && !/ERR_/.test(e));

interface KillSample {
  t: number;
  dist: number;
  matrixX: number;
  startX: number;
  shift: number;
}

async function centerOf(loc: Locator): Promise<{ x: number; y: number; width: number; height: number }> {
  const box = await loc.boundingBox();
  if (!box) throw new Error("missing bounding box");
  return { x: box.x + box.width / 2, y: box.y + box.height / 2, width: box.width, height: box.height };
}

/** rAF-sample the cutscene window from its first paint until it closes. */
async function installKillSampler(page: Page): Promise<void> {
  await page.evaluate(() => {
    const w = window as any;
    w.__killSamples = [];
    const start = (): boolean => {
      const root = document.querySelector('[data-testid="kill-scene"]');
      if (!root) return false;
      const t0 = performance.now();
      const tick = () => {
        const killer = root.querySelector('[data-testid="kill-killer"]');
        const victim = root.querySelector('[data-testid="kill-victim"]');
        const strip = root.querySelector(".slime-die > .slime-strip") as HTMLElement | null;
        const slime = root.querySelector(".slime-die") as HTMLElement | null;
        if (killer && victim && strip && slime) {
          const k = killer.getBoundingClientRect();
          const v = victim.getBoundingClientRect();
          const cs = getComputedStyle(strip);
          const slimeCs = getComputedStyle(slime);
          w.__killSamples.push({
            t: Math.round(performance.now() - t0),
            dist: Math.round(Math.abs(v.left + v.width / 2 - (k.left + k.width / 2))),
            matrixX: new DOMMatrixReadOnly(cs.transform).m41,
            startX: Number.parseFloat(slimeCs.getPropertyValue("--slime-start-x")),
            shift: Number.parseFloat(slimeCs.getPropertyValue("--slime-shift")),
          });
        }
        if (performance.now() - t0 < 1650 && document.body.contains(root)) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
      return true;
    };
    const obs = new MutationObserver(() => {
      if (start()) obs.disconnect();
    });
    obs.observe(document.body, { childList: true, subtree: true });
  });
}

test("kill scene lunges, victim ends on die last frame, dialog closes at ~1.7s", async ({ page }) => {
  const errs = await attachConsoleErrors(page);
  await page.goto("/dev/board");
  await expect(page.getByText("Board dev")).toBeVisible({ timeout: 15000 });

  await installKillSampler(page);
  await page.getByTestId("kill-demo-red-blue").click();

  const dialog = page.getByTestId("kill-scene");
  await expect(dialog).toBeVisible({ timeout: 6000 });
  await expect(page.getByTestId("kill-banner")).toContainText("Red killed Blue");
  await expect(dialog).toHaveAttribute("role", "dialog");

  await page.waitForTimeout(1750);
  await expect(dialog).toHaveCount(0);
  const samples = await page.evaluate(() => (window as any).__killSamples || []) as KillSample[];

  const early = samples.filter((s) => s.t < 190);
  const lunge = samples.filter((s) => s.t >= 200 && s.t <= 950);
  expect(early.length, "idle samples before lunge").toBeGreaterThanOrEqual(3);
  expect(lunge.length, "lunge samples").toBeGreaterThanOrEqual(5);
  const startDist = Math.max(...early.map((s) => s.dist));
  const endDist = Math.min(...lunge.map((s) => s.dist));
  expect(startDist - endDist, `killer should close distance (${startDist} -> ${endDist})`).toBeGreaterThan(15);

  const dieDone = samples.some((s) => s.t >= 1400 && Math.abs(s.matrixX - (s.startX + s.shift)) <= 1);
  expect(dieDone, "victim die animation should finish on the last frame").toBe(true);

  const victim = page.getByTestId("token-1-v");
  await expect.poll(
    async () => victim.evaluate((el) => [el.getAttribute("data-source-row"), el.getAttribute("data-source-col")]),
    { timeout: 5000 },
  ).toEqual(["2", "4"]);
  expect(cleanErrors(errs), `console/page errors: ${errs.join("\n")}`).toEqual([]);
});

test("tap skips the kill scene, leaves nothing visible and releases the victim home", async ({ page }) => {
  const errs = await attachConsoleErrors(page);
  await page.goto("/dev/board");
  await expect(page.getByText("Board dev")).toBeVisible({ timeout: 15000 });

  await page.getByTestId("kill-demo-red-blue").click();
  const dialog = page.getByTestId("kill-scene");
  await expect(dialog).toBeVisible({ timeout: 6000 });
  await expect(page.getByTestId("kill-banner")).toContainText("Red killed Blue");

  const victim = page.getByTestId("token-1-v");
  await expect(victim).toBeVisible();
  const board = page.locator(".board-frame-wrap").filter({ has: victim }).first();
  expect(await victim.evaluate((el) => [el.getAttribute("data-source-row"), el.getAttribute("data-source-col")])).toEqual(["0", "4"]);
  const during = await centerOf(victim);
  const captureBox = await board.getByTestId("tile-0-4").boundingBox();
  expect(captureBox, "capture tile box").not.toBeNull();
  if (captureBox) {
    expect(during.width, "victim width").toBeGreaterThan(0);
    expect(during.height, "victim height").toBeGreaterThan(0);
    expect(during.x).toBeGreaterThanOrEqual(captureBox.x);
    expect(during.x).toBeLessThanOrEqual(captureBox.x + captureBox.width);
    expect(during.y).toBeGreaterThanOrEqual(captureBox.y);
    expect(during.y).toBeLessThanOrEqual(captureBox.y + captureBox.height);
  }

  await dialog.click();
  await expect(dialog).toHaveCount(0, { timeout: 5000 });
  await expect(page.locator(".kill-flash, .kill-vignette, .kill-overlay")).toHaveCount(0);
  await expect.poll(
    async () => victim.evaluate((el) => [el.getAttribute("data-source-row"), el.getAttribute("data-source-col")]),
    { timeout: 5000 },
  ).toEqual(["2", "4"]);
  const home = await centerOf(board.getByTestId("tile-2-4"));
  const after = await centerOf(victim);
  expect(Math.abs(after.x - home.x), "home center x").toBeLessThanOrEqual(2);
  expect(Math.abs(after.y - home.y), "home center y").toBeLessThanOrEqual(2);

  expect(cleanErrors(errs), `console/page errors: ${errs.join("\n")}`).toEqual([]);
});

test("queued kills show at most one dialog and at most two toasts", async ({ page }) => {
  const errs = await attachConsoleErrors(page);
  await page.goto("/dev/board");
  await expect(page.getByText("Board dev")).toBeVisible({ timeout: 15000 });

  await page.getByTestId("kill-demo-queue4").click();
  await expect(page.getByTestId("kill-scene")).toBeVisible({ timeout: 6000 });

  let maxDialogs = 0;
  let maxToasts = 0;
  await expect.poll(async () => {
    const dialogs = await page.getByTestId("kill-scene").count();
    const toasts = await page.getByTestId("kill-toast").count();
    maxDialogs = Math.max(maxDialogs, dialogs);
    maxToasts = Math.max(maxToasts, toasts);
    return { dialogs, toasts };
  }, { timeout: 10000, intervals: [100] }).toEqual({ dialogs: 0, toasts: 0 });

  expect(maxDialogs).toBe(1);
  expect(maxToasts).toBeLessThanOrEqual(2);
  expect(maxToasts, "collapsed kills should produce toasts").toBe(2);
  expect(cleanErrors(errs), `console/page errors: ${errs.join("\n")}`).toEqual([]);
});

test("goal demo shows sparkles briefly then clears them", async ({ page }) => {
  const errs = await attachConsoleErrors(page);
  await page.goto("/dev/board");
  await expect(page.getByText("Board dev")).toBeVisible({ timeout: 15000 });

  await page.getByTestId("goal-demo").click();
  await expect(page.getByTestId("goal-sparkle").first()).toBeVisible({ timeout: 3000 });
  expect(await page.getByTestId("goal-sparkle").count()).toBeGreaterThanOrEqual(4);
  await expect(page.getByTestId("goal-sparkle")).toHaveCount(0, { timeout: 3000 });
  expect(cleanErrors(errs), `console/page errors: ${errs.join("\n")}`).toEqual([]);
});
