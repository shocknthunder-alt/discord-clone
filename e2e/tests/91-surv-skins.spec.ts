import { expect, test } from "@playwright/test";
import { api, closeAll, openAs, openServer, openTextChannel, register, serverWith } from "./helpers";

// 🎭 a picture of every hero's costumes (only on demand: SURV_SKINS=1 npm test -- tests/91)
test.skip(!process.env.SURV_SKINS, "pictures only on demand");

test("every hero's costumes", async ({ browser }) => {
  test.setTimeout(120_000);
  const u = await register("skins");
  const server = await serverWith(u);
  const { textChannel } = await api(u.token, "POST", `/servers/${server.id}/text-channels`, { name: "шмиркленд", type: "survivors" });
  // unlock everybody: a long run, then buy Стана
  await api(u.token, "POST", `/text-channels/${textChannel.id}/survivors/run`, { seconds: 1000, kills: 6000, level: 40, gold: 30000, bosses: 3, coop: false, hero: "peyo", curses: [], wave: 40 });
  await api(u.token, "POST", `/text-channels/${textChannel.id}/survivors/hero`, { hero: "stana" });
  const own: Record<string, string[]> = { tseko: ["disco", "ultras"], nikola: ["madsci", "director"], gitsa: ["chef", "babasvatba"], strahil: ["wrestler", "viking"], vela: ["winter", "forest"], gosho: ["mechkar", "whitekuker"], mitko: ["mechanic", "miner"], stana: ["witch", "beekeeper"] };
  for (const [hero, list] of Object.entries(own)) for (const skin of list) await api(u.token, "POST", `/text-channels/${textChannel.id}/survivors/skin`, { hero, skin });
  // a costume of another hero can't be bought
  await expect(api(u.token, "POST", `/text-channels/${textChannel.id}/survivors/skin`, { hero: "tseko", skin: "viking" })).rejects.toThrow();
  const a = await openAs(browser, u);
  await a.page.addInitScript(() => localStorage.setItem("survMusic", "0"));
  await a.page.setViewportSize({ width: 1500, height: 1000 });
  await a.page.reload();
  await openServer(a.page, server.name);
  await openTextChannel(a.page, "шмиркленд");
  await expect(a.page.locator(".sv-hero.locked")).toHaveCount(0);
  for (let i = 0; i < 9; i++) {
    await a.page.locator(".sv-hero").nth(i).click();
    await a.page.waitForTimeout(150);
    await a.page.evaluate(() => ((document.querySelector(".sv-skins") as HTMLElement).style.zoom = "2.4"));
    await a.page.locator(".sv-skins").screenshot({ path: `explore/surv-skins-${i}.png` });
  }
  await closeAll(a.context);
});
