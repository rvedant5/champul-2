import { test, expect, type Browser, type BrowserContext, type Page } from "@playwright/test";
import {
  attachConsoleErrors,
  comeBack,
  createRoom,
  currentTurnSeat,
  joinByLink,
  leaveTemporarily,
  startMatch,
  takeTurn,
  waitForLobby,
  waitForPlay,
  type RoomPage,
} from "./helpers";

const DEFAULT_BASE = "https://champul2.champul.workers.dev";
const PROMPT_TIMEOUT = 160000;

const clean = (errors: string[]): string[] =>
  errors.filter((e) => !/favicon/i.test(e) && !/third-party/i.test(e) && !/WebSocket/i.test(e) && !/ERR_/.test(e));

const assertClean = (named: Array<[string, string[]]>): void => {
  for (const [label, errors] of named) {
    const bad = clean(errors);
    expect(bad, `${label} console/page errors: ${bad.join("\n")}`).toEqual([]);
  }
};

const closeAll = async (pages: RoomPage[]): Promise<void> => {
  await Promise.all(pages.map((entry) => entry.context.close()));
};

const readyBoard = async (page: Page): Promise<void> => {
  await expect(page.locator(".board-frame-wrap")).toBeVisible({ timeout: 15000 });
  await expect(page.locator('[data-testid^="token-"]').first()).toBeVisible({ timeout: 15000 });
  await expect(page.getByTestId("turn-banner")).toBeVisible({ timeout: 15000 });
};

async function startThree(browser: Browser, base: string): Promise<{ A: RoomPage; B: RoomPage; C: RoomPage; pages: RoomPage[] }> {
  const A = await createRoom(browser, "Alice", 0);
  const pages: RoomPage[] = [A];
  const url = `${base}/r/${A.code}`;
  const B = await joinByLink(browser, url, 1, "Bob");
  pages.push(B);
  const C = await joinByLink(browser, url, 2, "Cara");
  pages.push(C);
  await Promise.all([waitForLobby(B.page), waitForLobby(C.page)]);
  await expect(A.page.locator(".player-card:not(.empty)")).toHaveCount(3, { timeout: 15000 });
  await startMatch(A.page);
  await Promise.all([waitForPlay(A.page), waitForPlay(B.page), waitForPlay(C.page)]);
  await Promise.all([readyBoard(A.page), readyBoard(B.page), readyBoard(C.page)]);
  return { A, B, C, pages };
}

test("@slow remove prompt appears after two minutes and Keep waiting hides it for good", async ({ browser, baseURL }) => {
  const base = baseURL ?? DEFAULT_BASE;
  const { A, B, C, pages } = await startThree(browser, base);
  try {
    await leaveTemporarily(C.page);
    const prompt = A.page.getByTestId("remove-prompt");
    await expect(prompt).toBeVisible({ timeout: PROMPT_TIMEOUT });
    await expect(prompt).toContainText("Cara");
    await A.page.getByTestId("wait-more").click();
    await expect(prompt).toHaveCount(0, { timeout: 15000 });
    await A.page.waitForTimeout(5000);
    await expect(prompt).toHaveCount(0);
    assertClean([["A", A.errors], ["B", B.errors], ["C", C.errors]]);
  } finally {
    await closeAll(pages);
  }
});

test("@slow remove prompt removes an away player and the match carries on", async ({ browser, baseURL }) => {
  const base = baseURL ?? DEFAULT_BASE;
  const { A, B, C, pages } = await startThree(browser, base);
  try {
    await leaveTemporarily(C.page);
    const prompt = A.page.getByTestId("remove-prompt");
    await expect(prompt).toBeVisible({ timeout: PROMPT_TIMEOUT });

    await A.page.getByTestId("remove-confirm").click();
    await expect(A.page.getByTestId("seat-card-2")).toContainText("REMOVED", { timeout: 15000 });
    await expect(B.page.getByTestId("seat-card-2")).toContainText("REMOVED", { timeout: 15000 });
    await expect(A.page.getByTestId("remove-prompt")).toHaveCount(0);

    const turn = await currentTurnSeat(A.page);
    expect(turn).not.toBe(2);
    expect([0, 1]).toContain(turn);
    const actor = turn === 0 ? A.page : B.page;
    await takeTurn(actor);
    await expect.poll(async () => currentTurnSeat(A.page), { timeout: 15000 }).not.toBe(turn);
    expect([0, 1]).toContain(await currentTurnSeat(A.page));
    assertClean([["A", A.errors], ["B", B.errors], ["C", C.errors]]);
  } finally {
    await closeAll(pages);
  }
});

test("@slow room expires after lobby grace while a 30s return reclaims the seat", async ({ browser, baseURL }) => {
  const base = baseURL ?? DEFAULT_BASE;
  const A1 = await createRoom(browser, "Alice", 0);
  const B1 = await joinByLink(browser, `${base}/r/${A1.code}`, 1, "Bob");
  await waitForLobby(B1.page);
  await expect(A1.page.locator(".player-card:not(.empty)")).toHaveCount(2, { timeout: 15000 });

  const A2 = await createRoom(browser, "Carol", 0);
  const B2 = await joinByLink(browser, `${base}/r/${A2.code}`, 1, "Dave");
  await waitForLobby(B2.page);
  await expect(A2.page.locator(".player-card:not(.empty)")).toHaveCount(2, { timeout: 15000 });

  const pages: RoomPage[] = [A1, B1, A2, B2];
  const extras: BrowserContext[] = [];
  try {
    await Promise.all([
      leaveTemporarily(A1.page),
      leaveTemporarily(B1.page),
      leaveTemporarily(A2.page),
      leaveTemporarily(B2.page),
    ]);
    const t0 = Date.now();
    const waitTo = async (ms: number): Promise<void> => {
      const remaining = t0 + ms - Date.now();
      if (remaining > 0) await new Promise((resolve) => setTimeout(resolve, remaining));
    };

    await waitTo(30000);
    await comeBack(B1.page);
    await waitForLobby(B1.page);
    await expect(B1.page.getByTestId("seat-card-1")).toContainText("Bob", { timeout: 15000 });
    await expect(B1.page.getByTestId("ended-screen")).toHaveCount(0);
    // Before leaving B was not host (no start-match control); the fresh lobby state after the
    // return makes B host, proving the server really kept the room.
    await expect(B1.page.getByTestId("start-match")).toBeVisible({ timeout: 15000 });

    await waitTo(75000);
    const fresh = await browser.newContext();
    extras.push(fresh);
    const page = await fresh.newPage();
    const errors = await attachConsoleErrors(page);
    await page.goto(`${base}/r/${A2.code}`);
    await expect(page.getByTestId("seat-any")).toBeVisible({ timeout: 15000 });
    await page.getByTestId("seat-any").click();
    await expect(page.getByTestId("ended-screen")).toBeVisible({ timeout: 15000 });
    assertClean([["fresh", errors]]);
  } finally {
    await closeAll(pages);
    await Promise.all(extras.map((context) => context.close()));
  }
});
