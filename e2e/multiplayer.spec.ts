import { test, expect, type Page } from "@playwright/test";
import {
  comeBack,
  createRoom,
  currentTurnSeat,
  joinByLink,
  leaveTemporarily,
  ownSeat,
  startMatch,
  takeTurn,
  waitForLobby,
  waitForPlay,
  type RoomPage,
} from "./helpers";

const DEFAULT_BASE = "https://champul2.champul.workers.dev";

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

const bannerKey = (page: Page): Promise<string> =>
  page.getByTestId("turn-banner").evaluate((el) => `${el.classList.contains("yours") ? "y" : "n"}|${(el.textContent ?? "").trim()}`);

const boardKey = (page: Page): Promise<string> =>
  page.evaluate(() => {
    const tokens = Array.from(document.querySelectorAll('[data-testid^="token-"]')).map(
      (el) => `${el.getAttribute("data-testid")}@${el.getAttribute("data-source-row")},${el.getAttribute("data-source-col")}`,
    );
    const tiles = Array.from(document.querySelectorAll(".board-tile")).map(
      (el) => `${el.getAttribute("data-testid")}:${el.className}`,
    );
    return `${tokens.join("|")}#${tiles.join(";")}`;
  });

test("refresh mid-game keeps seat, turn banner and board", async ({ browser, baseURL }) => {
  const base = baseURL ?? DEFAULT_BASE;
  const A = await createRoom(browser, "Alice", 0);
  const pages: RoomPage[] = [A];
  try {
    const B = await joinByLink(browser, `${base}/r/${A.code}`, 1, "Bob");
    pages.push(B);
    await waitForLobby(B.page);
    await expect(A.page.locator(".player-card:not(.empty)")).toHaveCount(2, { timeout: 15000 });
    await startMatch(A.page);
    await Promise.all([waitForPlay(A.page), waitForPlay(B.page)]);
    await Promise.all([readyBoard(A.page), readyBoard(B.page)]);

    const before = {
      seat: await ownSeat(B.page),
      aBanner: await bannerKey(A.page),
      bBanner: await bannerKey(B.page),
      aBoard: await boardKey(A.page),
      bBoard: await boardKey(B.page),
    };

    await B.page.reload();
    await waitForPlay(B.page);
    await readyBoard(B.page);
    await expect(A.page.getByTestId("away-badge")).toHaveCount(0, { timeout: 15000 });

    expect(await ownSeat(B.page)).toBe(before.seat);
    await expect.poll(() => bannerKey(A.page)).toBe(before.aBanner);
    await expect.poll(() => bannerKey(B.page)).toBe(before.bBanner);
    await expect.poll(() => boardKey(A.page)).toBe(before.aBoard);
    await expect.poll(() => boardKey(B.page)).toBe(before.bBoard);

    const turn = await currentTurnSeat(A.page);
    const actor = turn === before.seat ? B.page : A.page;
    await takeTurn(actor);
    await expect.poll(async () => currentTurnSeat(A.page), { timeout: 15000 }).not.toBe(turn);
    assertClean([["A", A.errors], ["B", B.errors]]);
  } finally {
    await closeAll(pages);
  }
});

test("away and return shows badge then clears on the same seat", async ({ browser, baseURL }) => {
  const base = baseURL ?? DEFAULT_BASE;
  const A = await createRoom(browser, "Alice", 0);
  const pages: RoomPage[] = [A];
  try {
    const B = await joinByLink(browser, `${base}/r/${A.code}`, 1, "Bob");
    pages.push(B);
    await waitForLobby(B.page);
    await expect(A.page.locator(".player-card:not(.empty)")).toHaveCount(2, { timeout: 15000 });
    await startMatch(A.page);
    await Promise.all([waitForPlay(A.page), waitForPlay(B.page)]);
    await Promise.all([readyBoard(A.page), readyBoard(B.page)]);

    const seat = await ownSeat(B.page);
    await leaveTemporarily(B.page);
    await expect(A.page.getByTestId(`seat-card-${seat}`).getByTestId("away-badge")).toBeVisible({ timeout: 5000 });

    await comeBack(B.page);
    await waitForPlay(B.page);
    await readyBoard(B.page);
    await expect(A.page.getByTestId(`seat-card-${seat}`).getByTestId("away-badge")).toHaveCount(0, { timeout: 15000 });
    expect(await ownSeat(B.page)).toBe(seat);
    assertClean([["A", A.errors], ["B", B.errors]]);
  } finally {
    await closeAll(pages);
  }
});

test("host handover moves host badge and logs it; old host does not reclaim it", async ({ browser, baseURL }) => {
  const base = baseURL ?? DEFAULT_BASE;
  const A = await createRoom(browser, "Alice", 0);
  const pages: RoomPage[] = [A];
  try {
    const B = await joinByLink(browser, `${base}/r/${A.code}`, 1, "Bob");
    pages.push(B);
    await waitForLobby(B.page);
    await expect(A.page.locator(".player-card:not(.empty)")).toHaveCount(2, { timeout: 15000 });
    await startMatch(A.page);
    await Promise.all([waitForPlay(A.page), waitForPlay(B.page)]);
    await Promise.all([readyBoard(A.page), readyBoard(B.page)]);
    await expect(A.page.getByTestId("seat-card-0").getByTestId("host-badge")).toBeVisible();

    await leaveTemporarily(A.page);
    await expect(B.page.getByTestId("seat-card-1").getByTestId("host-badge")).toBeVisible({ timeout: 15000 });
    const hostLine = B.page.getByTestId("log-line").filter({ hasText: "is now the host" });
    await expect(hostLine.first()).toBeVisible({ timeout: 15000 });
    await expect(hostLine.first()).toContainText("Bob is now the host.");

    await comeBack(A.page);
    await waitForPlay(A.page);
    await readyBoard(A.page);
    await expect(A.page.getByTestId("seat-card-0").getByTestId("host-badge")).toHaveCount(0, { timeout: 15000 });
    await expect(A.page.getByTestId("seat-card-1").getByTestId("host-badge")).toBeVisible({ timeout: 15000 });
    await expect(B.page.getByTestId("seat-card-1").getByTestId("host-badge")).toBeVisible();
    assertClean([["A", A.errors], ["B", B.errors]]);
  } finally {
    await closeAll(pages);
  }
});

test("late spectator joins read-only and extra spectators are refused", async ({ browser, baseURL }) => {
  const base = baseURL ?? DEFAULT_BASE;
  const A = await createRoom(browser, "Alice", 0);
  const pages: RoomPage[] = [A];
  try {
    const url = `${base}/r/${A.code}`;
    const B = await joinByLink(browser, url, 1, "Bob");
    pages.push(B);
    await waitForLobby(B.page);
    const C = await joinByLink(browser, url, "spectate", "Cara");
    pages.push(C);
    await waitForLobby(C.page);
    await expect(A.page.locator(".player-card:not(.empty)")).toHaveCount(2, { timeout: 15000 });
    await startMatch(A.page);
    await Promise.all([waitForPlay(A.page), waitForPlay(B.page)]);
    await Promise.all([readyBoard(A.page), readyBoard(B.page)]);
    await expect(C.page.getByTestId("turn-banner")).toBeVisible({ timeout: 15000 });
    await expect(C.page.locator(".board-frame-wrap")).toBeVisible({ timeout: 15000 });

    const D = await joinByLink(browser, url, "spectate", "Dana");
    pages.push(D);
    await expect(D.page.getByTestId("turn-banner")).toBeVisible({ timeout: 15000 });
    await expect(D.page.locator(".board-frame-wrap")).toBeVisible();
    await expect(D.page.locator(".player-strip")).toBeVisible();
    await expect(D.page.locator(".board-stage")).toHaveAttribute("data-interactive", "false");
    await expect(D.page.getByTestId("roll-button")).toHaveCount(0);
    await expect(D.page.getByTestId("spectator-list")).toContainText("Cara");
    await expect(D.page.getByTestId("spectator-list")).toContainText("Dana");

    const E = await joinByLink(browser, url, "spectate", "Eve");
    pages.push(E);
    await expect(E.page.getByText("The spectator area is full.", { exact: true })).toBeVisible({ timeout: 15000 });
    await expect(E.page.getByTestId("spectate")).toBeVisible();
    const F = await joinByLink(browser, url, "spectate", "Finn");
    pages.push(F);
    await expect(F.page.getByText("The spectator area is full.", { exact: true })).toBeVisible({ timeout: 15000 });
    await expect(F.page.getByTestId("spectate")).toBeVisible();

    assertClean([["A", A.errors], ["B", B.errors], ["C", C.errors], ["D", D.errors], ["E", E.errors], ["F", F.errors]]);
  } finally {
    await closeAll(pages);
  }
});

test("three-player turn order follows Red Green Yellow Blue among seated seats", async ({ browser, baseURL }) => {
  test.setTimeout(180000);
  const base = baseURL ?? DEFAULT_BASE;
  const A = await createRoom(browser, "Alice", 0);
  const pages: RoomPage[] = [A];
  try {
    const url = `${base}/r/${A.code}`;
    const B = await joinByLink(browser, url, 3, "Bob");
    pages.push(B);
    const C = await joinByLink(browser, url, 2, "Cara");
    pages.push(C);
    await Promise.all([waitForLobby(B.page), waitForLobby(C.page)]);
    await expect(A.page.locator(".player-card:not(.empty)")).toHaveCount(3, { timeout: 15000 });
    await startMatch(A.page);
    await Promise.all([waitForPlay(A.page), waitForPlay(B.page), waitForPlay(C.page)]);
    await Promise.all([readyBoard(A.page), readyBoard(B.page), readyBoard(C.page)]);

    const bySeat = new Map<number, Page>([[0, A.page], [3, B.page], [2, C.page]]);
    const seatedOrder = [0, 3, 2];
    const first = await currentTurnSeat(A.page);
    expect(seatedOrder).toContain(first);
    const expected = Array.from({ length: 4 }, (_, index) =>
      seatedOrder[(seatedOrder.indexOf(first) + index) % seatedOrder.length],
    );

    const seen: number[] = [];
    for (const expectedSeat of expected) {
      await expect.poll(async () => currentTurnSeat(A.page), { timeout: 15000 }).toBe(expectedSeat);
      const seat = await currentTurnSeat(A.page);
      seen.push(seat);
      const actor = bySeat.get(seat);
      if (actor === undefined) throw new Error(`no page for seat ${seat}`);
      await takeTurn(actor);
    }

    expect(seen).toEqual(expected);
    assertClean([["A", A.errors], ["B", B.errors], ["C", C.errors]]);
  } finally {
    await closeAll(pages);
  }
});

test("seat refusals for taken colour and joining after start", async ({ browser, baseURL }) => {
  const base = baseURL ?? DEFAULT_BASE;
  const A = await createRoom(browser, "Alice", 0);
  const pages: RoomPage[] = [A];
  try {
    const url = `${base}/r/${A.code}`;
    const B = await joinByLink(browser, url, 0, "Bob");
    pages.push(B);
    await expect(B.page.getByText("Red is already taken. Choose another color or spectate.", { exact: true })).toBeVisible({ timeout: 15000 });
    await expect(B.page.getByTestId("seat-any")).toBeVisible();

    await B.page.getByTestId("seat-1").click();
    await waitForLobby(B.page);
    await expect(A.page.locator(".player-card:not(.empty)")).toHaveCount(2, { timeout: 15000 });
    await expect(A.page.getByTestId("seat-card-1")).toContainText("Bob");
    await startMatch(A.page);
    await Promise.all([waitForPlay(A.page), waitForPlay(B.page)]);
    await Promise.all([readyBoard(A.page), readyBoard(B.page)]);

    const C = await joinByLink(browser, url, 2, "Cara");
    pages.push(C);
    await expect(C.page.getByText("This match has already started. Join as a spectator.", { exact: true })).toBeVisible({ timeout: 15000 });
    await expect(C.page.getByTestId("seat-any")).toBeVisible();
    assertClean([["A", A.errors], ["B", B.errors], ["C", C.errors]]);
  } finally {
    await closeAll(pages);
  }
});
