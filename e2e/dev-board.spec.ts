import { test, expect } from "@playwright/test";
import { attachConsoleErrors, assertWalkSamples, startWalkSampling, readWalkSamples } from "./helpers";

test("dev board walk demos keep tokens visible", async ({ page }, testInfo) => {
  test.slow();
  const errs = await attachConsoleErrors(page);
  await page.goto("/dev/board");
  await expect(page.getByText("Board dev")).toBeVisible({ timeout: 15000 });

  const runAndSample = async (label: string, button: string) => {
    await page.getByRole("button", { name: "Reset demo" }).click();
    await page.waitForTimeout(200);
    await startWalkSampling(page, label, 4000);
    await page.waitForTimeout(100);
    await page.getByRole("button", { name: button }).click();
    const samples = await readWalkSamples(page, label, 4000);
    const walking = samples.filter((s) => s.token);
    assertWalkSamples(walking, label);
    return samples;
  };

  const samples = [
    ...(await runAndSample("all-four", "Move all 4 seats at once")),
    ...(await runAndSample("chain", "Chain two moves on one slime")),
    ...(await runAndSample("capture-hold", "Capture hold")),
  ];

  // actor-flow with viewer seat = mover seat: set view to Red (seat 0) which is mover in demos
  await page.getByRole("button", { name: "Red", exact: true }).click();
  const actorSamples = await runAndSample("actor-seat-red", "Move all 4 seats at once");
  samples.push(...actorSamples);

  const fpsText = await page.locator("text=FPS (last ~5s):").first().textContent();
  await testInfo.attach("fps", { body: fpsText ?? "no fps text", contentType: "text/plain" });
  await testInfo.attach("dev-board-samples", { body: JSON.stringify({ count: samples.length }, null, 2), contentType: "application/json" });

  const bad = errs.filter((e) => !/favicon/i.test(e) && !/third-party/i.test(e) && !/WebSocket/i.test(e));
  expect(bad, `console/page errors: ${bad.join("\n")}`).toEqual([]);
});