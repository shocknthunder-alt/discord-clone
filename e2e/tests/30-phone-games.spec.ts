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
  await p.locator(".games-title-text").first().waitFor();
  if (!(await p.locator(".channel-item", { hasText: channel }).first().isVisible().catch(() => false))) await p.locator(".games-title-text").first().tap();
  await p.locator(".channel-item", { hasText: channel }).first().tap();
  const cdp = await a.context.newCDPSession(p);
  return { a, p, cdp };
}

test.describe("📱 Игрите на телефон", () => {
  // 2026-12-10, a friend: die while holding the joystick, press "Пак" — the new hero walked off by itself
  test("Шмиркленд: джойстикът не остава натиснат след смърт и „Пак“", async ({ browser }) => {
    test.setTimeout(120_000);
    const { a, p, cdp } = await phoneIn(browser, "шмиркленд", "survivors");
    await p.getByRole("button", { name: /Играй сам/ }).first().tap();
    await expect(p.locator(".sv-ability.big")).toBeVisible();
    type W = { players: { x: number; y: number; hp: number; dead: boolean }[]; over: boolean };
    const me = () => p.evaluate(() => (window as unknown as { __survWorld: () => W }).__survWorld().players[0]!);
    const f1 = (x: number, y: number) => ({ x, y, id: 1, radiusX: 4, radiusY: 4, force: 1 });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [f1(100, 500)] });
    for (let i = 1; i <= 5; i++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [f1(100 + i * 10, 500)] });
    await expect(p.locator(".sv-joy")).toBeVisible();
    // the hero dies with the finger still down; the finger is lifted over the death screen
    await p.evaluate(() => {
      const w = (window as unknown as { __survWorld: () => W }).__survWorld();
      for (const pl of w.players) {
        pl.hp = 0;
        pl.dead = true;
      }
      w.over = true;
    });
    const again = p.getByRole("button", { name: /Пак/ }).first();
    await expect(again).toBeVisible({ timeout: 15_000 });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [f1(150, 500)] });
    await p.waitForTimeout(300);
    // ONE tap is enough (Chrome used to swallow the click after the joystick finger)
    await again.tap();
    await expect(p.locator(".sv-ability.big")).toBeVisible();
    await expect(p.locator(".sv-joy")).toHaveCount(0);
    const x0 = (await me()).x;
    await p.waitForTimeout(1500);
    expect(Math.abs((await me()).x - x0)).toBeLessThan(2);
    // and the joystick still works for a new finger
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [f1(100, 500)] });
    for (let i = 1; i <= 5; i++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [f1(100 + i * 10, 500)] });
    await p.waitForTimeout(600);
    expect((await me()).x).toBeGreaterThan(x0 + 5);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [f1(150, 500)] });
    expectNoCrashes(p);
    await closeAll(a.context);
  });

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

  test("Шмиркленд: умение и претъркулване с втори пръст, докато вървиш; без подсказка след тап", async ({ browser }) => {
    test.setTimeout(120_000);
    const { a, p, cdp } = await phoneIn(browser, "шмиркленд", "survivors");
    await p.getByRole("button", { name: /Играй сам/ }).first().tap();
    await expect(p.locator(".sv-ability.big")).toBeVisible();
    type W = { players: { skillCd: number; dashCd: number; x: number }[] };
    const me = () => p.evaluate(() => (window as unknown as { __survWorld: () => W }).__survWorld().players[0]!);
    await expect.poll(async () => (await me()).skillCd, { timeout: 15_000 }).toBeLessThanOrEqual(0);
    const box = async (sel: string) => {
      const b = (await p.locator(sel).first().boundingBox())!;
      return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
    };
    const skill = await box(".sv-ability.big");
    const dash = await box(".sv-ability:not(.big):not(.sv-cons)");
    const f1 = (x: number, y: number) => ({ x, y, id: 1, radiusX: 4, radiusY: 4, force: 1 });
    const f2 = (x: number, y: number) => ({ x, y, id: 2, radiusX: 4, radiusY: 4, force: 1 });
    p.on("console", (m) => m.text().startsWith("PE ") && console.log(m.text()));
    await p.evaluate(() => {
      for (const t of ["pointerdown", "pointerup", "pointercancel"]) document.addEventListener(t, (e) => console.log("PE", t, (e as PointerEvent).pointerId, (e.target as Element).className), true);
    });
    // finger 1 holds the joystick and walks
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [f1(100, 500)] });
    for (let i = 1; i <= 5; i++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [f1(100 + i * 10, 500)] });
    await p.waitForTimeout(300);
    // finger 2 taps the skill, then the dash, while finger 1 stays down
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [f1(150, 500), f2(dash.x, dash.y)] });
    // (CDP: touchEnd lists the fingers that LEFT the screen)
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [f2(dash.x, dash.y)] });
    await expect.poll(async () => (await me()).dashCd).toBeGreaterThan(0);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [f1(150, 500), f2(skill.x, skill.y)] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [f2(skill.x, skill.y)] });
    await expect.poll(async () => (await me()).skillCd).toBeGreaterThan(0);
    const x0 = (await me()).x;
    await p.waitForTimeout(400);
    expect((await me()).x).toBeGreaterThan(x0); // finger 1 still walks right
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [f1(150, 500)] });
    // still walking right meanwhile? (the joystick kept working) + no tip box left over the screen
    await p.waitForTimeout(500);
    await expect(p.locator(".sv-data-tip")).toHaveCount(0);
    await p.screenshot({ path: "explore/phone-surv-twofinger.png" });
    expectNoCrashes(p);
    await closeAll(a.context);
  });
});
