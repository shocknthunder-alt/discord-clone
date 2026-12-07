import { expect, test } from "@playwright/test";
import { closeAll, collectErrors, expectNoCrashes, openAs, register, screenshotsOnFailure, serverWith, WEB } from "./helpers";

screenshotsOnFailure();

/** The Android app (Capacitor) = the live site + `window.Capacitor`. A stand-in for the shell's plugins. */
async function fakeCapacitor(context: import("@playwright/test").BrowserContext) {
  await context.addInitScript(() => {
    // Android WebView: no Notification API, no Web Push.
    delete (window as any).Notification;
    delete (window as any).PushManager;
    // like the real Android shell: the handle itself, not a Promise
    const listener = () => ({ remove: () => Promise.resolve() });
    (window as any).Capacitor = {
      isNativePlatform: () => true,
      getPlatform: () => "android",
      Plugins: {
        ShmirkaNative: {
          info: () => Promise.resolve({ version: "1.0", versionCode: 1, firebase: false }),
          startCall: () => Promise.resolve(),
          stopCall: () => Promise.resolve(),
          openExternal: () => Promise.resolve(),
        },
        PushNotifications: {
          checkPermissions: () => Promise.resolve({ receive: "prompt" }),
          requestPermissions: () => Promise.resolve({ receive: "denied" }),
          register: () => Promise.resolve(),
          addListener: listener,
        },
        App: { addListener: listener, exitApp: () => Promise.resolve(), minimizeApp: () => Promise.resolve() },
      },
    };
  });
}

test.describe("📱 Android приложение", () => {
  test("след вход се вижда списъкът (не черен екран)", async ({ browser }) => {
    const ana = await register("ana");
    const bob = await register("bob");
    const server = await serverWith(ana, bob);
    const phone = await openAs(browser, ana, { viewport: { width: 393, height: 851 }, isMobile: true, deviceScaleFactor: 2.75, setup: fakeCapacitor });
    const p = phone.page;
    await expect(p.locator(".app-shell.mobile")).toBeVisible({ timeout: 20_000 });
    await p.waitForTimeout(4000);
    await p.screenshot({ path: "explore/android-shell.png" });
    await p.locator(`.server-icon[title^="${server.name}"]`).tap();
    await p.waitForTimeout(2000);
    await p.screenshot({ path: "explore/android-server.png" });
    // reopen the app (logged in, last server remembered)
    await p.reload();
    await expect(p.locator(".app-shell.mobile")).toBeVisible({ timeout: 20_000 });
    await p.waitForTimeout(3000);
    await p.screenshot({ path: "explore/android-reopen.png" });
    expectNoCrashes(p);
    await closeAll(phone.context);
  });

  test("вход през формата в приложението", async ({ browser }) => {
    const ana = await register("ana");
    const bob = await register("bob");
    await serverWith(ana, bob);
    const context = await browser.newContext({ viewport: { width: 393, height: 851 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2.75, locale: "bg-BG", baseURL: WEB });
    await fakeCapacitor(context);
    const p = await context.newPage();
    collectErrors(p);
    await p.goto("/login");
    await p.locator("#email").fill(ana.email);
    await p.locator("#password").fill(ana.password);
    await p.locator("form.auth-card button[type=submit]").click();
    await expect(p.locator(".app-shell.mobile")).toBeVisible({ timeout: 20_000 });
    await p.waitForTimeout(4000);
    await p.screenshot({ path: "explore/android-login.png" });
    expectNoCrashes(p);
    await closeAll(context);
  });
});
