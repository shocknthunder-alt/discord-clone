import { expect, test, type Page } from "@playwright/test";
import { api, closeAll, expectNoCrashes, openAs, openServer, openTextChannel, register, screenshotsOnFailure, serverWith } from "./helpers";

screenshotsOnFailure();

type BatState = { state: string; phase: string; score: number; y: number; vy: number; fireflies: number; x: number; gates: { x: number; c: number; gap: number }[] };
const batState = (p: Page) => p.evaluate(() => (window as unknown as { __bat: () => BatState }).__bat());

/** A simple autopilot inside the page: beat the wings when below the next gap's centre and falling. */
async function autopilot(p: Page, on: boolean) {
  await p.evaluate((enable) => {
    const w = window as unknown as { __batAuto?: number; __bat: () => BatState; __batPress: () => void };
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

test.describe("🦇 Шмирколет", () => {
  test.setTimeout(150_000);

  test("меню → лети (автопилот минава препятствия) → четирите карти → пада → резултатът е в класацията", async ({ browser }) => {
    const u = await register("bat");
    const server = await serverWith(u);
    const { textChannel } = await api<{ textChannel: { id: string } }>(u.token, "POST", `/servers/${server.id}/text-channels`, { name: "шмирколет", type: "bat" });
    const a = await openAs(browser, u);
    await a.page.setViewportSize({ width: 1500, height: 900 });
    await openServer(a.page, server.name);
    await openTextChannel(a.page, "шмирколет");

    await expect(a.page.locator(".bat-menu")).toBeVisible();
    await a.page.waitForTimeout(800);
    await a.page.screenshot({ path: "explore/bat-menu.png" });

    // a real flight: the autopilot passes gates, then stops → falls → saved as the best
    await a.page.locator(".bat-stage").click({ position: { x: 300, y: 300 } });
    await autopilot(a.page, true);
    await expect.poll(async () => (await batState(a.page)).score, { timeout: 40_000, message: "минава препятствия" }).toBeGreaterThanOrEqual(6);
    await a.page.screenshot({ path: "explore/bat-village.png" });
    await autopilot(a.page, false);
    await expect(a.page.locator(".bat-over")).toBeVisible({ timeout: 10_000 });
    const real = (await batState(a.page)).score;
    await expect
      .poll(async () => (await api<{ mine: { best: number } | null }>(u.token, "GET", `/text-channels/${textChannel.id}/bat`)).mine?.best ?? 0, { timeout: 10_000 })
      .toBe(real);
    await expect(a.page.locator(".bat-top-row.me")).toBeVisible();

    // again with one press, then jump through the places for pictures
    await a.page.waitForTimeout(500);
    await a.page.keyboard.press("Space");
    await expect(a.page.locator(".bat-over")).toHaveCount(0);
    await autopilot(a.page, true);

    for (const [score, name] of [
      [15, "forest"],
      [35, "pirin"],
      [60, "stars"],
    ] as const) {
      // the test bot is not perfect with swaying gates: if it falls, fly again and jump there again
      let alive = false;
      for (let tries = 0; tries < 4 && !alive; tries++) {
        if ((await batState(a.page)).state !== "play") {
          await expect(a.page.locator(".bat-over")).toBeVisible({ timeout: 10_000 });
          await a.page.waitForTimeout(500);
          await a.page.keyboard.press("Space");
        }
        await a.page.evaluate((n) => (window as unknown as { __batSkip: (n: number) => void }).__batSkip(n), score);
        await a.page.waitForTimeout(3500);
        alive = (await batState(a.page)).state === "play";
      }
      expect(alive, `жив в ${name}`).toBe(true);
      await a.page.screenshot({ path: `explore/bat-${name}.png` });
    }

    await autopilot(a.page, false);
    await expect(a.page.locator(".bat-over")).toBeVisible({ timeout: 10_000 });
    await a.page.waitForTimeout(600);
    await a.page.screenshot({ path: "explore/bat-over.png" });
    // a skipped-ahead flight is far too fast to be real: the server keeps the honest best
    await a.page.waitForTimeout(1000);
    expect((await api<{ mine: { best: number } | null }>(u.token, "GET", `/text-channels/${textChannel.id}/bat`)).mine?.best).toBe(real);
    await expect(a.page.locator(".bat-over.record")).toHaveCount(0);
    expectNoCrashes(a.page);
    await closeAll(a.context);
  });
});
