import { expect, test } from "@playwright/test";
import { api, closeAll, openAs, openServer, openTextChannel, register, serverWith } from "./helpers";

// ⌨️ Space (dash) and Q (skill) keep working in a game that was kept while you were in another channel
test("dash + skill after leaving the channel and coming back", async ({ browser }) => {
  test.setTimeout(120_000);
  const u = await register("keys");
  const server = await serverWith(u);
  await api(u.token, "POST", `/servers/${server.id}/text-channels`, { name: "шмиркленд", type: "survivors" });
  const a = await openAs(browser, u);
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
  // a few presses (cooldowns cleared each time)
  for (let i = 0; i < 4; i++) {
    await W(`(w) => { const p = w.players[0]; p.dashCd = 0; p.skillCd = 0; p.invulnT = 999; }`);
    await a.page.keyboard.press("Space");
    await a.page.keyboard.press("KeyQ");
    await a.page.waitForTimeout(150);
  }
  // away and back: the game is kept (paused)
  await openTextChannel(a.page, "general");
  await openTextChannel(a.page, "шмиркленд");
  await expect(a.page.locator(".sv-canvas")).toBeVisible();
  await a.page.keyboard.press("KeyP");
  await a.page.waitForTimeout(400);
  await W(`(w) => { const p = w.players[0]; p.dashCd = 0; p.skillCd = 0; }`);
  await a.page.keyboard.press("Space");
  await a.page.waitForTimeout(150);
  expect(await W<number>(`(w) => w.players[0].dashCd`)).toBeGreaterThan(0);
  await a.page.keyboard.press("KeyQ");
  await a.page.waitForTimeout(150);
  expect(await W<number>(`(w) => w.players[0].skillCd`)).toBeGreaterThan(0);
  await closeAll(a.context);
});
