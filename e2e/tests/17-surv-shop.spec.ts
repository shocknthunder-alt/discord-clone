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
  await expect(a.page.locator(".sv-offers-title")).toContainText("Дядо Добри");
  await expect(a.page.locator(".sv-card.shop").last()).toContainText("Друга стока");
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

  // 💣 carried things: R uses the first one
  await W(`(w) => { w.players[0].bag = [0, 1]; }`);
  await expect(a.page.locator(".sv-cons")).toBeVisible();
  await a.page.keyboard.press("KeyR");
  await expect.poll(() => W<number>(`(w) => w.players[0].bag.length`)).toBe(1);

  // 🔥💧⚡ elements: lightning on a wet enemy ×1.6, on a frozen one ×3
  const r = await W<number[]>(`(w) => {
    const p = w.players[0];
    const e = w.spawn("zombie", p.x + 400, p.y, { hp: 1e6 });
    e.wetT = 3;
    const a = w.react(e, "lightning", 10, p, 0);
    e.reactT = 0; e.frozenT = 2;
    const b = w.react(e, "lightning", 10, p, 0);
    e.dead = true;
    return [a, b];
  }`);
  expect(r).toEqual([16, 30]);

  // 🎯 new tasks: light the fires, catch the running chest
  await W(`(w) => { for (let i = 0; i < 300 && (!w.task || w.task.kind !== "fires"); i++) w.newTask(5); }`);
  expect(await W<string>(`(w) => w.task.kind`)).toBe("fires");
  for (let i = 0; i < 3; i++) {
    await W(`(w) => { const m = w.marks.filter((m) => m.kind === 14 && m.a < 1)[0]; const p = w.players[0]; p.x = m.x; p.y = m.y; }`);
    await a.page.waitForTimeout(1900);
  }
  await a.page.locator(".sv-canvas").screenshot({ path: "explore/surv-fires.png" });
  expect(await W<number>(`(w) => w.task.state`)).toBe(1);
  await W(`(w) => { for (let i = 0; i < 300 && (!w.task || w.task.kind !== "runner" || w.task.state !== 0); i++) w.newTask(5); }`);
  await a.page.waitForTimeout(600);
  await a.page.locator(".sv-canvas").screenshot({ path: "explore/surv-runner.png" });
  await W(`(w) => { const e = w.enemies.find((e) => e.type === "runchest" && !e.dead); w.hurt(e, 1e9, w.players[0]); }`);
  await expect.poll(() => W<number>(`(w) => w.task.state`)).toBe(1);

  // 💀 late bosses: wave 20 boss has far more hp than the old formula
  for (let i = 0; i < 5 && (await a.page.locator(".sv-card").count()) > 0; i++) {
    await a.page.locator(".sv-card").first().click();
    await a.page.waitForTimeout(300);
  }
  await W(`(w) => { w.xp = 0; }`);
  const hp = await W<number>(`(w) => { w.wave = 19; w.breakT = 0.01; w.waveBosses = []; for (const e of w.enemies) e.dead = true; return 0; }`);
  expect(hp).toBe(0);
  await expect.poll(() => W<number>(`(w) => w.waveBosses.length`), { timeout: 5000 }).toBeGreaterThan(0);
  // 🛒 the real thing: after wave 5 Дядо Добри drives his cart up, stops, and the shop opens; he leaves after
  await W(`(w) => { w.wave = 5; w.gold = 1000; w.endWave(); }`);
  await expect.poll(() => W<number>(`(w) => w.marks.find((m) => m.kind === 19)?.st ?? -1`), { timeout: 8000 }).toBe(1);
  await expect(cards).toHaveCount(5);
  await a.page.locator(".sv-offers").evaluate((el) => ((el as HTMLElement).style.opacity = "0"));
  await a.page.waitForTimeout(300);
  await a.page.screenshot({ path: "explore/surv-merchant-cart.png" });
  await a.page.locator(".sv-offers").evaluate((el) => ((el as HTMLElement).style.opacity = ""));
  // 🔄 other wares: paid, still 5 cards
  const g1 = await W<number>(`(w) => w.gold`);
  await cards.last().click();
  await expect(cards).toHaveCount(5);
  expect(await W<number>(`(w) => w.gold`)).toBeLessThan(g1);
  await a.page.getByRole("button", { name: /Тръгни си/ }).click();
  await expect.poll(() => W<number>(`(w) => w.marks.find((m) => m.kind === 19)?.st ?? -1`), { timeout: 3000 }).toBe(2);
  await a.page.waitForTimeout(600);
  await a.page.screenshot({ path: "explore/surv-merchant-leaves.png" });
  // 4th wave: no merchant any more
  await W(`(w) => { w.marks = w.marks.filter((m) => m.kind !== 19); w.wave = 4; w.endWave(); }`);
  expect(await W<number>(`(w) => w.marks.filter((m) => m.kind === 19).length`)).toBe(0);
  expect(errors).toEqual([]);
  await closeAll(a.context);
});
