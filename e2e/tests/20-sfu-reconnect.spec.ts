import { expect, test, type Page, type WebSocketRoute } from "@playwright/test";
import { closeAll, expectNoCrashes, openAs, openServer, register, screenshotsOnFailure, serverWith } from "./helpers";

screenshotsOnFailure();

// The media server's socket.io connection (signalling for the SFU).
const MEDIA_WS = /:4710\/socket\.io\//;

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

/** Audio bytes arriving right now (only live peer connections). */
async function received(page: Page) {
  return page.evaluate(async () => {
    let bytes = 0;
    for (const pc of (window as unknown as { __pcs: RTCPeerConnection[] }).__pcs ?? []) {
      if (pc.connectionState === "closed") continue;
      const stats = await pc.getStats();
      stats.forEach((s: RTCStats & { kind?: string; bytesReceived?: number }) => {
        if (s.type === "inbound-rtp" && s.kind === "audio") bytes += s.bytesReceived ?? 0;
      });
    }
    return bytes;
  });
}

/** Audio still flowing: bytes grow over ~2 s. */
async function flowing(page: Page) {
  const a = await received(page);
  await page.waitForTimeout(2000);
  return (await received(page)) - a;
}

async function joinVoice(page: Page) {
  await page.locator(".channel-item", { has: page.locator(".channel-item-name", { hasText: /(^|\s)General$/ }) }).first().click();
  await expect(page.getByTitle("Излез от канала")).toBeVisible({ timeout: 20_000 });
}

test.describe("Прекъсната връзка с гласовия сървър", () => {
  test.setTimeout(120_000);

  test("връзката с медия сървъра пада и се връща → звукът пак тече и в двете посоки", async ({ browser }) => {
    const ana = await register("ana");
    const bob = await register("bob");
    const server = await serverWith(ana, bob);

    const sockets: WebSocketRoute[] = [];
    const a = await openAs(browser, ana, {
      setup: (ctx) =>
        ctx.routeWebSocket(MEDIA_WS, (ws) => {
          ws.connectToServer();
          sockets.push(ws);
        }),
    });
    const b = await openAs(browser, bob);
    for (const p of [a.page, b.page]) await p.addInitScript(TRACK_PCS);
    for (const p of [a.page, b.page]) await p.reload();
    for (const p of [a.page, b.page]) await openServer(p, server.name);

    await joinVoice(a.page);
    await joinVoice(b.page);
    await expect.poll(() => flowing(a.page), { timeout: 20_000, message: "Ана чува Боб" }).toBeGreaterThan(500);
    await expect.poll(() => flowing(b.page), { timeout: 20_000, message: "Боб чува Ана" }).toBeGreaterThan(500);
    await expect.poll(() => sockets.length).toBeGreaterThan(0);

    // Ana's link to the media server drops (Wi-Fi blip): the media server forgets her at once.
    for (const ws of sockets.splice(0)) await ws.close({ code: 4000, reason: "test: network drop" }).catch(() => {});
    await expect.poll(() => sockets.length, { timeout: 20_000, message: "клиентът се свързва отново" }).toBeGreaterThan(0);

    // Before the fix nothing re-joined: both sides stayed silent until a manual leave + join.
    await expect.poll(() => flowing(a.page), { timeout: 30_000, message: "Ана пак чува Боб" }).toBeGreaterThan(500);
    await expect.poll(() => flowing(b.page), { timeout: 30_000, message: "Боб пак чува Ана" }).toBeGreaterThan(500);
    await expect(a.page.locator(".voice-participant-list")).toContainText(bob.username);
    await expect(b.page.locator(".voice-participant-list")).toContainText(ana.username);

    expectNoCrashes(a.page);
    expectNoCrashes(b.page);
    await closeAll(a.context, b.context);
  });
});
