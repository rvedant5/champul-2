import { expect, type Page } from "@playwright/test";

export type WalkSample = {
  t: number;
  page: string;
  token: string;
  seat: string | null;
  rect: { x: number; y: number; width: number; height: number };
  boardRect: { x: number; y: number; width: number; height: number };
  opacity: number;
  visibility: string;
  display: string;
  centerInViewport: boolean;
  hitInside: boolean;
  hitToken: string | null;
  inBoard: boolean;
  slimeVisible: boolean;
  spriteReady: boolean;
  spriteFrameInSheet: boolean;
  spriteBg: string;
  slimeOpacity: number;
  slimeRect: { width: number; height: number };
};

export async function startWalkSampling(page: Page, label: string, durationMs: number): Promise<void> {
  // Bring the board that owns walking tokens into view before sampling (dev page has two boards).
  await page.locator(".board-stage").last().scrollIntoViewIfNeeded();
  await page.evaluate(({ label, durationMs }) => {
    const w = window as any;
    w.__walkSamples = w.__walkSamples || {};
    w.__walkDone = w.__walkDone || {};
    w.__walkSamples[label] = [];
    w.__walkDone[label] = false;
    const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
    void (async () => {
      const start = performance.now();
      while (performance.now() - start < durationMs) {
        const walkers = Array.from(document.querySelectorAll('[data-testid^="token-"][data-walking="true"]'));
        if (walkers.length > 0) {
          for (const el of walkers) {
            // Dev board has two boards; measure against the one that owns this walking token.
            const boardEl = el.closest(".board-frame-wrap") ?? document.querySelector(".board-frame-wrap");
            if (!boardEl) continue;
            const b = boardEl.getBoundingClientRect();
            const r = el.getBoundingClientRect();
            const cs = getComputedStyle(el);
            const cx = r.left + r.width / 2;
            const cy = r.top + r.height / 2;
            const vv = window.visualViewport;
            const vw = vv ? vv.width : window.innerWidth;
            const vh = vv ? vv.height : window.innerHeight;
            const centerInViewport = cx >= 0 && cx <= vw && cy >= 0 && cy <= vh;
            const hit = document.elementFromPoint(cx, cy);
            const hitToken = hit?.closest('[data-testid^="token-"]')?.getAttribute("data-testid") ?? null;
            const inBoard = r.left >= b.left - b.width / 5 && r.top >= b.top - b.height / 5 && r.right <= b.right + b.width / 5 && r.bottom <= b.bottom + b.height / 5;
            const tokenId = el.getAttribute("data-testid");
            const cxIn = cx >= r.left && cx <= r.right && cy >= r.top && cy <= r.bottom;
            const hitIsToken = hitToken === tokenId;
            const hitIsTile = !!hit?.closest('[data-testid^="tile-"]');
            const stack = (document.elementsFromPoint ? document.elementsFromPoint(cx, cy) : [hit]).filter(Boolean) as Element[];
            const stackHasToken = stack.some((n) => n.closest?.('[data-testid^="token-"]')?.getAttribute("data-testid") === tokenId);
            // Slime sprite diagnostics: catch an off-sheet frame or an unloaded/paint-starved sheet.
            const slime = el.querySelector(".slime") as HTMLElement | null;
            const strip = slime?.querySelector(".slime-strip") as HTMLElement | null;
            const slimeCs = slime ? getComputedStyle(slime) : null;
            const stripCs = strip ? getComputedStyle(strip) : null;
            const spriteBg = stripCs ? stripCs.backgroundImage : "none";
            const slimeRect = slime ? slime.getBoundingClientRect() : { width: 0, height: 0 };
            const slimeOpacity = slimeCs ? Number.parseFloat(slimeCs.opacity || "1") : 0;
            // data-sprite-ready is set by preload/onload; a freshly mounted probe can lag a frame even when sheet is decoded.
            const spriteReady = !!slime
              && slime.getAttribute("data-sprite-ready") === "true"
              && !slime.classList.contains("slime-loading")
              && spriteBg.startsWith("url(");
            let spriteFrameInSheet = false;
            if (strip && stripCs && slimeCs) {
              try {
                const startX = Number.parseFloat(slimeCs.getPropertyValue("--slime-start-x"));
                const shift = Number.parseFloat(slimeCs.getPropertyValue("--slime-shift"));
                const matrix = new DOMMatrixReadOnly(stripCs.transform);
                spriteFrameInSheet = Number.isFinite(startX) && Number.isFinite(shift)
                  && matrix.m41 >= startX + shift - 1 && matrix.m41 <= startX + 1;
              } catch { /* transform unreadable -> fail the sample */ }
            }
            const slimeVisible = spriteReady && spriteFrameInSheet
              && slimeOpacity >= 0.9
              && !!slimeCs && slimeCs.visibility === "visible" && slimeCs.display !== "none"
              && slimeRect.width > 0 && slimeRect.height > 0;
            w.__walkSamples[label].push({
              t: Math.round(performance.now() - start),
              page: label,
              token: tokenId,
              seat: el.getAttribute("data-seat"),
              rect: { x: r.x, y: r.y, width: r.width, height: r.height },
              boardRect: { x: b.x, y: b.y, width: b.width, height: b.height },
              opacity: Number.parseFloat(cs.opacity || "1"),
              visibility: cs.visibility,
              display: cs.display,
              centerInRect: cxIn,
              centerInViewport,
              hitInside: hitIsToken || stackHasToken || (cxIn && hitIsTile),
              hitToken,
              inBoard,
              slimeVisible,
              spriteReady,
              spriteFrameInSheet,
              spriteBg,
              slimeOpacity,
              slimeRect: { width: slimeRect.width, height: slimeRect.height },
            });
          }
        }
        await sleep(50);
      }
      w.__walkDone[label] = true;
    })();
  }, { label, durationMs });
}

export async function readWalkSamples(page: Page, label: string, durationMs: number): Promise<WalkSample[]> {
  await page.waitForTimeout(durationMs + 150);
  return await page.evaluate((label) => {
    const w = window as any;
    return (w.__walkSamples && w.__walkSamples[label]) ? w.__walkSamples[label] : [];
  }, label) as WalkSample[];
}

export function assertWalkSamples(samples: WalkSample[], label: string): void {
  expect(samples.length, `${label} should have walking samples`).toBeGreaterThanOrEqual(3);
  const bad = samples.filter((s) =>
    s.rect.width <= 0 ||
    s.rect.height <= 0 ||
    !s.inBoard ||
    s.opacity < 0.9 ||
    s.visibility !== "visible" ||
    s.display === "none" ||
    (s.centerInViewport && !s.hitInside) ||
    !s.slimeVisible,
  );
  expect(bad, `${label} bad walk samples: ${JSON.stringify(bad.slice(0, 3))}`).toEqual([]);
}
