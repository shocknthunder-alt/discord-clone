import { test } from "@playwright/test";
import { api, closeAll, openAs, openServer, register, serverWith } from "./helpers";
/** Pictures of every game on a phone (SHOTS=1): explore/phone-*.png */
test.skip(!process.env.SHOTS, "SHOTS=1");
test("игрите на телефон", async ({ browser }) => {
  test.setTimeout(4 * 60_000);
  const ana = await register("ana");
  const server = await serverWith(ana);
  const games: [string, string][] = [
    ["шметрис", "blocks"],
    ["шмиксер", "match"],
    ["шмиркленд", "survivors"],
    ["шмирколет", "bat"],
    ["paint wars", "draw"],
  ];
  for (const [name, type] of games) await api(ana.token, "POST", `/servers/${server.id}/text-channels`, { name, type });
  const a = await openAs(browser, ana, { viewport: { width: 393, height: 851 }, isMobile: true, deviceScaleFactor: 2 });
  const p = a.page;
  await p.locator(`.server-icon[title^="${server.name}"]`).tap();
  for (const [name] of games) {
    const games = p.locator(".games-title-text");
    if (!(await p.locator(".channel-item", { hasText: name }).first().isVisible().catch(() => false))) await games.first().tap().catch(() => {});
    await p.locator(".channel-item", { hasText: name }).first().tap();
    await p.waitForTimeout(2500);
    await p.screenshot({ path: `explore/phone-${name.replace(" ", "")}-menu.png` });
    for (const re of [/^Играй$/, /Играй сам/, /^▶/]) {
      const b = p.getByRole("button", { name: re }).first();
      if (await b.isVisible().catch(() => false)) {
        await b.tap().catch(() => {});
        break;
      }
    }
    if (name === "шмирколет") await p.touchscreen.tap(200, 400);
    await p.waitForTimeout(3000);
    await p.screenshot({ path: `explore/phone-${name.replace(" ", "")}-play.png` });
    await p.goBack();
    await p.waitForTimeout(800);
  }
  await closeAll(a.context);
});
