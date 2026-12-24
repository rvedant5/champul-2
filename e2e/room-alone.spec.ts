import { test, expect } from "@playwright/test";
import { attachConsoleErrors, createRoomOnPage, confirmSeat, waitForLobby } from "./helpers";

test("room alone stays in lobby and survives reload (FIX1)", async ({ page }) => {
  const errs = await attachConsoleErrors(page);
  await createRoomOnPage(page, "Host");
  await confirmSeat(page, "any");
  await waitForLobby(page);

  await page.waitForTimeout(5000);
  await expect(page.getByTestId("start-match")).toBeVisible();
  await expect(page.locator("body")).not.toContainText("Game ended");
  await expect(page.locator("body")).not.toContainText("Board coming in M7");

  await page.reload();
  await expect(page.getByTestId("connection-pill")).toHaveText("connected", { timeout: 15000 });
  await waitForLobby(page);
  await expect(page.locator("body")).not.toContainText("Game ended");

  const bad = errs.filter((e) => !/favicon/i.test(e) && !/third-party/i.test(e) && !/WebSocket/i.test(e));
  expect(bad, `console/page errors: ${bad.join("\n")}`).toEqual([]);
});