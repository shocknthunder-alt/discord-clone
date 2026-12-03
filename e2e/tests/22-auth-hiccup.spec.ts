import { expect, test, type Route } from "@playwright/test";
import { closeAll, expectNoCrashes, openAs, openServer, openTextChannel, register, screenshotsOnFailure, serverWith, sendMessage, messageRow } from "./helpers";

screenshotsOnFailure();

/**
 * The main socket gets refused with "Invalid or expired token" although the login is fine (that is what
 * the server used to answer for a database hiccup). Before the fix the app logged you out on the spot.
 * Socket.io's long-polling is faked here: handshake → our CONNECT is answered with that error.
 */
test("отказан сокет с „Invalid or expired token“ при валиден вход → не те изхвърля, свързва се пак", async ({ browser }) => {
  test.setTimeout(90_000);
  const ana = await register("ana");
  const server = await serverWith(ana);
  let refusing = true;
  let refused = 0;
  const a = await openAs(browser, ana, {
    setup: async (ctx) => {
      await ctx.route(/:4610\/socket\.io\//, async (route: Route) => {
        const url = route.request().url();
        if (!refusing || url.includes("transport=websocket")) return route.continue();
        const method = route.request().method();
        if (!url.includes("sid=")) {
          return route.fulfill({ status: 200, contentType: "text/plain", body: '0{"sid":"fake","upgrades":[],"pingInterval":25000,"pingTimeout":20000,"maxPayload":1000000}' });
        }
        if (method === "POST") return route.fulfill({ status: 200, contentType: "text/plain", body: "ok" });
        refused++;
        return route.fulfill({ status: 200, contentType: "text/plain", body: '44{"message":"Invalid or expired token"}' });
      });
    },
  });
  await expect.poll(() => refused, { timeout: 15_000, message: "сокетът е отказан" }).toBeGreaterThan(0);
  await a.page.waitForTimeout(3000);
  await expect(a.page).not.toHaveURL(/\/login/);
  expect(await a.page.evaluate(() => localStorage.getItem("token")), "входът е запазен").toBeTruthy();

  // the server is fine again → the app connects by itself and works live
  refusing = false;
  await openServer(a.page, server.name);
  await openTextChannel(a.page, "general");
  const b = await openAs(browser, ana);
  await openServer(b.page, server.name);
  await openTextChannel(b.page, "general");
  const text = `след отказа ${Date.now()}`;
  await sendMessage(b.page, text);
  await expect(messageRow(a.page, text)).toBeVisible({ timeout: 20_000 });
  expectNoCrashes(b.page);
  await closeAll(a.context, b.context);
});
