import { test, expect } from "@playwright/test";
import fs from "node:fs/promises";
import path from "node:path";
import { attachConsoleErrors, assertWalkSamples, clickSourceThenDestIfNeeded, createRoomOnPage, confirmSeat, joinRoom, waitForLobby, startMatch, waitForPlay, actorPage, startWalkSampling, readWalkSamples, HOME_SOURCE } from "./helpers";

test("walking slime stays visible for actor and observer", async ({ browser, baseURL }, testInfo) => {
  test.slow();
  const base = baseURL ?? "https://champul2.champul.workers.dev";
  const ctxA = await browser.newContext();
  const ctxB = await browser.newContext();
  const pageA = await ctxA.newPage();
  const pageB = await ctxB.newPage();
  const errsA = await attachConsoleErrors(pageA);
  const errsB = await attachConsoleErrors(pageB);
  const allSamples: any[] = [];

  async function doOneMove(actor: typeof pageA, observer: typeof pageA, actorLabel: string, observerLabel: string, moveNo: number, targetTokenId?: string) {
    const seatAttr = await actor.locator('[data-testid^="token-"].own').first().getAttribute("data-seat");
    expect(seatAttr, `move ${moveNo} own seat`).not.toBeNull();
    const seat = Number(seatAttr);
    const home = HOME_SOURCE[seat];
    let tokenId = targetTokenId;
    if (!tokenId) {
      tokenId = (await actor.locator(`[data-testid^="token-"][data-seat="${seat}"]`).first().getAttribute("data-testid")) ?? undefined;
    }
    expect(tokenId, "token id").toBeTruthy();

    await expect(actor.getByTestId("roll-button")).toBeEnabled({ timeout: 15000 });
    await actor.getByTestId("roll-button").click();
    await expect(actor.locator('[data-testid^="bank-chip-"]').first()).toBeVisible({ timeout: 10000 });

    const sampleMs = 4000;
    await Promise.all([
      startWalkSampling(actor, `${actorLabel}-move${moveNo}`, sampleMs),
      startWalkSampling(observer, `${observerLabel}-move${moveNo}`, sampleMs),
    ]);

    if (targetTokenId) {
      const src = await actor.getByTestId(targetTokenId).evaluate((el) => ({
        row: el.getAttribute("data-source-row"),
        col: el.getAttribute("data-source-col"),
      }));
      if (src.row === null || src.col === null) throw new Error("token source coords missing");
      await clickSourceThenDestIfNeeded(actor, Number(src.row), Number(src.col));
    } else {
      await clickSourceThenDestIfNeeded(actor, home[0], home[1]);
    }

    const [actorSamples, observerSamples] = await Promise.all([
      readWalkSamples(actor, `${actorLabel}-move${moveNo}`, sampleMs),
      readWalkSamples(observer, `${observerLabel}-move${moveNo}`, sampleMs),
    ]);
    allSamples.push(...actorSamples, ...observerSamples);
    assertWalkSamples(actorSamples, `${actorLabel} move ${moveNo}`);
    assertWalkSamples(observerSamples, `${observerLabel} move ${moveNo}`);

    await actor.waitForTimeout(400);
    for (const [p, label] of [[actor, actorLabel], [observer, observerLabel]] as const) {
      const tok = p.getByTestId(tokenId!);
      await expect(tok).toBeVisible();
      const box = await tok.boundingBox();
      const src = await tok.evaluate((el) => ({ row: el.getAttribute("data-source-row"), col: el.getAttribute("data-source-col") }));
      expect(box, `${label} final token box`).not.toBeNull();
      expect(src.row, `${label} final row`).not.toBeNull();
      expect(src.col, `${label} final col`).not.toBeNull();
      const tileBox = await p.getByTestId(`tile-${src.row}-${src.col}`).boundingBox();
      expect(tileBox, `${label} destination tile box`).not.toBeNull();
      if (box && tileBox) {
        const tokenCx = box.x + box.width / 2;
        const tokenCy = box.y + box.height / 2;
        const tileCx = tileBox.x + tileBox.width / 2;
        const tileCy = tileBox.y + tileBox.height / 2;
        expect(Math.abs(tokenCx - tileCx), `${label} token center x vs tile center`).toBeLessThanOrEqual(2);
        expect(Math.abs(tokenCy - tileCy), `${label} token center y vs tile center`).toBeLessThanOrEqual(2);
      }
    }
    return { seat, tokenId: tokenId! };
  }

  async function makeAnyLegalMove(page: typeof pageA): Promise<void> {
    const seatAttr = await page.locator('[data-testid^="token-"].own').first().getAttribute("data-seat");
    if (seatAttr === null) return;
    const seat = Number(seatAttr);
    const home = HOME_SOURCE[seat];
    await expect(page.getByTestId("roll-button")).toBeEnabled({ timeout: 15000 });
    await page.getByTestId("roll-button").click();
    await expect(page.locator('[data-testid^="bank-chip-"]').first()).toBeVisible({ timeout: 10000 });
    await clickSourceThenDestIfNeeded(page, home[0], home[1]);
    await page.waitForTimeout(300);
  }

  try {
    const code = await createRoomOnPage(pageA, "Host");
    await confirmSeat(pageA, 0);
    await waitForLobby(pageA);
    await joinRoom(pageB, base, code, "Guest", 1);
    await waitForLobby(pageB);
    await startMatch(pageA);
    await waitForPlay(pageA);
    await waitForPlay(pageB);

    const actor = await actorPage([pageA, pageB]);
    const observer = actor === pageA ? pageB : pageA;
    const actorLabel = actor === pageA ? "A-actor" : "B-actor";
    const observerLabel = observer === pageA ? "A-observer" : "B-observer";

    // Move 1 (actor's own slime).
    const first = await doOneMove(actor, observer, actorLabel, observerLabel, 1);

    // Get actor turn back for move 2 of the same slime.
    for (let i = 0; i < 6; i += 1) {
      const enabled = await actor.getByTestId("roll-button").isEnabled().catch(() => false);
      if (enabled) break;
      const other = await actorPage([pageA, pageB]).catch(() => null);
      if (other && other !== actor) {
        await makeAnyLegalMove(other);
      } else {
        await pageA.waitForTimeout(500);
      }
    }
    await expect.poll(async () => actor.getByTestId("roll-button").isEnabled().catch(() => false), {
      timeout: 30000,
      message: "actor turn again for move 2",
    }).toBe(true);

    // Move 2: same slime.
    await doOneMove(actor, observer, actorLabel, observerLabel, 2, first.tokenId);

    const outDir = path.join(process.cwd(), "test-results");
    await fs.mkdir(outDir, { recursive: true });
    const outPath = path.join(outDir, "walk-samples.json");
    await fs.writeFile(outPath, JSON.stringify({ count: allSamples.length, samples: allSamples }, null, 2), "utf8");
    await testInfo.attach("walk-samples", { path: outPath, contentType: "application/json" });

    const badA = errsA.filter((e) => !/favicon/i.test(e) && !/third-party/i.test(e) && !/WebSocket/i.test(e) && !/ERR_/.test(e));
    const badB = errsB.filter((e) => !/favicon/i.test(e) && !/third-party/i.test(e) && !/WebSocket/i.test(e) && !/ERR_/.test(e));
    expect(badA, `A console/page errors: ${badA.join("\n")}`).toEqual([]);
    expect(badB, `B console/page errors: ${badB.join("\n")}`).toEqual([]);
  } finally {
    await ctxA.close();
    await ctxB.close();
  }
});
