import { expect, test } from "@playwright/test";
import { api, closeAll, openAs, openServer, openTextChannel, register, serverWith } from "./helpers";

// 📅 weekly challenge (same game for everyone, prizes for the first three) + 💀 boss rush lists
test("weekly challenge + boss rush", async ({ browser }) => {
  test.setTimeout(120_000);
  const u = await register("weekly");
  const server = await serverWith(u);
  const { textChannel } = await api(u.token, "POST", `/servers/${server.id}/text-channels`, { name: "шмиркленд", type: "survivors" });
  const url = `/text-channels/${textChannel.id}/survivors/run`;
  const wk = Math.floor((Date.now() / 86_400_000 + 3) / 7);
  const base = { seconds: 300, kills: 900, level: 20, gold: 50, bosses: 4, coop: false, hero: "peyo", curses: [], wave: 10 };
  // last week's game, before anyone opened the list: paid out as 1st place on the first list
  const r1 = await api(u.token, "POST", url, { ...base, weekly: wk - 1 });
  expect(r1.profile.weekPrizes).toEqual([{ key: wk - 1, place: 1, gold: 3000 }]);
  // this week's + a boss rush
  const r2 = await api(u.token, "POST", url, { ...base, weekly: wk });
  expect(r2.weekly.top[0].best).toBe(300);
  expect(r2.weekly.info.key).toBe(wk);
  const r3 = await api(u.token, "POST", url, { ...base, rush: true, bosses: 7 });
  expect(r3.rush.top[0].best).toBe(7);
  expect(r3.rush.top[0].kills).toBe(300);

  // the UI: pick the weekly, the game uses the week's hero and seed
  const a = await openAs(browser, u);
  await a.page.addInitScript(() => {
    localStorage.setItem("survMusic", "0");
    localStorage.setItem("survSfx", "0");
    localStorage.setItem("survGfx2", "2d");
  });
  await a.page.setViewportSize({ width: 1400, height: 900 });
  await a.page.reload();
  await openServer(a.page, server.name);
  await openTextChannel(a.page, "шмиркленд");
  await a.page.getByRole("button", { name: /Седмично предизвикателство/ }).click();
  await expect(a.page.locator(".sv-weekly")).toBeVisible();
  await expect(a.page.locator(".sv-weekly-prize")).toContainText("3000");
  await a.page.locator(".sv-weekly").screenshot({ path: "explore/surv-weekly.png" });
  await a.page.getByRole("button", { name: /Играй сам — седмичното/ }).click();
  await expect(a.page.locator(".sv-canvas")).toBeVisible();
  await a.page.waitForTimeout(800);
  const W = <T,>(fn: string) => a.page.evaluate(`(${fn})(window.__survWorld())`) as Promise<T>;
  expect(await W<string>(`(w) => w.players[0].hero`)).toBe(r2.weekly.info.hero);
  expect(await W<boolean>(`(w) => !!w.rng`)).toBe(true);
  // Math.random is back to normal outside the world's step
  expect(await a.page.evaluate(() => Math.random.toString().includes("native"))).toBe(true);
  await closeAll(a.context);
});
