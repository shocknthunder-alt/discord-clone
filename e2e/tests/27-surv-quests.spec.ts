import { expect, test } from "@playwright/test";
import { api, closeAll, openAs, openServer, openTextChannel, register, serverWith } from "./helpers";

// 🎯 (2026-12-04) the goals panel on the side: wave task + event + mission cards with a compass, arrows to the
// targets (the runaway chest could not be found). Pictures: explore/surv-quests*.png
test("goals panel: runaway chest task + shrine event, compass and arrows; mission card", async ({ browser }) => {
  test.setTimeout(120_000);
  const u = await register("quests");
  const server = await serverWith(u);
  await api(u.token, "POST", `/servers/${server.id}/text-channels`, { name: "шмиркленд", type: "survivors" });
  const a = await openAs(browser, u);
  await a.page.setViewportSize({ width: 1500, height: 900 });
  await a.page.addInitScript(() => {
    localStorage.setItem("survMusic", "0");
    localStorage.setItem("survSfx", "0");
    localStorage.setItem("survMission", "false");
    localStorage.setItem("survGfx2", "2d");
  });
  await a.page.reload();
  await openServer(a.page, server.name);
  await openTextChannel(a.page, "шмиркленд");
  await a.page.getByRole("button", { name: /Играй сам/ }).click();
  await expect(a.page.locator(".sv-canvas")).toBeVisible();
  await a.page.waitForTimeout(1200);
  const W = <T,>(fn: string) => a.page.evaluate(`(${fn})(window.__survWorld())`) as Promise<T>;
  await expect.poll(() => W<boolean>(`(w) => w.wave >= 1 && w.breakT <= 0`), { timeout: 15_000 }).toBe(true);
  await W(`(w) => {
    const p = w.players[0]; p.invulnT = 9999; p.hp = p.maxHp = 99999;
    if (!w.waveMix.length) w.waveMix = ["rat"];
    for (let i = 0; i < 60 && (!w.task || w.task.kind !== "runner"); i++) w.newTask(3);
    w.startEvent("shrine");
  }`);
  await expect(a.page.locator(".sv-q.card-task")).toContainText("бягащия сандък");
  await expect(a.page.locator(".sv-q.card-event")).toContainText("Оброк");
  await expect(a.page.locator(".sv-q.card-task .sv-q-compass")).toBeVisible();
  await expect(a.page.locator(".sv-q.card-event .sv-q-compass")).toBeVisible();
  await a.page.waitForTimeout(600);
  await a.page.screenshot({ path: "explore/surv-quests.png" });
  // the chest right next to the hero: the on-screen pointer + "тук!"
  await W(`(w) => { const p = w.players[0]; const e = w.enemies.find((q) => q.type === "runchest"); e.x = p.x + 120; e.y = p.y; e.speed = 0; }`);
  await expect(a.page.locator(".sv-q.card-task .sv-q-compass")).toContainText("тук!");
  await a.page.screenshot({ path: "explore/surv-quests-near.png" });
  // fold / unfold
  await a.page.locator(".sv-q-head").click();
  await expect(a.page.locator(".sv-q")).toHaveCount(0);
  await a.page.locator(".sv-q-head").click();
  await expect(a.page.locator(".sv-q")).toHaveCount(2);
  await closeAll(a.context);
});
