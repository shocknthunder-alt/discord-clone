import { expect, test } from "@playwright/test";
import { api, closeAll, openAs, openServer, openTextChannel, register, serverWith } from "./helpers";

// 💀 boss fights v2: every third-phase move, totems, interrupting (on demand: SURV_BOSSES=1 npm test -- tests/93)
test.skip(!process.env.SURV_BOSSES, "pictures only on demand");

test("boss phases, ultimates, totems, interrupts", async ({ browser }) => {
  test.setTimeout(240_000);
  const u = await register("bosses");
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
  await a.page.waitForTimeout(1500);
  const W = <T,>(fn: string) => a.page.evaluate(`(${fn})(window.__survWorld())`) as Promise<T>;

  const spawn = (type: string) =>
    W(`(w) => {
      const p = w.players[0];
      p.invulnT = 9999;
      for (const e of w.enemies) e.dead = true;
      w.projs.length = 0;
      w.marks.length = 0;
      const b = w.spawn("${type}", p.x + 260, p.y, { boss: true, hp: 1e9 });
      w.boss = b;
      w.arena = { x: p.x, y: p.y, r: 760 };
      window.__b = b;
    }`);

  // every kind of third-phase move
  for (const [type, kind] of [
    ["kralimarko", "sweep"],
    ["zmey", "sweep"],
    ["mora", "dark"],
    ["chuma", "safe"],
    ["mimic", "decoy"],
    ["ispolin", "rockfall"],
    ["vampking", "bullethell"],
    ["karak", "stampede"],
  ]) {
    await spawn(type!);
    await W(`(w) => { const b = window.__b; b.phase = 3; b.ultT = 0; b.invT = 0; b.exT = 99; }`);
    await expect.poll(() => W<string | null>(`(w) => window.__b.ult && window.__b.ult.k`), { timeout: 5000 }).toBe(kind);
    // the cast bar
    await a.page.waitForTimeout(700);
    await a.page.locator(".sv-canvas").screenshot({ path: `explore/surv-ult-${type}-cast.png` });
    await expect.poll(() => W<number>(`(w) => window.__b.ult ? window.__b.ult.cast : -1`), { timeout: 5000 }).toBeLessThanOrEqual(0);
    await a.page.waitForTimeout(kind === "safe" ? 1200 : 1500);
    await a.page.locator(".sv-canvas").screenshot({ path: `explore/surv-ult-${type}.png` });
    if (kind === "decoy") expect(await W<number>(`(w) => w.enemies.filter((e) => e.decoyOf >= 0 && !e.dead).length`)).toBe(2);
    if (kind === "sweep") expect(await W<number>(`(w) => w.projs.filter((q) => q.follow && !q.dead).length`)).toBeGreaterThan(5);
  }

  // phase 2: the totems come, the boss is shielded while they stand
  await spawn("kukerchief");
  await W(`(w) => { const b = window.__b; b.hp = b.maxHp * 0.6; }`);
  await expect.poll(() => W<number>(`(w) => w.enemies.filter((e) => e.type === "totem" && !e.dead).length`), { timeout: 5000 }).toBe(3);
  expect(await W<number>(`(w) => window.__b.phase`)).toBe(2);
  await a.page.waitForTimeout(2500);
  expect(await W<boolean>(`(w) => window.__b.shieldT > 0`)).toBe(true);
  await a.page.locator(".sv-canvas").screenshot({ path: "explore/surv-totems.png" });

  // interrupting: enough damage during the cast → stunned, no move
  await spawn("hala");
  await W(`(w) => { const b = window.__b; b.phase = 3; b.ultT = 0; b.invT = 0; b.exT = 99; }`);
  await expect.poll(() => W<number>(`(w) => window.__b.ult ? window.__b.ult.cast : -1`), { timeout: 5000 }).toBeGreaterThan(0);
  await W(`(w) => w.hurt(window.__b, window.__b.maxHp * 0.07, w.players[0])`);
  expect(await W<boolean>(`(w) => window.__b.ult === null && window.__b.stunT > 0`)).toBe(true);

  // a charge that misses: dizzy
  await spawn("bearking");
  await W(`(w) => { const b = window.__b; b.chargeT0 = w.t; b.hitT = -99; w.dizzy(b, 1.5); }`);
  expect(await W<number>(`(w) => window.__b.dizzyT`)).toBeGreaterThan(0);

  expect(errors).toEqual([]);
  await closeAll(a.context);
});
