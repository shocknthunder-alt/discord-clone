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
    localStorage.setItem("survSeason4", "1");
  });
  await openServer(a.page, server.name);
  await openTextChannel(a.page, "шмиркленд");
  await a.page.getByRole("button", { name: /Играй сам/ }).click();
  await expect(a.page.locator(".sv-canvas")).toBeVisible();
  const W = <T,>(fn: string) => a.page.evaluate(`(${fn})(window.__survWorld())`) as Promise<T>;
  await W(`(w) => { w.players[0].invulnT = 99999; w.breakT = 0.01; }`);
  const sky = a.page.locator(".sv-sky");
  await a.page.addStyleTag({ content: ".sv-hint-bubble{display:none!important}" });
  await expect(sky).toContainText("Ден");
  await expect(sky).toContainText("залез след");
  await a.page.waitForTimeout(800);
  await a.page.screenshot({ path: "explore/surv-day.png" });
  // the clock goes by time: just before dusk (t ≈ 110 s) the sun sits low on the right
  await W(`(w) => { w.t = 50; }`);
  await a.page.waitForTimeout(400);
  await sky.screenshot({ path: "explore/surv-sky-noon.png" });
  await W(`(w) => { w.t = 104; }`);
  await a.page.waitForTimeout(500);
  await sky.screenshot({ path: "explore/surv-sky-sunset.png" });
  await expect.poll(() => W<boolean>(`(w) => w.nightNow`), { timeout: 12_000 }).toBe(true);
  await expect(sky).toContainText("Нощ");
  await expect(sky).toContainText("изгрев след");
  await W(`(w) => { w.t = 170; }`);
  await a.page.waitForTimeout(800);
  await a.page.screenshot({ path: "explore/surv-night.png" });
  await sky.screenshot({ path: "explore/surv-sky-night.png" });
  // a night boss by night, a day one by day
  const day = ["lamia", "zmey", "hala", "ispolin", "kukerchief", "bearking", "kralimarko", "babakriva", "poludnitsa", "goryanin"];
  const t = await W<string>(`(w) => w.nextBossType()`);
  expect(day).not.toContain(t);
  // 🌙 a night event: the wisps run off, touching one catches it
  // (a real night event may have started meanwhile: clear it first)
  await W(`(w) => { w.nightEvAt = []; w.marks = w.marks.filter((m) => m.kind !== 20); w.event = null; w.startEvent("wisps"); }`);
  expect(await W<number>(`(w) => w.marks.filter((m) => m.kind === 20).length`)).toBe(5);
  await a.page.waitForTimeout(400);
  await a.page.screenshot({ path: "explore/surv-wisps.png" });
  await W(`(w) => { const m = w.marks.find((m) => m.kind === 20); const p = w.players[0]; m.x = p.x; m.y = p.y; }`);
  await expect.poll(() => W<number>(`(w) => w.wispsGot`), { timeout: 3000 }).toBe(1);
  // 🩸 the blood moon reddens the sky
  await W(`(w) => { w.event = null; w.startEvent("bloodmoon"); }`);
  await expect(sky).toHaveClass(/blood/);
  await a.page.waitForTimeout(500);
  await a.page.screenshot({ path: "explore/surv-bloodmoon.png" });
  // the wolf night and the ghosts' procession spawn their packs
  const before = await W<number>(`(w) => w.enemies.length`);
  await W(`(w) => { w.event = null; w.startEvent("wolfnight"); w.event = null; w.startEvent("zadushnica"); }`);
  expect(await W<number>(`(w) => w.enemies.length`)).toBeGreaterThan(before + 20);
  // dawn (t ≈ 230 s): the day breaks again
  // (the packs above may have levelled us up: a solo game waits for the card, so take one)
  await W(`(w) => { for (const e of w.enemies) e.dead = true; w.t = 228; }`);
  await expect
    .poll(
      async () => {
        if (await a.page.locator(".sv-card").first().isVisible().catch(() => false)) await a.page.keyboard.press("1");
        return W<boolean>(`(w) => w.nightNow`);
      },
      { timeout: 10_000 },
    )
    .toBe(false);
  await a.page.waitForTimeout(300);
  await sky.screenshot({ path: "explore/surv-sky-dawn.png" });
  const d = await W<string>(`(w) => w.nextBossType()`);
  expect(["karak", "mora", "vampking", "ghostking", "chuma", "torbalan", "samqueen", "wolfking", "swampking", "noshtnitsa", "pesoglavets"]).not.toContain(d);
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
    localStorage.setItem("survSeason4", "1");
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
