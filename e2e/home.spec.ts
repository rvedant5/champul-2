import { test, expect } from "@playwright/test";
import { attachConsoleErrors, gotoHome } from "./helpers";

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
  const bad = errs.filter((e) => !/favicon/i.test(e) && !/third-party/i.test(e));
  expect(bad, `console/page errors: ${bad.join("\n")}`).toEqual([]);
});
