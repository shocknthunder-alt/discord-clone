import { expect, test } from "@playwright/test";
import { api, closeAll, openAs, openServer, openTextChannel, register, serverWith } from "./helpers";

// 🥨 pictures of Крали Марко and his mustache spin (only on demand: SURV_MARKO=1 npm test -- tests/92)
test.skip(!process.env.SURV_MARKO, "pictures only on demand");

test("Крали Марко spins his mustache", async ({ browser }) => {
  test.setTimeout(120_000);
  const u = await register("marko");
  const server = await serverWith(u);
  await api(u.token, "POST", `/servers/${server.id}/text-channels`, { name: "шмиркленд", type: "survivors" });
  const a = await openAs(browser, u);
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
  const W = (fn: string) => a.page.evaluate(`(${fn})(window.__survWorld())`);
  await W(`(w) => {
    const p = w.players[0];
    p.invulnT = 9999;
    for (const e of w.enemies) e.dead = true;
    const b = w.spawn("kralimarko", p.x + 260, p.y, { boss: true, hp: 1e9 });
    b.moves = ["mustache"];
    b.exT = 99;
    window.__marko = b;
  }`);
  await a.page.waitForTimeout(800);
  await a.page.locator(".sv-canvas").screenshot({ path: "explore/surv-marko.png" });
  await W(`(w) => { window.__marko.exT = 0; }`);
  await a.page.waitForTimeout(1300);
  await a.page.locator(".sv-canvas").screenshot({ path: "explore/surv-marko-spin.png" });
  expect(await W(`(w) => w.projs.filter((q) => q.kind === 35 && !q.dead).length`)).toBe(2);
  // the swamp mother's poison: warns first, hurts later
  await W(`(w) => {
    window.__marko.dead = true;
    const p = w.players[0];
    w.enemyShot({ x: p.x + 80, y: p.y }, 0, 0, 0, 27, 10, 6);
  }`);
  await a.page.waitForTimeout(300);
  await a.page.locator(".sv-canvas").screenshot({ path: "explore/surv-poison-arming.png" });
  await closeAll(a.context);
});
