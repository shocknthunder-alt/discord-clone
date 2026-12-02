import { test } from "@playwright/test";
import { api, closeAll, openAs, openServer, register, serverWith } from "./helpers";
test.skip(!process.env.ICONS, "pictures only on demand");
test("game icons", async ({ browser }) => {
  const u = await register("icons");
  const server = await serverWith(u);
  for (const [name, type] of [["шмиркленд", "survivors"], ["шметрис", "blocks"], ["шмиксер", "match"], ["paint wars", "draw"]]) await api(u.token, "POST", `/servers/${server.id}/text-channels`, { name, type });
  const a = await openAs(browser, u);
  await openServer(a.page, server.name);
  await a.page.evaluate(() => ((document.body.style as unknown as { zoom: string }).zoom = "2.5"));
  await a.page.waitForTimeout(500);
  await a.page.locator(".games-section").screenshot({ path: "explore/games-icons.png" });
  await closeAll(a.context);
});
