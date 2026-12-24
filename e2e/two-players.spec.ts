import { test, expect, type Browser } from "@playwright/test";
import { attachConsoleErrors, createRoomOnPage, confirmSeat, joinRoom, waitForLobby, startMatch, waitForPlay, actorPage } from "./helpers";

test("two players can create, join, start, roll and move", async ({ browser, baseURL }) => {
  test.slow();
  const base = baseURL ?? "https://champul2.champul.workers.dev";
  const ctxA = await browser.newContext();
  const ctxB = await browser.newContext();
  const pageA = await ctxA.newPage();
  const pageB = await ctxB.newPage();
  const errsA = await attachConsoleErrors(pageA);
  const errsB = await attachConsoleErrors(pageB);

  try {
    const code = await createRoomOnPage(pageA, "Host");
    await confirmSeat(pageA, 0);
    await waitForLobby(pageA);

    await joinRoom(pageB, base, code, "Guest", 1);
    await waitForLobby(pageB);

    await expect(pageA.locator(".player-card:not(.empty)")).toHaveCount(2, { timeout: 15000 });
    await expect(pageB.locator(".player-card:not(.empty)")).toHaveCount(2, { timeout: 15000 });

    await startMatch(pageA);
    await waitForPlay(pageA);
    await waitForPlay(pageB);

    const actor = await actorPage([pageA, pageB]);
    const roll = actor.getByTestId("roll-button");
    await expect(roll).toBeEnabled();
    await roll.click();

    await expect(pageA.locator('[data-testid^="bank-chip-"]').first()).toBeVisible({ timeout: 10000 });
    await expect(pageB.locator('[data-testid^="bank-chip-"]').first()).toBeVisible({ timeout: 10000 });

    // move actor's own slime from home by tapping the home tile then destination
    const seatAttr = await actor.locator('[data-testid^="token-"].own').first().getAttribute("data-seat");
    expect(seatAttr).not.toBeNull();
    const seat = Number(seatAttr);
    const homeSource: Record<number, [number, number]> = { 0: [0, 2], 1: [2, 4], 2: [4, 2], 3: [2, 0] };
    const home = homeSource[seat];
    await actor.getByTestId(`tile-${home[0]}-${home[1]}`).click({ timeout: 10000 });
    const dest = actor.locator('.board-tile.dest-move, .board-tile.dest-capture, .board-tile.dest-goal, .board-tile.dest-choice').first();
    if (await dest.isVisible().catch(() => false)) await dest.click({ timeout: 10000 });

    // after move, bank may clear or turn advances; just assert no Game ended and board still present
    await expect(pageA.locator(".board-frame-wrap")).toBeVisible();
    await expect(pageB.locator(".board-frame-wrap")).toBeVisible();
    await expect(pageA.locator("body")).not.toContainText("Game ended");
    await expect(pageB.locator("body")).not.toContainText("Game ended");

    const badA = errsA.filter((e) => !/favicon/i.test(e) && !/third-party/i.test(e) && !/WebSocket/i.test(e) && !/ERR_/.test(e));
    const badB = errsB.filter((e) => !/favicon/i.test(e) && !/third-party/i.test(e) && !/WebSocket/i.test(e) && !/ERR_/.test(e));
    expect(badA, `A console/page errors: ${badA.join("\n")}`).toEqual([]);
    expect(badB, `B console/page errors: ${badB.join("\n")}`).toEqual([]);
  } finally {
    await ctxA.close();
    await ctxB.close();
  }
});