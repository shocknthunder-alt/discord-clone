import { expect, test } from "@playwright/test";
import { api, closeAll, dbQuery, openAs, openServer, openTextChannel, register, serverWith } from "./helpers";

// 🌳 hero talents from hero XP, 📜 bestiary bonuses from kills by kind
test("talents + bestiary", async ({ browser }) => {
  test.setTimeout(120_000);
  const u = await register("talents");
  const server = await serverWith(u);
  const { textChannel } = await api(u.token, "POST", `/servers/${server.id}/text-channels`, { name: "шмиркленд", type: "survivors" });
  const base = `/text-channels/${textChannel.id}/survivors`;
  // 600 s + 3000 kills + 4 bosses = 100 + 75 + 80 = 255 XP → level 1 (150), not 2 (450)
  const r = await api(u.token, "POST", `${base}/run`, { seconds: 600, kills: 3000, level: 25, gold: 100, bosses: 4, coop: false, hero: "peyo", curses: [], wave: 15, kt: { zombie: 1500, rat: 900, bogus: 5000 } });
  expect(r.profile.heroXp.peyo).toBe(255);
  expect(r.profile.kt.zombie).toBe(1500);
  // the kinds can't add up to more than the kills
  expect((r.profile.kt.zombie ?? 0) + (r.profile.kt.rat ?? 0) + (r.profile.kt.bogus ?? 0)).toBeLessThanOrEqual(3000);
  // a deeper node needs the one before it full; one point only
  await expect(api(u.token, "POST", `${base}/talent`, { hero: "peyo", id: "W2" })).rejects.toThrow();
  const t1 = await api(u.token, "POST", `${base}/talent`, { hero: "peyo", id: "W1" });
  expect(t1.profile.talents.peyo).toEqual({ W1: 1 });
  await expect(api(u.token, "POST", `${base}/talent`, { hero: "peyo", id: "W1" })).rejects.toThrow();
  const back = await api(u.token, "POST", `${base}/talent-reset`, { hero: "peyo" });
  expect(back.profile.talents.peyo).toBeUndefined();
  expect(back.profile.gold).toBe(t1.profile.gold - 300);
  await api(u.token, "POST", `${base}/talent`, { hero: "peyo", id: "D1" });
  // 🌳 v2 tree: a full node opens the next ones, a bridge opens the neighbouring branch's deep node (2 points a rank)
  await dbQuery(`UPDATE "SurvivorProfile" SET extra = jsonb_set(extra::jsonb, '{heroXp,peyo}', '20000')::json WHERE "userId" = $1`, [u.id]).catch(() =>
    dbQuery(`UPDATE "SurvivorProfile" SET extra = jsonb_set(extra, '{heroXp,peyo}', '20000') WHERE "userId" = $1`, [u.id]),
  );
  await expect(api(u.token, "POST", `${base}/talent`, { hero: "peyo", id: "S4" })).rejects.toThrow();
  for (const id of ["W1", "W1", "W1", "W3", "W3", "W3", "X1", "X1"]) await api(u.token, "POST", `${base}/talent`, { hero: "peyo", id });
  const cross = await api(u.token, "POST", `${base}/talent`, { hero: "peyo", id: "S4" });
  expect(cross.profile.talents.peyo).toEqual({ D1: 1, W1: 3, W3: 3, X1: 2, S4: 1 });

  const a = await openAs(browser, u);
  await a.page.addInitScript(() => {
    localStorage.setItem("survMusic", "0");
    localStorage.setItem("survSfx", "0");
    localStorage.setItem("survPlayKind", JSON.stringify("normal"));
    localStorage.setItem("survGfx2", "2d");
  });
  await a.page.setViewportSize({ width: 1500, height: 1000 });
  await a.page.reload();
  await openServer(a.page, server.name);
  await openTextChannel(a.page, "шмиркленд");
  await expect(a.page.locator(".sv-talents")).toBeVisible();
  await a.page.locator(".sv-talents").screenshot({ path: "explore/surv-talents.png" });
  await a.page.locator(".sv-tn.key").nth(1).hover();
  await a.page.locator(".sv-talents").screenshot({ path: "explore/surv-talents-tip.png" });
  // the leftmost node's box stays on the screen (it used to be cut off by the menu's scroll box)
  for (const w of [1500, 900]) {
    await a.page.setViewportSize({ width: w, height: 1000 });
    await a.page.locator(".sv-tn").nth(1).hover();
    const TIP = a.page.locator(".sv-float-tip.sv-tn-tip");
    await expect(TIP).toBeVisible();
    const vp = a.page.viewportSize()!;
    const bb = (await TIP.boundingBox())!;
    expect(bb.x).toBeGreaterThanOrEqual(0);
    expect(bb.y).toBeGreaterThanOrEqual(0);
    expect(bb.x + bb.width).toBeLessThanOrEqual(vp.width);
    expect(bb.y + bb.height).toBeLessThanOrEqual(vp.height);
  }
  await a.page.locator(".sv-talents").screenshot({ path: "explore/surv-talents-tip-left.png" });
  await a.page.setViewportSize({ width: 1500, height: 1000 });
  await a.page.getByRole("button", { name: "🏆 Класация" }).click();
  await expect(a.page.locator(".sv-kt b", { hasText: "+6%" })).toHaveCount(1);
  // the game gets the talent (+5% hp) and the bestiary bonus
  await a.page.getByRole("button", { name: "⚔️ Игра" }).first().click();
  await a.page.getByRole("button", { name: /Играй сам/ }).click();
  await expect(a.page.locator(".sv-canvas")).toBeVisible();
  const W = <T,>(fn: string) => a.page.evaluate(`(${fn})(window.__survWorld())`) as Promise<T>;
  expect(await W<number>(`(w) => w.players[0].slay.zombie`)).toBe(0.06);
  expect(await W<number>(`(w) => w.players[0].gear.maxHp`)).toBe(5);
  expect(await W<number>(`(w) => w.players[0].gear.luck`)).toBe(10);
  await closeAll(a.context);
});
