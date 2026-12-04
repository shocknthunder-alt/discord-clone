import { expect, test } from "@playwright/test";
import { api, closeAll, dbQuery, openAs, openServer, openTextChannel, register, screenshotsOnFailure, serverWith } from "./helpers";

screenshotsOnFailure();

/**
 * 🎨 (2026-12-03) Шмирколет skins: fireflies from a saved flight go to a wallet; the shop sells colourings and
 * creatures, refuses what you can't pay for, and the bought look is worn in the game. Pictures: explore/bat-shop.png,
 * explore/bat-skin-*.png.
 */
test("светулки → портфейл → купуваш скин → носиш го", async ({ browser }) => {
  test.setTimeout(120_000);
  const u = await register("batskin");
  const server = await serverWith(u);
  const { textChannel } = await api<{ textChannel: { id: string } }>(u.token, "POST", `/servers/${server.id}/text-channels`, { name: "шмирколет", type: "bat" });
  const base = `/text-channels/${textChannel.id}/bat`;

  // a saved flight fills the wallet
  const saved = await api<{ wallet: { fireflies: number; total: number } }>(u.token, "POST", `${base}/score`, { score: 20, fireflies: 40, durationMs: 60_000 });
  expect(saved.wallet.fireflies).toBe(40);
  // 2026-12-04: the goofy rooster is the default, the bat a free skin
  expect((saved.wallet as unknown as { skin: string }).skin).toBe("rooster");
  // too poor for the squirrel
  const poor = await fetch(`${process.env.E2E_API ?? "http://localhost:4610"}/api${base}/skin`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${u.token}` },
    body: JSON.stringify({ skin: "squirrel" }),
  });
  expect(poor.status).toBe(400);
  // the coal bat for 60 after one more flight
  await api(u.token, "POST", `${base}/score`, { score: 10, fireflies: 30, durationMs: 40_000 });
  const coal = await api<{ wallet: { fireflies: number; owned: string[]; skin: string } }>(u.token, "POST", `${base}/skin`, { skin: "coal" });
  expect(coal.wallet.fireflies).toBe(10);
  expect(coal.wallet.owned).toContain("coal");
  expect(coal.wallet.skin).toBe("coal");

  // rich enough for everything, for the pictures
  await dbQuery(`UPDATE "AppConfig" SET value = jsonb_set(value::jsonb, '{ff}', '5000')::text WHERE key = $1`, [`bat:${u.id}`]);
  const a = await openAs(browser, u);
  await a.page.setViewportSize({ width: 1500, height: 900 });
  await openServer(a.page, server.name);
  await openTextChannel(a.page, "шмирколет");
  await expect(a.page.locator(".bat-wallet-ff").first()).toContainText("5000");
  await a.page.locator(".bat-shop-btn").click();
  await expect(a.page.locator(".bat-skin")).toHaveCount(8);
  await expect(a.page.locator(".bat-menu")).toBeVisible(); // opening the shop did not start a flight
  await a.page.waitForTimeout(600);
  await a.page.screenshot({ path: "explore/bat-shop.png" });

  for (const id of ["squirrel", "dragon", "rooster", "aurora"]) {
    await a.page.locator(".bat-skin", { hasText: id === "squirrel" ? "ЧипИдеО" : id === "dragon" ? "Спаска" : id === "rooster" ? "Петльо" : "TOoShiny" }).click();
    await expect(a.page.locator(".bat-skin.worn")).toHaveCount(1);
    await a.page.locator(".bat-shop-x").click();
    await a.page.locator(".bat-stage").click({ position: { x: 300, y: 300 } });
    await a.page.waitForTimeout(350);
    await a.page.locator(".bat-stage").click({ position: { x: 300, y: 300 } });
    await a.page.waitForTimeout(250);
    await a.page.screenshot({ path: `explore/bat-skin-${id}.png`, clip: { x: 360, y: 60, width: 600, height: 700 } });
    await expect(a.page.locator(".bat-over")).toBeVisible({ timeout: 15_000 });
    await a.page.waitForTimeout(500);
    await a.page.locator(".bat-shop-btn").click();
  }
  const w = await api<{ wallet: { skin: string; owned: string[] } }>(u.token, "GET", base);
  expect(w.wallet.skin).toBe("aurora");
  expect(w.wallet.owned).toEqual(expect.arrayContaining(["rooster", "bat", "coal", "squirrel", "dragon", "aurora"]));
  await closeAll(a.context);
});
