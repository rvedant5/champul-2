import { expect, type Page } from "@playwright/test";
import type { RoomPage } from "./helpers";

export const DEFAULT_BASE = "https://champul2.champul.workers.dev";

export interface CleanOptions {
  socket?: boolean;
  network?: boolean;
}

/** Filter expected browser noise; WebSocket/network chatter is only ignored where a live socket ran. */
export const cleanErrors = (errors: string[], options: CleanOptions = {}): string[] =>
  errors.filter((error) => {
    if (/favicon/i.test(error) || /third-party/i.test(error)) return false;
    if (options.socket && /WebSocket/i.test(error)) return false;
    if (options.network && /ERR_/.test(error)) return false;
    return true;
  });

export const assertClean = (named: Array<[string, string[]]>, options: CleanOptions = {}): void => {
  for (const [label, errors] of named) {
    const bad = cleanErrors(errors, options);
    expect(bad, `${label} console/page errors: ${bad.join("\n")}`).toEqual([]);
  }
};

export const closeAll = async (pages: RoomPage[]): Promise<void> => {
  await Promise.all(pages.map((entry) => entry.context.close()));
};

export const readyBoard = async (page: Page): Promise<void> => {
  await expect(page.locator(".board-frame-wrap")).toBeVisible({ timeout: 15000 });
  await expect(page.locator('[data-testid^="token-"]').first()).toBeVisible({ timeout: 15000 });
  await expect(page.getByTestId("turn-banner")).toBeVisible({ timeout: 15000 });
};

export const ROOM_ERRORS: CleanOptions = { socket: true, network: true };
