import { expect, type Page } from "@playwright/test";

export const HOME_SOURCE: Record<number, [number, number]> = {
  0: [0, 2],
  1: [2, 4],
  2: [4, 2],
  3: [2, 0],
};

export async function ownSeat(page: Page): Promise<number> {
  const seat = await page.locator('[data-testid^="token-"].own').first().getAttribute("data-seat");
  if (seat === null) throw new Error("own seat not found");
  const n = Number(seat);
  if (!Number.isInteger(n) || n < 0 || n > 3) throw new Error(`bad own seat ${seat}`);
  return n;
}

export async function clickSourceThenDestIfNeeded(page: Page, sourceRow: number, sourceCol: number): Promise<void> {
  await page.getByTestId(`tile-${sourceRow}-${sourceCol}`).click({ timeout: 10000 });
  const dest = page.locator(".board-tile.dest-move, .board-tile.dest-capture, .board-tile.dest-goal, .board-tile.dest-choice").first();
  const appeared = await dest.waitFor({ state: "visible", timeout: 1200 }).then(() => true).catch(() => false);
  if (appeared) {
    await dest.click({ timeout: 10000 });
  }
}

export async function rollAndMoveOwnHome(page: Page): Promise<{ seat: number; tokenId: string }> {
  const seat = await ownSeat(page);
  const home = HOME_SOURCE[seat];
  const token = page.locator(`[data-testid^="token-"][data-seat="${seat}"]`).first();
  const tokenId = await token.getAttribute("data-testid");
  if (!tokenId) throw new Error("own token not found");
  await expect(page.getByTestId("roll-button")).toBeEnabled({ timeout: 15000 });
  await page.getByTestId("roll-button").click();
  await expect(page.locator('[data-testid^="bank-chip-"]').first()).toBeVisible({ timeout: 10000 });
  await clickSourceThenDestIfNeeded(page, home[0], home[1]);
  return { seat, tokenId };
}

export async function rollAndMoveSelectedToken(page: Page, tokenTestId: string): Promise<void> {
  const token = page.getByTestId(tokenTestId);
  await expect(token).toBeVisible({ timeout: 10000 });
  const src = await token.evaluate((el) => ({
    row: el.getAttribute("data-source-row"),
    col: el.getAttribute("data-source-col"),
  }));
  if (src.row === null || src.col === null) throw new Error("token source coords missing");
  await expect(page.getByTestId("roll-button")).toBeEnabled({ timeout: 15000 });
  await page.getByTestId("roll-button").click();
  await expect(page.locator('[data-testid^="bank-chip-"]').first()).toBeVisible({ timeout: 10000 });
  await clickSourceThenDestIfNeeded(page, Number(src.row), Number(src.col));
}

export async function rollAndMoveToken(page: Page, tokenTestId: string): Promise<void> {
  const roll = page.getByTestId("roll-button");
  await expect(roll).toBeEnabled({ timeout: 15000 });
  await roll.click();
  await expect(page.locator('[data-testid^="bank-chip-"]').first()).toBeVisible({ timeout: 10000 });
  // click the token's current tile by clicking token center (token sits on tile)
  await page.getByTestId(tokenTestId).click({ timeout: 10000, force: true });
}
