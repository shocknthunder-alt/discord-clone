import { expect, test, type Page } from "@playwright/test";
import { api, closeAll, openAs, openServer, openTextChannel, register, screenshotsOnFailure, serverWith } from "./helpers";

screenshotsOnFailure();

/**
 * 🛡️✨ (2026-12-04) Шмирколет: every 20 fireflies in a flight = a shield that takes one hit; a rare golden firefly
 * (+10, 5 s slow motion); the ❓ legend. Pictures: explore/bat-help.png, bat-shield.png, bat-gold.png.
 */
type G = {
  state: string;
  x: number;
  y: number;
  t: number;
  fireflies: number;
  shield: boolean;
  safeT: number;
  slowT: number;
  flies: unknown[];
  gates: { x: number; gapY: number; gap: number; move: number; period: number; phase: number; passed: boolean; i: number; biome: number; seed: number }[];
  gapCenter: (g: unknown) => number;
};
const game = <T,>(p: Page, fn: (g: G) => T) => p.evaluate(`(${fn.toString()})(window.__batGame())`) as Promise<T>;

async function autopilot(p: Page, on: boolean) {
  await p.evaluate((enable) => {
    const w = window as unknown as { __batAuto?: number; __bat: () => { state: string; y: number; vy: number; x: number; gates: { x: number; c: number }[] }; __batPress: () => void };
    if (w.__batAuto) clearInterval(w.__batAuto);
    w.__batAuto = undefined;
    if (!enable) return;
    w.__batAuto = window.setInterval(() => {
      const s = w.__bat();
      if (s.state !== "play") return;
      const next = s.gates.find((g) => g.x + 74 > s.x - 14);
      const target = next ? next.c + 18 : 300;
      if (s.y > target && s.vy > -80) w.__batPress();
    }, 16);
  }, on);
}

test("щит на 20 светулки поема един удар, златна светулка = +10 и забавен кадър, легенда", async ({ browser }) => {
  test.setTimeout(120_000);
  const u = await register("batshield");
  const server = await serverWith(u);
  await api(u.token, "POST", `/servers/${server.id}/text-channels`, { name: "шмирколет", type: "bat" });
  const a = await openAs(browser, u);
  await a.page.setViewportSize({ width: 1500, height: 900 });
  await openServer(a.page, server.name);
  await openTextChannel(a.page, "шмирколет");

  // the legend
  await a.page.locator(".bat-help-btn").first().click();
  await expect(a.page.locator(".bat-leg")).toHaveCount(7);
  await expect(a.page.locator(".bat-help")).toContainText("Щит");
  await expect(a.page.locator(".bat-help")).toContainText("Златна светулка");
  await a.page.waitForTimeout(300);
  await a.page.screenshot({ path: "explore/bat-help.png" });
  await a.page.keyboard.press("Escape");
  await expect(a.page.locator(".bat-help")).toHaveCount(0);
  await expect(a.page.locator(".bat-menu")).toBeVisible(); // Escape did not start a flight

  // fly, then 19 fireflies + one more right at the bird → a shield
  await a.page.locator(".bat-stage").click({ position: { x: 300, y: 300 } });
  await autopilot(a.page, true);
  await a.page.waitForTimeout(1500);
  await game(a.page, (g) => {
    g.fireflies = 19;
    g.flies.push({ x: g.x + 4, y: g.y, phase: 0, taken: false, takenT: 0 });
  });
  await expect.poll(() => game(a.page, (g) => g.shield)).toBe(true);
  await a.page.waitForTimeout(400);
  await a.page.screenshot({ path: "explore/bat-shield.png" });

  // a gate right on the bird: the shield pops, the flight goes on
  await game(a.page, (g) => {
    g.gates.push({ i: 999, x: g.x - 20, gapY: 2000, gap: 60, move: 0, period: 3, phase: 0, passed: true, biome: 0, seed: 1 });
  });
  await expect.poll(() => game(a.page, (g) => g.shield)).toBe(false);
  expect(await game(a.page, (g) => g.state)).toBe("play");
  expect(await game(a.page, (g) => g.safeT)).toBeGreaterThan(0);

  // a golden firefly just ahead: +10 and slow motion
  const before = await game(a.page, (g) => g.fireflies);
  await game(a.page, (g) => {
    const gate = g.gates.find((x) => x.i !== 999 && x.x > g.x) ?? g.gates[g.gates.length - 1]!;
    g.flies.push({ x: g.x + 150, y: 0, phase: 0, taken: false, takenT: 0, gold: { gate, off: g.y - g.gapCenter(gate) } });
  });
  await a.page.waitForTimeout(250);
  await a.page.screenshot({ path: "explore/bat-gold-ahead.png", clip: { x: 360, y: 60, width: 880, height: 700 } });
  // and one right on the bird (the one ahead may be missed by the autopilot)
  await game(a.page, (g) => {
    const gate = g.gates[g.gates.length - 1]!;
    g.flies.push({ x: g.x + 4, y: 0, phase: 0, taken: false, takenT: 0, gold: { gate, off: g.y - g.gapCenter(gate) } });
  });
  await expect.poll(() => game(a.page, (g) => g.slowT), { timeout: 5_000 }).toBeGreaterThan(0);
  expect(await game(a.page, (g) => g.fireflies)).toBeGreaterThanOrEqual(before + 10);
  await a.page.waitForTimeout(300);
  await a.page.screenshot({ path: "explore/bat-gold.png" });
  await autopilot(a.page, false);
  await closeAll(a.context);
});
