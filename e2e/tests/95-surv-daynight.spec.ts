import { expect, test } from "@playwright/test";
import { api, closeAll, expectNoCrashes, openAs, openServer, openTextChannel, register, screenshotsOnFailure, serverWith } from "./helpers";

screenshotsOnFailure();

/** 🌗 day and night: the clock in the HUD, the dark with lanterns, the rooster at dawn, night bosses by night */
test("🌗 ден и нощ: часовник, мрак, петел, нощни босове", async ({ browser }) => {
  test.setTimeout(120_000);
  const u = await register("dn");
  const server = await serverWith(u);
  await api(u.token, "POST", `/servers/${server.id}/text-channels`, { name: "шмиркленд", type: "survivors" });
  const a = await openAs(browser, u);
  await a.page.setViewportSize({ width: 1400, height: 860 });
  await a.page.addInitScript(() => {
    localStorage.setItem("survGfx2", "2d");
    localStorage.setItem("survHintSettings", "1");
    localStorage.setItem("survSeason2b", "1");
  });
  await openServer(a.page, server.name);
  await openTextChannel(a.page, "шмиркленд");
  await a.page.getByRole("button", { name: /Играй сам/ }).click();
  await expect(a.page.locator(".sv-canvas")).toBeVisible();
  const W = <T,>(fn: string) => a.page.evaluate(`(${fn})(window.__survWorld())`) as Promise<T>;
  await W(`(w) => { w.players[0].invulnT = 99999; w.breakT = 0.01; }`);
  await expect(a.page.locator(".sv-daydial")).toContainText("Ден");
  await a.page.waitForTimeout(800);
  await a.page.screenshot({ path: "explore/surv-day.png" });
  // jump to the end of wave 3: night falls
  await W(`(w) => { w.wave = 3; w.waveT = 29.5; w.breakT = 0; }`);
  await expect.poll(() => W<boolean>(`(w) => w.nightNow`), { timeout: 5000 }).toBe(true);
  await W(`(w) => { w.wave = 5; w.waveT = 12; }`);
  await expect(a.page.locator(".sv-daydial")).toContainText("Нощ");
  await a.page.waitForTimeout(800);
  await a.page.screenshot({ path: "explore/surv-night.png" });
  // a night wave's boss is a night one
  const t = await W<string>(`(w) => { w.wave = 4; return w.nextBossType(); }`);
  expect(["karak", "mora", "vampking", "ghostking", "chuma", "torbalan", "samqueen", "wolfking", "swampking", "mimic"]).toContain(t);
  const d = await W<string>(`(w) => { w.wave = 2; return w.nextBossType(); }`);
  expect(["karak", "mora", "vampking", "ghostking", "chuma", "torbalan", "samqueen", "wolfking", "swampking"]).not.toContain(d);
  // dawn: the day breaks again
  await W(`(w) => { w.wave = 6; w.waveT = 29.6; }`);
  await expect.poll(() => W<boolean>(`(w) => w.nightNow`), { timeout: 5000 }).toBe(false);
  await a.page.waitForTimeout(300);
  await a.page.screenshot({ path: "explore/surv-dawn.png" });
  expectNoCrashes(a.page);
  await closeAll(a.context);
});

/** ☀️🌳🌑🐕 pictures of the four new bosses (2D). SURV_DN=1 npm test -- tests/95 -g снимки */
test("снимки на новите босове", async ({ browser }) => {
  test.skip(!process.env.SURV_DN, "pictures only");
  test.setTimeout(120_000);
  const u = await register("dnb");
  const server = await serverWith(u);
  await api(u.token, "POST", `/servers/${server.id}/text-channels`, { name: "шмиркленд", type: "survivors" });
  const a = await openAs(browser, u);
  await a.page.setViewportSize({ width: 1400, height: 860 });
  await a.page.addInitScript(() => {
    localStorage.setItem("survGfx2", "2d");
    localStorage.setItem("survHintSettings", "1");
    localStorage.setItem("survSeason2b", "1");
  });
  await openServer(a.page, server.name);
  await openTextChannel(a.page, "шмиркленд");
  await a.page.getByRole("button", { name: /Играй сам/ }).click();
  await expect(a.page.locator(".sv-canvas")).toBeVisible();
  const W = <T,>(fn: string) => a.page.evaluate(`(${fn})(window.__survWorld())`) as Promise<T>;
  await W(`(w) => { w.players[0].invulnT = 99999; w.breakT = 999; }`);
  const ids = ["poludnitsa", "goryanin", "noshtnitsa", "pesoglavets"];
  await W(`(w) => { const p = w.players[0]; ${JSON.stringify(ids)}.forEach((id, i) => { const e = w.spawn(id, p.x - 330 + i * 220, p.y - 60, { boss: true, hp: 1e7 }); e.speed = 0; }); }`);
  await a.page.waitForTimeout(1200);
  await a.page.locator(".sv-canvas").screenshot({ path: "explore/surv-newbosses.png" });
  await W(`(w) => { for (const e of w.enemies) if (e.boss) e.speed = 60; w.breakT = 0; w.waveT = 0; }`);
  await a.page.waitForTimeout(4000);
  await a.page.locator(".sv-canvas").screenshot({ path: "explore/surv-newbosses-fight.png" });
  expectNoCrashes(a.page);
  await closeAll(a.context);
});
