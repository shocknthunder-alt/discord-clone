import { expect, test } from "@playwright/test";
import { API, api, closeAll, openAs, openServer, openTextChannel, register, screenshotsOnFailure, serverWith } from "./helpers";

screenshotsOnFailure();

/** 🗺️ season 2: pictures of the three new maps (2D) with their giants. SURV_MAPS=1 npm test -- tests/94 */
test("🗺️ новите карти: Странджа, Родопите, Черноморието + великаните", async ({ browser }) => {
  test.skip(!process.env.SURV_MAPS, "pictures only");
  test.setTimeout(180_000);
  const u = await register("maps");
  const server = await serverWith(u);
  const { textChannel } = await api<{ textChannel: { id: string } }>(u.token, "POST", `/servers/${server.id}/text-channels`, { name: "шмиркленд", type: "survivors" });
  // win the missions one after another so every map is open
  for (const map of ["polyana", "strandzha", "gora", "rodopi", "blato", "more"]) {
    const r = await fetch(`${API}/api/text-channels/${textChannel.id}/survivors/run`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${u.token}` },
      body: JSON.stringify({ seconds: 300, kills: 300, level: 12, gold: 10, bosses: 1, coop: false, hero: "peyo", curses: [], wave: 10, map, mission: true, won: true }),
    });
    expect(r.ok).toBe(true);
  }
  const a = await openAs(browser, u);
  await a.page.setViewportSize({ width: 1500, height: 900 });
  await a.page.addInitScript(() => {
    localStorage.setItem("survGfx2", "2d");
    localStorage.setItem("survHintSettings", "1");
  });
  await openServer(a.page, server.name);
  await openTextChannel(a.page, "шмиркленд");
  await expect(a.page.locator(".sv-season")).toBeVisible();
  await a.page.locator(".sv-menu").screenshot({ path: "explore/surv-season2.png" });
  for (const [name, map, giant] of [
    ["Странджа", "strandzha", "ognenzmey"],
    ["Родопските", "rodopi", "peshtenkral"],
    ["Черноморието", "more", "morskicar"],
  ] as const) {
    await a.page.locator(".sv-map", { hasText: name }).click();
    await a.page.getByRole("button", { name: /Играй сам/ }).click();
    await expect(a.page.locator(".sv-canvas")).toBeVisible();
    await a.page.waitForTimeout(1200);
    expect(await a.page.evaluate(() => (window as unknown as { __survWorld: () => { map: string } }).__survWorld().map)).toBe(map);
    await a.page.screenshot({ path: `explore/surv-map-${map}.png` });
    // the same map at night
    await a.page.evaluate(() => {
      const w = (window as unknown as { __survWorld: () => any }).__survWorld();
      w.players[0].invulnT = 9999;
      w.wave = 5;
      w.waveT = 12;
      w.breakT = 0;
    });
    await a.page.waitForTimeout(1500);
    await a.page.screenshot({ path: `explore/surv-map-${map}-night.png` });
    await a.page.evaluate((g) => {
      const w = (window as unknown as { __survWorld: () => any }).__survWorld();
      const p = w.players[0];
      p.invulnT = 9999;
      w.spawn(g, p.x + 240, p.y - 30, { boss: true, hp: 1e6 });
    }, giant);
    await a.page.waitForTimeout(2500);
    await a.page.screenshot({ path: `explore/surv-giant-${giant}.png` });
    await a.page.keyboard.press("Escape");
    await a.page.getByRole("button", { name: /Край на играта/ }).click();
    await a.page.getByRole("button", { name: "Към менюто" }).click();
  }
  await closeAll(a.context);
});
