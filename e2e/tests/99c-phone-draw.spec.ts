import { expect, test } from "@playwright/test";
import { api, closeAll, openAs, openServer, openTextChannel, register, serverWith } from "./helpers";
/** Paint Wars on a phone while drawing (SHOTS=1): explore/phone-draw-*.png */
test.skip(!process.env.SHOTS, "SHOTS=1");
test("Paint Wars на телефон", async ({ browser }) => {
  test.setTimeout(2 * 60_000);
  const ana = await register("ana");
  const bob = await register("bob");
  const server = await serverWith(ana, bob);
  await api(ana.token, "POST", `/servers/${server.id}/text-channels`, { name: "paint wars", type: "draw" });
  const ph = await openAs(browser, ana, { viewport: { width: 393, height: 851 }, isMobile: true, deviceScaleFactor: 2 });
  const d = await openAs(browser, bob);
  const p = ph.page;
  await p.locator(`.server-icon[title^="${server.name}"]`).tap();
  if (!(await p.locator(".channel-item", { hasText: "paint wars" }).first().isVisible().catch(() => false))) await p.locator(".games-title-text").first().tap();
  await p.locator(".channel-item", { hasText: "paint wars" }).first().tap();
  await openServer(d.page, server.name);
  await openTextChannel(d.page, "paint wars");
  await p.getByRole("button", { name: /Включи се/ }).tap();
  await d.page.getByRole("button", { name: /Включи се/ }).click();
  await d.page.getByRole("button", { name: /Започни/ }).click();
  const mine = p.locator(".draw-choices button");
  const theirs = d.page.locator(".draw-choices button");
  await expect.poll(async () => (await mine.count()) + (await theirs.count()), { timeout: 15_000 }).toBeGreaterThan(0);
  if ((await mine.count()) === 0) {
    await theirs.first().click();
    await p.waitForTimeout(1500);
    await p.screenshot({ path: "explore/phone-draw-guess.png" });
  } else {
    await p.screenshot({ path: "explore/phone-draw-choose.png" });
    await mine.first().tap();
    await p.waitForTimeout(1500);
    await p.screenshot({ path: "explore/phone-draw-drawing.png" });
  }
  await closeAll(ph.context, d.context);
});
