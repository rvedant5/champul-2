import { test, expect } from "@playwright/test";
import { attachConsoleErrors, gotoHome } from "./helpers";

test("landing loads with sprites and no console errors", async ({ page }) => {
  const errs = await attachConsoleErrors(page);
  await gotoHome(page);
  const imgs = page.locator("img.slime");
  await expect(imgs).toHaveCount(4);
  const count = await imgs.count();
  for (let i = 0; i < count; i += 1) {
    const img = imgs.nth(i);
    await expect(img).toBeVisible();
    const ok = await img.evaluate((el) => {
      const im = el as HTMLImageElement;
      return im.complete && im.naturalWidth > 0 && im.naturalHeight > 0;
    });
    expect(ok, `slime image ${i} should be loaded`).toBe(true);
  }
  const bad = errs.filter((e) => !/favicon/i.test(e) && !/third-party/i.test(e));
  expect(bad, `console/page errors: ${bad.join("\n")}`).toEqual([]);
});