import { expect, test, type CDPSession, type Page } from "@playwright/test";
import { api, closeAll, expectNoCrashes, openAs, register, screenshotsOnFailure, serverWith } from "./helpers";

screenshotsOnFailure();

/** Real touch input (Playwright only has touchscreen.tap): a finger from a to b in `steps` moves over `ms`. */
async function swipe(cdp: CDPSession, page: Page, from: [number, number], to: [number, number], ms = 200, steps = 8) {
  const pt = (x: number, y: number) => [{ x, y, id: 1, radiusX: 4, radiusY: 4, force: 1 }];
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: pt(...from) });
  for (let i = 1; i <= steps; i++) {
    const k = i / steps;
    await page.waitForTimeout(ms / steps);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: pt(from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k) });
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
}

async function phoneIn(browser: import("@playwright/test").Browser, channel: string, type: string) {
  const ana = await register("ana");
  const server = await serverWith(ana);
  await api(ana.token, "POST", `/servers/${server.id}/text-channels`, { name: channel, type });
  const a = await openAs(browser, ana, { viewport: { width: 393, height: 851 }, isMobile: true, deviceScaleFactor: 2 });
  const p = a.page;
  await p.locator(`.server-icon[title^="${server.name}"]`).tap();
  if (!(await p.locator(".channel-item", { hasText: channel }).first().isVisible().catch(() => false))) await p.locator(".games-title-text").first().tap();
  await p.locator(".channel-item", { hasText: channel }).first().tap();
  const cdp = await a.context.newCDPSession(p);
  return { a, p, cdp };
}

test.describe("📱 Игрите на телефон", () => {
  test("Шметрис: лента горе, жестове по кладенеца", async ({ browser }) => {
    const { a, p, cdp } = await phoneIn(browser, "шметрис", "blocks");
    await p.getByRole("button", { name: /Играй/ }).first().tap();
    await expect(p.locator(".blk-phone-bar")).toBeVisible();
    // the well + the buttons fit on the screen (nothing to scroll to while playing)
    const well = (await p.locator(".blk-well-wrap").boundingBox())!;
    const pad = (await p.locator(".blk-touch").boundingBox())!;
    expect(pad.y + pad.height).toBeLessThanOrEqual(851 + 1);
    const game = () =>
      p.evaluate(() => {
        const g = (window as unknown as { __blocksGame: () => { active: { x: number; y: number; rot: number; type: string } | null; hold: string | null; pieces: number } }).__blocksGame();
        return { ...g.active!, hold: g.hold, pieces: g.pieces };
      });
    const cx = well.x + well.width / 2;
    const cy = well.y + well.height * 0.4;
    const cell = well.width / 10;
    // tap = rotate (an O piece doesn't turn: drop it first)
    if ((await game()).type === "O") await p.evaluate(() => (window as unknown as { __blocksGame: () => { hardDrop(): void } }).__blocksGame().hardDrop());
    await expect.poll(async () => (await game()).type).not.toBe("O");
    const r0 = (await game()).rot;
    await swipe(cdp, p, [cx, cy], [cx + 1, cy + 1], 60, 2);
    await expect.poll(async () => (await game()).rot).not.toBe(r0);
    // slide right 3 cells
    const x0 = (await game()).x;
    await swipe(cdp, p, [cx - cell * 2, cy], [cx + cell * 1.2, cy], 300, 10);
    await expect.poll(async () => (await game()).x).toBeGreaterThan(x0);
    // flick up = hold
    const t0 = (await game()).type;
    await swipe(cdp, p, [cx, cy + cell * 3], [cx, cy - cell * 2], 80, 3);
    await expect.poll(async () => (await game()).hold).toBe(t0);
    // flick down = hard drop (a piece is placed)
    const n0 = (await game()).pieces;
    await swipe(cdp, p, [cx, cy - cell * 2], [cx, cy + cell * 4], 60, 3);
    await expect.poll(async () => (await game()).pieces).toBeGreaterThan(n0);
    await p.screenshot({ path: "explore/phone-blocks-gestures.png" });
    expectNoCrashes(p);
    await closeAll(a.context);
  });
});
