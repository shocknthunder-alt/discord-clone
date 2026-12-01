import { expect, test } from "@playwright/test";
import { api, closeAll, openAs, openServer, openTextChannel, register, serverWith } from "./helpers";
// 🌀 pictures of the orbiting weapons + a level-up card with damage (on demand: SURV_ORBIT=1 npm test -- tests/95)
test.skip(!process.env.SURV_ORBIT, "pictures only on demand");
test("orbiting weapons", async ({ browser }) => {
  test.setTimeout(90_000);
  const u = await register("orbit");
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
  await a.page.waitForTimeout(1000);
  const W = <T,>(fn: string) => a.page.evaluate(`(${fn})(window.__survWorld())`) as Promise<T>;
  await W(`(w) => {
    const p = w.players[0];
    p.invulnT = 9999;
    p.weapons = ["kobilitsa", "kosher", "kaval", "chesan"].map((id) => ({ id, lvl: 6, evo: false, t: 0.1, t2: 0, on: false }));
    w.refreshStats(p);
  }`);
  await a.page.waitForTimeout(2500);
  await a.page.locator(".sv-canvas").screenshot({ path: "explore/surv-orbit.png" });
  await a.page.evaluate("window.__survXp(5000)");
  await expect(a.page.locator(".sv-card").first()).toBeVisible();
  await a.page.locator(".sv-offers").screenshot({ path: "explore/surv-cards-dmg.png" });
  expect(errors).toEqual([]);
  await closeAll(a.context);
});
