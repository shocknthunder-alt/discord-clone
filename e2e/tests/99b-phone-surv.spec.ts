import { test } from "@playwright/test";
import { api, closeAll, openAs, register, serverWith } from "./helpers";
/** Шмиркленд on a phone (SHOTS=1): explore/phone-surv-*.png */
test.skip(!process.env.SHOTS, "SHOTS=1");
test("Шмиркленд на телефон", async ({ browser }) => {
  test.setTimeout(3 * 60_000);
  const ana = await register("ana");
  const server = await serverWith(ana);
  await api(ana.token, "POST", `/servers/${server.id}/text-channels`, { name: "шмиркленд", type: "survivors" });
  const a = await openAs(browser, ana, { viewport: { width: 393, height: 851 }, isMobile: true, deviceScaleFactor: 2 });
  const p = a.page;
  await p.addInitScript(() => {
    localStorage.setItem("survMusic", "0");
    localStorage.setItem("survSfx", "0");
    localStorage.setItem("survSeason4", "1");
  });
  await p.reload();
  await p.locator(`.server-icon[title^="${server.name}"]`).tap();
  if (!(await p.locator(".channel-item", { hasText: "шмиркленд" }).first().isVisible().catch(() => false))) await p.locator(".games-title-text").first().tap();
  await p.locator(".channel-item", { hasText: "шмиркленд" }).first().tap();
  await p.waitForTimeout(2000);
  await p.screenshot({ path: "explore/phone-surv-menu.png", fullPage: false });
  await p.locator(".sv-menu").evaluate((e) => e.scrollBy(0, 700)).catch(() => {});
  await p.waitForTimeout(300);
  await p.screenshot({ path: "explore/phone-surv-menu2.png" });
  await p.getByRole("button", { name: /Играй сам/ }).first().tap();
  await p.waitForTimeout(3000);
  const cdp = await a.context.newCDPSession(p);
  const pt = (x: number, y: number) => [{ x, y, id: 1, radiusX: 4, radiusY: 4, force: 1 }];
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: pt(120, 600) });
  for (let i = 1; i <= 6; i++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: pt(120 + i * 8, 600 - i * 6) });
  await p.waitForTimeout(800);
  await p.screenshot({ path: "explore/phone-surv-joy.png" });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await p.evaluate(() => (window as unknown as { __survXp: (n: number) => void }).__survXp(400));
  await p.waitForTimeout(1200);
  await p.screenshot({ path: "explore/phone-surv-cards.png" });
  await closeAll(a.context);
});
