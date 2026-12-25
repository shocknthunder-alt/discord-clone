import { expect, test, type Page } from "@playwright/test";
import { closeAll, expectNoCrashes, openAs, openServer, register, screenshotsOnFailure, serverWith } from "./helpers";

screenshotsOnFailure();

/**
 * (2026-12-25) Friends watched 2–3 streams at once and the second one stuttered (server logs: the viewer asked for a
 * keyframe every second). Now only ONE watched stream keeps a ✂️ clip buffer (a second GPU encode per stream), and a
 * decoder that keeps asking for keyframes gets a fresh consumer. Here: a viewer watches two streams — both play,
 * only one clip worker runs, the other takes over when the first is closed, and the watchdog never fires on a
 * healthy stream.
 */

const TRACK = () => {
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

/** frames decoded per watched screen video over `ms` (one number per inbound video) */
async function framesPerStream(page: Page, ms = 3000) {
  const read = () =>
    page.evaluate(async () => {
      const out: Record<string, number> = {};
      for (const pc of (window as unknown as { __pcs: RTCPeerConnection[] }).__pcs ?? []) {
        if (pc.connectionState === "closed") continue;
        (await pc.getStats()).forEach((s: RTCStats & { kind?: string; framesDecoded?: number; trackIdentifier?: string }) => {
          if (s.type === "inbound-rtp" && s.kind === "video") out[s.id] = s.framesDecoded ?? 0;
        });
      }
      return out;
    });
  const a = await read();
  await page.waitForTimeout(ms);
  const b = await read();
  return Object.keys(b)
    .map((k) => b[k] - (a[k] ?? 0))
    .filter((n) => n > 0);
}

const clipWorkers = (page: Page) => page.workers().filter((w) => w.url().includes("clipWorker")).length;

async function joinVoice(page: Page) {
  await page.locator(".channel-item", { has: page.locator(".channel-item-name", { hasText: /(^|\s)General$/ }) }).click();
  await expect(page.getByTitle("Излез от канала")).toBeVisible({ timeout: 20_000 });
}

test("👀 гледаш двама стриймъри наведнъж: и двата вървят, клип буферът е само на единия, пазачът не пипа здрав стрийм", async ({ browser }) => {
  test.setTimeout(180_000);
  const ana = await register("ana");
  const ivo = await register("ivo");
  const bob = await register("bob");
  const server = await serverWith(ana, ivo, bob);
  const pages = [];
  for (const acc of [ana, ivo, bob]) {
    const s = await openAs(browser, acc);
    await s.page.addInitScript(TRACK);
    await s.page.reload();
    await openServer(s.page, server.name);
    await joinVoice(s.page);
    pages.push(s);
  }
  const [a, i, b] = pages;
  const warns: string[] = [];
  b.page.on("console", (m) => {
    if (m.text().includes("fresh decoder")) warns.push(m.text());
  });
  for (const p of [a.page, i.page]) {
    await p.getByTitle("Започни стрийм (Go Live)").click();
    await expect(p.getByTitle("Спри стрийма")).toBeVisible({ timeout: 15_000 });
  }
  const watch = b.page.locator(".participant-watch");
  await expect(watch).toHaveCount(2, { timeout: 15_000 });
  await watch.first().click();
  await expect.poll(async () => (await framesPerStream(b.page)).length, { timeout: 25_000 }).toBe(1);
  await expect.poll(() => clipWorkers(b.page), { timeout: 10_000 }).toBe(1);
  // the second one ("Гледай" of the other streamer)
  await b.page.locator(".participant-watch", { hasText: "Гледай" }).first().click();
  await expect.poll(async () => (await framesPerStream(b.page)).length, { timeout: 25_000 }).toBe(2);
  await expect(b.page.locator("video.screen-share-video")).toHaveCount(2, { timeout: 10_000 });
  await expect.poll(() => clipWorkers(b.page), { timeout: 10_000 }).toBe(1);
  await b.page.screenshot({ path: "explore/watch-two.png" }).catch(() => {});

  // ~75 s of watching both (past the watchdog's first minute): no fresh decoders on healthy streams
  await b.page.waitForTimeout(75_000);
  const fps = await framesPerStream(b.page);
  console.log("frames in 3 s per stream:", fps, "warnings:", warns);
  expect(fps.length).toBe(2);
  for (const n of fps) expect(n).toBeGreaterThan(10);
  expect(warns, "пазачът смени декодер на здрав стрийм").toEqual([]);

  // close the stream that has the clip buffer → the other one takes it over (still exactly one)
  await b.page.getByTitle("Спри да гледаш този стрийм").or(b.page.getByTitle("Спри да гледаш")).first().click();
  await expect.poll(async () => (await framesPerStream(b.page)).length, { timeout: 15_000 }).toBe(1);
  await expect.poll(() => clipWorkers(b.page), { timeout: 10_000 }).toBe(1);

  for (const s of pages) expectNoCrashes(s.page);
  await closeAll(...pages.map((s) => s.context));
});
