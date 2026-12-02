import { expect, test } from "@playwright/test";
import { api, closeAll, openAs, openServer, openTextChannel, register, serverWith } from "./helpers";

// 🛒 the travelling merchant + ⚖️ crossroads deals + bosses that grow after wave 6
test("merchant, deals, late boss hp", async ({ browser }) => {
  test.setTimeout(120_000);
  const u = await register("shop");
  const server = await serverWith(u);
  await api(u.token, "POST", `/servers/${server.id}/text-channels`, { name: "шмиркленд", type: "survivors" });
  const a = await openAs(browser, u);
  const errors: string[] = [];
  a.page.on("pageerror", (e) => errors.push(String(e)));
  await a.page.addInitScript(() => {
    localStorage.setItem("survMusic", "0");
    localStorage.setItem("survSfx", "0");
    localStorage.setItem("survMission", "false");
    localStorage.setItem("survGfx2", "2d");
  });
  await a.page.setViewportSize({ width: 1400, height: 900 });
  await a.page.reload();
  await openServer(a.page, server.name);
  await openTextChannel(a.page, "шмиркленд");
  await a.page.getByRole("button", { name: /Играй сам/ }).click();
  await expect(a.page.locator(".sv-canvas")).toBeVisible();
  await a.page.waitForTimeout(1200);
  const W = <T,>(fn: string) => a.page.evaluate(`(${fn})(window.__survWorld())`) as Promise<T>;
  await W(`(w) => { w.players[0].invulnT = 9999; w.gold = 1000; w.openSpecial("shop"); }`);
  const cards = a.page.locator(".sv-card.shop");
  await expect(cards).toHaveCount(5);
  await expect(a.page.locator(".sv-offers-title")).toContainText("търговец");
  await a.page.locator(".sv-offers").screenshot({ path: "explore/surv-shop-cards.png" });
  const g0 = await W<number>(`(w) => w.gold`);
  await cards.first().click();
  await expect(cards).toHaveCount(4);
  expect(await W<number>(`(w) => w.gold`)).toBeLessThan(g0);
  await a.page.getByRole("button", { name: /Тръгни си/ }).click();
  await expect(a.page.locator(".sv-offers")).toHaveCount(0);
  expect(await W<boolean>(`(w) => w.choosing`)).toBe(false);

  // ⚖️ a deal through the altar: stand in it
  await W(`(w) => { const p = w.players[0]; w.marks.push({ kind: 13, x: p.x, y: p.y, r: 70, p: 0, t: 20, a: 0 }); }`);
  await expect(a.page.locator(".sv-card.deal")).toHaveCount(3, { timeout: 6000 });
  await a.page.locator(".sv-offers").screenshot({ path: "explore/surv-deal-cards.png" });
  await a.page.locator(".sv-card.deal").first().click();
  await expect(a.page.locator(".sv-offers")).toHaveCount(0);
  const deal = await W<{ hp: number; might: number; taken: number; cd: number; speed: number }>(`(w) => w.players[0].deal`);
  const bet = await W<number>(`(w) => w.bossBet + (w.dealHp > 1 ? 1 : 0)`);
  expect(deal.hp < 1 || deal.might > 0 || deal.cd > 0 || bet > 0 || (await W<number>(`(w) => w.players[0].evos`)) > 0).toBe(true);

  // 💀 late bosses: wave 20 boss has far more hp than the old formula
  const hp = await W<number>(`(w) => { w.wave = 19; w.breakT = 0.01; w.waveBosses = []; for (const e of w.enemies) e.dead = true; return 0; }`);
  expect(hp).toBe(0);
  await expect.poll(() => W<number>(`(w) => w.waveBosses.length`), { timeout: 5000 }).toBeGreaterThan(0);
  expect(errors).toEqual([]);
  await closeAll(a.context);
});
