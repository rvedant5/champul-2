import { test, expect } from "@playwright/test";
import { attachConsoleErrors } from "./helpers";

const cleanErrors = (errs: string[]): string[] =>
  errs.filter((e) => !/favicon/i.test(e) && !/third-party/i.test(e) && !/WebSocket/i.test(e) && !/ERR_/.test(e));

test("kill scene shows banner, holds victim until skip, then releases to home", async ({ page }) => {
  const errs = await attachConsoleErrors(page);
  await page.goto("/dev/board");
  await expect(page.getByText("Board dev")).toBeVisible({ timeout: 15000 });

  const victim = page.getByTestId("token-1-v");
  await expect(victim).toBeVisible();
  await page.getByTestId("kill-demo-red-blue").click();

  const dialog = page.getByTestId("kill-scene");
  await expect(dialog).toBeVisible({ timeout: 6000 });
  await expect(page.getByTestId("kill-banner")).toContainText("Red killed Blue");
  await expect(dialog).toHaveAttribute("role", "dialog");

  // Victim stays on its pre-capture square (outer 14 = [0,4]) while the scene is up.
  const during = await victim.evaluate((el) => [el.getAttribute("data-source-row"), el.getAttribute("data-source-col")]);
  expect(during).toEqual(["0", "4"]);

  await dialog.click();
  await expect(dialog).toHaveCount(0, { timeout: 5000 });
  // After the scene closes the victim reappears on Blue's home square (outer 12 = [2,4]).
  await expect.poll(
    async () => victim.evaluate((el) => [el.getAttribute("data-source-row"), el.getAttribute("data-source-col")]),
    { timeout: 5000 },
  ).toEqual(["2", "4"]);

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
  }, { timeout: 8000, intervals: [100] }).toEqual({ dialogs: 0, toasts: 0 });

  expect(maxDialogs).toBe(1);
  expect(maxToasts).toBeLessThanOrEqual(2);
  expect(maxToasts, "collapsed kills should produce toasts").toBe(2);
  expect(cleanErrors(errs), `console/page errors: ${errs.join("\n")}`).toEqual([]);
});
