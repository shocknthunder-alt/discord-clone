import { expect, test, type Page } from "@playwright/test";
import { closeAll, expectNoCrashes, openAs, openServer, register, screenshotsOnFailure, serverWith } from "./helpers";

screenshotsOnFailure();

/**
 * 🔗 Discord bridge (2026-12-07). The e2e media server runs with BRIDGE_FAKE=1: instead of a real bot
 * a pretend Discord person ("Тест Иван") plays a 440 Hz tone, and what would go to Discord is only
 * counted (GET /__bridge). Checks: owner-only tab, it starts only with people here, the Discord person
 * is a tile whose sound really arrives, our mic reaches the Discord mix, it stops when we leave.
 */
const MEDIA = "http://localhost:4710";

const TRACK_PCS = () => {
  const Orig = window.RTCPeerConnection;
  const list: RTCPeerConnection[] = [];
  (window as unknown as { __pcs: RTCPeerConnection[] }).__pcs = list;
  window.RTCPeerConnection = class extends Orig {
    constructor(...args: ConstructorParameters<typeof RTCPeerConnection>) {
      super(...args);
      list.push(this);
    }
  } as typeof RTCPeerConnection;
};
async function audioIn(page: Page) {
  return page.evaluate(async () => {
    let bytes = 0;
    for (const pc of (window as unknown as { __pcs: RTCPeerConnection[] }).__pcs ?? []) {
      if (pc.connectionState === "closed") continue;
      (await pc.getStats()).forEach((s: RTCStats & { kind?: string; bytesReceived?: number }) => {
        if (s.type === "inbound-rtp" && s.kind === "audio") bytes += s.bytesReceived ?? 0;
      });
    }
    return bytes;
  });
}
const fake = async () => (await (await fetch(`${MEDIA}/__bridge`)).json()) as { frames: number; loud: number; active: boolean; mics: number };

test("мост към Discord: само собственикът, тръгва с хора тук, чуваме ги и те нас", async ({ browser }) => {
  test.setTimeout(120_000);
  const ana = await register("ana");
  const bob = await register("bob");
  const server = await serverWith(ana, bob);
  const a = await openAs(browser, ana, { setup: (ctx) => ctx.addInitScript(TRACK_PCS) });
  const b = await openAs(browser, bob);
  await openServer(a.page, server.name);
  await openServer(b.page, server.name);

  // bob (not the owner) has no Discord tab
  if (await b.page.getByTitle("Настройки на сървъра").isVisible().catch(() => false)) {
    await b.page.getByTitle("Настройки на сървъра").click();
    await expect(b.page.locator(".ss-tabs button", { hasText: "Discord" })).toHaveCount(0);
    await b.page.keyboard.press("Escape");
  }

  await a.page.getByTitle("Настройки на сървъра").click();
  await a.page.locator(".ss-tabs button", { hasText: "Discord" }).click();
  await expect(a.page.locator(".bridge-state")).not.toContainText("Питам");
  await a.page.getByPlaceholder("https://discord.com/channels/…/…").fill("https://discord.com/channels/111111111111/222222222222");
  await a.page.locator(".ss-btn.primary", { hasText: "Запази" }).click();
  await expect(a.page.locator(".ss-error")).toHaveCount(0);
  await expect.poll(async () => (await fake()).active).toBe(false); // nobody of ours in voice yet
  await a.page.keyboard.press("Escape");

  await a.page.locator(".channel-item", { has: a.page.locator(".channel-item-name", { hasText: /(^|\s)General$/ }) }).first().click();
  await expect(a.page.getByTitle("Излез от канала")).toBeVisible({ timeout: 20_000 });
  await expect.poll(async () => (await fake()).active, { timeout: 15_000 }).toBe(true);
  // the Discord person is a tile, and their sound arrives
  await expect(a.page.getByText("Тест Иван · Discord").first()).toBeVisible({ timeout: 15_000 });
  const in0 = await audioIn(a.page);
  await a.page.waitForTimeout(2000);
  expect((await audioIn(a.page)) - in0).toBeGreaterThan(4000);
  // our (fake, beeping) mic reaches the mix for Discord
  await expect.poll(async () => (await fake()).mics).toBeGreaterThan(0);
  const f0 = await fake();
  await a.page.waitForTimeout(2000);
  const f1 = await fake();
  expect(f1.frames - f0.frames).toBeGreaterThan(50);
  await a.page.screenshot({ path: "explore/discord-bridge.png" });

  // everyone of ours leaves → the bridge stops (after its grace) and the tile is gone for a rejoiner
  await a.page.getByTitle("Излез от канала").click();
  await expect.poll(async () => (await fake()).active, { timeout: 25_000 }).toBe(false);
  expectNoCrashes(a.page);
  await closeAll(a.context, b.context);
});

test("мост към Discord: няколко двойки — ботът следва човека в другия Discord канал", async ({ browser }) => {
  test.setTimeout(120_000);
  const ana = await register("ana");
  const server = await serverWith(ana);
  const a = await openAs(browser, ana);
  await openServer(a.page, server.name);
  await fetch(`${MEDIA}/__bridge/move`); // the pretend person starts in the first pair's channel

  await a.page.getByTitle("Настройки на сървъра").click();
  await a.page.locator(".ss-tabs button", { hasText: "Discord" }).click();
  await expect(a.page.locator(".bridge-state")).not.toContainText("Питам");
  const links = a.page.getByPlaceholder("https://discord.com/channels/…/…");
  await links.first().fill("https://discord.com/channels/111111111111/222222222222");
  await a.page.locator(".bridge-add").click();
  await expect(links).toHaveCount(2);
  // another Discord server in the list = refused
  await links.nth(1).fill("https://discord.com/channels/999999999999/333333333333");
  await a.page.locator(".ss-btn.primary", { hasText: "Запази" }).click();
  await expect(a.page.locator(".ss-error")).toContainText("един и същ Discord сървър");
  await links.nth(1).fill("https://discord.com/channels/111111111111/333333333333");
  await a.page.locator(".ss-btn.primary", { hasText: "Запази" }).click();
  await expect(a.page.locator(".ss-error")).toHaveCount(0);
  await a.page.keyboard.press("Escape");

  await a.page.locator(".channel-item", { has: a.page.locator(".channel-item-name", { hasText: /(^|\s)General$/ }) }).first().click();
  await expect(a.page.getByTitle("Излез от канала")).toBeVisible({ timeout: 20_000 });
  const pairOf = async () => ((await (await fetch(`${MEDIA}/__bridge`)).json()) as { pair: { discordChannelId: string } | null }).pair?.discordChannelId ?? null;
  await expect.poll(pairOf, { timeout: 15_000 }).toBe("222222222222");
  await expect(a.page.getByText("Тест Иван · Discord").first()).toBeVisible({ timeout: 15_000 });

  // the Discord person moves to the other listed channel → the bot follows (≈ 3 s), the tile comes back
  await fetch(`${MEDIA}/__bridge/move?to=333333333333`);
  await expect.poll(pairOf, { timeout: 20_000 }).toBe("333333333333");
  await expect(a.page.getByText("Тест Иван · Discord").first()).toBeVisible({ timeout: 15_000 });

  // the settings page lists both pairs, the running one green
  await a.page.getByTitle("Настройки на сървъра").click();
  await a.page.locator(".ss-tabs button", { hasText: "Discord" }).click();
  await expect(a.page.locator(".bridge-people").filter({ hasText: "🟢" })).toHaveCount(1, { timeout: 10_000 });
  await expect(a.page.locator(".bridge-people")).toHaveCount(2);
  await a.page.screenshot({ path: "explore/discord-bridge-pairs.png" });
  await a.page.keyboard.press("Escape");

  await a.page.getByTitle("Излез от канала").click();
  await expect.poll(async () => (await fake()).active, { timeout: 25_000 }).toBe(false);
  await fetch(`${MEDIA}/__bridge/move`);
  expectNoCrashes(a.page);
  await closeAll(a.context);
});
