import { expect, test, type Page } from "@playwright/test";
import { closeAll, expectNoCrashes, openAs, openServer, openTextChannel, register, screenshotsOnFailure, serverWith } from "./helpers";

screenshotsOnFailure();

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

async function videoIn(page: Page) {
  return page.evaluate(async () => {
    let bytes = 0;
    for (const pc of (window as unknown as { __pcs: RTCPeerConnection[] }).__pcs ?? []) {
      if (pc.connectionState === "closed") continue;
      (await pc.getStats()).forEach((s: RTCStats & { kind?: string; bytesReceived?: number }) => {
        if (s.type === "inbound-rtp" && s.kind === "video") bytes += s.bytesReceived ?? 0;
      });
    }
    return bytes;
  });
}

/** Bytes of video that arrive during `ms`. */
async function videoRate(page: Page, ms = 2500) {
  const a = await videoIn(page);
  await page.waitForTimeout(ms);
  return (await videoIn(page)) - a;
}

async function joinVoice(page: Page) {
  await page.locator(".channel-item", { has: page.locator(".channel-item-name", { hasText: /(^|\s)General$/ }) }).click();
  await expect(page.getByTitle("Излез от канала")).toBeVisible({ timeout: 20_000 });
}

async function live(browser: import("@playwright/test").Browser, streamerPrefix = "ana") {
  const ana = await register(streamerPrefix);
  const bob = await register("bob");
  const server = await serverWith(ana, bob);
  const a = await openAs(browser, ana);
  const b = await openAs(browser, bob);
  for (const p of [a.page, b.page]) {
    await p.addInitScript(TRACK_PCS);
    await p.reload();
    await openServer(p, server.name);
    await joinVoice(p);
  }
  return { ana, bob, a, b };
}

/** In voice the user bar is replaced — settings open from the ⚙️ in the voice buttons. */
async function openSettings(page: Page) {
  await page.locator("[title='Настройки']").last().click();
  await expect(page.locator(".set-nav")).toBeVisible();
}

async function goLive(page: Page) {
  await page.getByTitle("Започни стрийм (Go Live)").click();
  await expect(page.getByTitle("Спри стрийма")).toBeVisible({ timeout: 15_000 });
}

test.describe("📺 Стрийм на екрана", () => {
  test.setTimeout(120_000);

  test("звук при пуснат стрийм; спрял и пуснат пак, докато зрителят е в текстов канал → в средата пак има „Гледай стрийма“; звук при излизане", async ({ browser }) => {
    const { a, b } = await live(browser);
    // Every sound the page plays (new Audio(url).play()).
    await b.page.evaluate(() => {
      const played: string[] = [];
      (window as unknown as { __played: string[] }).__played = played;
      const orig = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) {
        if (this.src) played.push(this.src);
        return orig.call(this);
      };
    });
    const played = () => b.page.evaluate(() => (window as unknown as { __played: string[] }).__played.join(" "));
    const count = async (name: string) => (await played()).split(name).length - 1;

    await goLive(a.page);
    await expect.poll(() => count("stream-start.mp3"), { message: "звук за пуснат стрийм" }).toBe(1);

    // Bob watches, then goes to a text channel; Ana stops and starts again meanwhile.
    await b.page.locator(".participant-watch").click();
    await expect(b.page.locator("video.screen-share-video")).toBeVisible({ timeout: 20_000 });
    await openTextChannel(b.page, "general");
    await a.page.getByTitle("Спри стрийма").click();
    await expect(b.page.locator(".participant-watch")).toHaveCount(0, { timeout: 15_000 });
    await b.page.waitForTimeout(5000); // longer than the media manager's 4 s "still watching" grace
    await goLive(a.page);
    await expect(b.page.locator(".participant-watch")).toHaveText(/Гледай/, { timeout: 15_000 });
    await expect.poll(() => count("stream-start.mp3"), { message: "звук и за втория стрийм" }).toBe(2);

    // Back to the voice channel: the big Watch button is there and works.
    await b.page.locator(".channel-item", { has: b.page.locator(".channel-item-name", { hasText: /(^|\s)General$/ }) }).click();
    const big = b.page.locator(".screen-share-badge");
    await expect(big).toBeVisible({ timeout: 10_000 });
    await big.click();
    await expect.poll(() => videoRate(b.page), { timeout: 25_000 }).toBeGreaterThan(20_000);

    // Ana leaves the channel → Bob hears the leave sound.
    await a.page.getByTitle("Излез от канала").click();
    await expect.poll(() => count("voice-leave.mp3"), { timeout: 10_000, message: "звук при излизане" }).toBe(1);
    expectNoCrashes(a.page);
    expectNoCrashes(b.page);
    await closeAll(a.context, b.context);
  });

  test("не се тегли, докато не цъкнеш „Гледай“; гледане; спри да гледаш; стриймърът спира", async ({ browser }) => {
    const { a, b } = await live(browser, "anastasiaLong"); // дълго име — не бива да избута LIVE извън списъка
    await goLive(a.page);
    // Стриймърът вижда, че е на живо.
    await expect(a.page.locator(".live-banner, .live-edge").first()).toBeVisible();

    const watch = b.page.locator(".participant-watch");
    await expect(watch).toBeVisible({ timeout: 15_000 });
    // Бутонът е изцяло вътре в изрязващия контейнер (списъкът с канали), не отрязан от десния край.
    const clip = await watch.evaluate((el) => {
      const r = el.getBoundingClientRect();
      let p = el.parentElement;
      while (p && getComputedStyle(p).overflowX === "visible") p = p.parentElement;
      return { right: r.right, edge: p ? p.getBoundingClientRect().right : innerWidth };
    });
    expect(clip.right, "LIVE/Гледай е отрязан").toBeLessThanOrEqual(clip.edge);
    await b.page.locator(".participant-row", { has: watch }).screenshot({ path: "explore/voice-row-live.png" }).catch(() => {});
    await b.page.waitForTimeout(3000);
    expect(await videoRate(b.page), "видео преди „Гледай“ (трябва да е 0 — пести трафик)").toBeLessThan(5_000);

    await watch.click();
    await expect.poll(() => videoRate(b.page), { timeout: 25_000 }).toBeGreaterThan(20_000);
    await expect(b.page.locator("video.screen-share-video")).toBeVisible();

    // Спри да гледаш → видеото спира да идва.
    await b.page.getByTitle("Спри да гледаш този стрийм").or(b.page.getByTitle("Спри да гледаш")).first().click();
    await expect.poll(() => videoRate(b.page), { timeout: 15_000 }).toBeLessThan(5_000);

    // Пак гледа, после Ана спира стрийма → бутонът „Гледай“ изчезва.
    await b.page.locator(".participant-watch").click();
    await expect.poll(() => videoRate(b.page), { timeout: 25_000 }).toBeGreaterThan(20_000);
    await a.page.getByTitle("Спри стрийма").click();
    await expect(a.page.getByTitle("Започни стрийм (Go Live)")).toBeVisible();
    await expect(b.page.locator(".participant-watch")).toHaveCount(0, { timeout: 15_000 });
    expectNoCrashes(a.page);
    expectNoCrashes(b.page);
    await closeAll(a.context, b.context);
  });

  test("нов консуматор (поправка на черен екран) → картината остава на място и на цял екран, кадрите продължават", async ({ browser }) => {
    const { ana, a, b } = await live(browser);
    await goLive(a.page);
    await b.page.locator(".participant-watch").click();
    await expect.poll(() => videoRate(b.page), { timeout: 25_000 }).toBeGreaterThan(20_000);
    const video = b.page.locator("video.screen-share-video");
    await expect(video).toBeVisible();
    await video.evaluate((el) => ((el as HTMLElement).dataset.mark = "same"));
    await b.page.locator(".screen-share-wrap").evaluate((el) => el.requestFullscreen());
    await expect.poll(() => b.page.evaluate(() => !!document.fullscreenElement)).toBe(true);
    const frames = () => video.evaluate((el) => (el as HTMLVideoElement).getVideoPlaybackQuality().totalVideoFrames);
    type W = { __healScreen: (u: string, black: boolean) => Promise<string>; __reconsumeScreen: (u: string) => Promise<void> };
    for (const step of ["heal", "reconsume", "reconsume"]) {
      await b.page.evaluate(
        ([id, how]) => (how === "heal" ? (window as unknown as W).__healScreen(id, true) : (window as unknown as W).__reconsumeScreen(id)),
        [ana.id, step] as const,
      );
      await b.page.waitForTimeout(3500); // the swapped-in stream starts its own frame count
      const f0 = await frames();
      await b.page.waitForTimeout(2500);
      expect(await frames(), `кадрите спряха след ${step}`).toBeGreaterThan(f0 + 10);
      expect(await video.evaluate((el) => (el as HTMLElement).dataset.mark), "плейърът беше махнат и сложен наново").toBe("same");
      expect(await b.page.evaluate(() => !!document.fullscreenElement), "излезе от цял екран").toBe(true);
    }
    expectNoCrashes(b.page);
    await closeAll(a.context, b.context);
  });

  test("стриймът умира сам (без „спри“) → след ~10 с приложението го спира и LIVE изчезва при зрителя", async ({ browser }) => {
    const { a, b } = await live(browser);
    // keep the captured stream so the test can kill its track without the "ended" event (= a silent death)
    await a.page.evaluate(() => {
      const md = navigator.mediaDevices;
      const orig = md.getDisplayMedia.bind(md);
      md.getDisplayMedia = async (o?: DisplayMediaStreamOptions) => {
        const st = await orig(o);
        (window as unknown as { __display: MediaStream }).__display = st;
        return st;
      };
    });
    await goLive(a.page);
    await expect(b.page.locator(".participant-watch")).toBeVisible({ timeout: 15_000 });
    await a.page.evaluate(() => (window as unknown as { __display: MediaStream }).__display.getVideoTracks().forEach((t) => t.stop()));
    await expect(a.page.getByTitle("Започни стрийм (Go Live)")).toBeVisible({ timeout: 20_000 });
    await expect(a.page.locator(".screen-share-notice")).toContainText("прекъсна");
    await expect(b.page.locator(".participant-watch")).toHaveCount(0, { timeout: 10_000 });
    expectNoCrashes(a.page);
    expectNoCrashes(b.page);
    await closeAll(a.context, b.context);
  });

  test("✂️ клипът носи и гласовете от разговора (стриймът е без звук — чува се микрофонът на ana)", async ({ browser }) => {
    const { a, b } = await live(browser);
    await goLive(a.page);
    await b.page.locator(".participant-watch").click();
    await expect.poll(() => videoRate(b.page), { timeout: 25_000 }).toBeGreaterThan(20_000);
    const supported = await b.page.evaluate(() => "MediaStreamTrackProcessor" in window && "VideoEncoder" in window);
    test.skip(!supported, "няма WebCodecs в този браузър");
    await b.page.waitForTimeout(8000); // буферът се пълни
    await b.page.locator(".stream-clip-btn").click({ force: true });
    const preview = b.page.locator("video.clip-preview");
    await expect(preview).toBeVisible({ timeout: 15_000 });
    const info = await preview.evaluate(async (el) => {
      const buf = await (await fetch((el as HTMLVideoElement).src)).arrayBuffer();
      const text = new TextDecoder("latin1").decode(new Uint8Array(buf));
      let rms = 0;
      try {
        const ctx = new OfflineAudioContext(1, 48000, 48000);
        const audio = await ctx.decodeAudioData(buf.slice(0));
        const ch = audio.getChannelData(0);
        let sum = 0;
        for (let i = 0; i < ch.length; i++) sum += ch[i] * ch[i];
        rms = Math.sqrt(sum / Math.max(1, ch.length));
      } catch {
        rms = -1;
      }
      return { bytes: buf.byteLength, opus: text.includes("A_OPUS"), rms };
    });
    console.log("  клип:", info);
    expect(info.opus, "клипът няма аудио писта").toBe(true);
    if (info.rms !== -1) expect(info.rms, "аудиото в клипа е тишина").toBeGreaterThan(0.001);
    expectNoCrashes(a.page);
    expectNoCrashes(b.page);
    await closeAll(a.context, b.context);
  });

  test("📊 диагностика при стриймъра и 🔄 нов енкодер — зрителят продължава да гледа", async ({ browser }) => {
    const { a, b } = await live(browser);
    await goLive(a.page);
    await b.page.locator(".participant-watch").click();
    await expect.poll(() => videoRate(b.page), { timeout: 25_000 }).toBeGreaterThan(20_000);

    const show = a.page.getByTitle("Диагностика на стрийма — покажи");
    if (await show.isVisible().catch(() => false)) await show.click();
    const stats = a.page.locator(".stream-stats");
    await expect(stats).toBeVisible();
    await expect(stats).toContainText(/fps|kbps|Mbps|кадъра/i, { timeout: 15_000 });

    const refresh = a.page.locator(".stream-stats-refresh");
    if (!(await refresh.isVisible().catch(() => false))) await a.page.locator(".stream-stats-pill").click();
    await refresh.click();
    // След смяната на енкодера: картината пак идва (до 4 s „гратисен“ период, после нов producer).
    await a.page.waitForTimeout(5000);
    await expect.poll(() => videoRate(b.page), { timeout: 20_000 }).toBeGreaterThan(20_000);
    // Байтовете идват — но <video> трябва и да ПОКАЗВА кадрите (2026-12-08: след смяната картината оставаше черна).
    const shown = () =>
      b.page.evaluate(() =>
        Math.max(0, ...[...document.querySelectorAll("video")].map((v) => (v.srcObject ? v.getVideoPlaybackQuality().totalVideoFrames : 0))),
      );
    const before = await shown();
    await expect.poll(async () => (await shown()) - before, { timeout: 10_000 }).toBeGreaterThan(20);
    // Още една смяна (автоматичното опресняване идва на всеки няколко минути).
    await refresh.click();
    await a.page.waitForTimeout(5000);
    const before2 = await shown();
    await expect.poll(async () => (await shown()) - before2, { timeout: 10_000 }).toBeGreaterThan(20);
    await expect(a.page.getByTitle("Спри стрийма")).toBeVisible();
    expectNoCrashes(a.page);
    expectNoCrashes(b.page);
    await closeAll(a.context, b.context);
  });

  test("🎬 рамките на стрийма се сменят една след друга без грешки", async ({ browser }) => {
    const { a, b } = await live(browser);
    // Рамка по подразбиране е без рамка → включваме първата от настройките на зрителя.
    await openSettings(b.page);
    await b.page.locator(".set-nav-item", { hasText: "Стрийм" }).click();
    const frameChoice = b.page.locator(".set-choices", { has: b.page.getByText(/ретро|Retro|TV/i) }).locator("label, button").nth(1);
    if (await frameChoice.isVisible().catch(() => false)) await frameChoice.click();
    await b.page.keyboard.press("Escape");

    await goLive(a.page);
    await b.page.locator(".participant-watch").click();
    await expect.poll(() => videoRate(b.page), { timeout: 25_000 }).toBeGreaterThan(20_000);

    const change = b.page.getByTitle("Смени рамката");
    if (!(await change.isVisible().catch(() => false))) test.skip(true, "няма рамка за зрителя по подразбиране");
    const seen = new Set<string>();
    for (let i = 0; i < 14; i++) {
      seen.add((await change.innerText()).trim());
      await change.click();
    }
    console.log(`  рамки: ${[...seen].join(" · ")}`);
    expect(seen.size).toBeGreaterThan(5);
    await expect(b.page.locator("video.screen-share-video")).toBeVisible();
    expectNoCrashes(b.page);
    await closeAll(a.context, b.context);
  });

  test("качество от настройките (Леко 720p / Остро) — стриймът тръгва и в двата режима", async ({ browser }) => {
    const { a, b } = await live(browser);
    for (const mode of ["Леко · 720p", "Остро · 60 fps"]) {
      await openSettings(a.page);
      await a.page.locator(".set-nav-item", { hasText: "Стрийм" }).click();
      await a.page.getByText(mode, { exact: true }).first().click();
      const save = a.page.getByRole("button", { name: "Запази промените" });
      if (await save.isEnabled()) await save.click();
      await expect(save).toBeDisabled();
      await a.page.keyboard.press("Escape");
      await expect(a.page.locator(".set-nav")).toHaveCount(0);
      await goLive(a.page);
      await b.page.locator(".participant-watch").click();
      await expect.poll(() => videoRate(b.page), { timeout: 25_000, message: mode }).toBeGreaterThan(10_000);
      await a.page.getByTitle("Спри стрийма").click();
      await expect(b.page.locator(".participant-watch")).toHaveCount(0, { timeout: 15_000 });
    }
    await closeAll(a.context, b.context);
  });
});
