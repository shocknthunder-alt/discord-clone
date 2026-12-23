import { expect, test, type Page } from "@playwright/test";
import { api, closeAll, expectNoCrashes, openAs, openServer, register, screenshotsOnFailure, serverWith } from "./helpers";

screenshotsOnFailure();

// Keeps every RTCPeerConnection the page makes, so the test can read real WebRTC stats
// (bytes actually arriving through the SFU), not just what the UI shows.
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

async function received(page: Page, kind: "audio" | "video") {
  return page.evaluate(async (k) => {
    let bytes = 0;
    for (const pc of (window as unknown as { __pcs: RTCPeerConnection[] }).__pcs ?? []) {
      if (pc.connectionState === "closed") continue;
      const stats = await pc.getStats();
      stats.forEach((s: RTCStats & { kind?: string; bytesReceived?: number }) => {
        if (s.type === "inbound-rtp" && s.kind === k) bytes += s.bytesReceived ?? 0;
      });
    }
    return bytes;
  }, kind);
}

async function joinVoice(page: Page, channel: string) {
  await page.locator(".channel-item", { has: page.locator(".channel-item-name", { hasText: new RegExp(`(^|\\s)${channel}$`) }) }).first().click();
  await expect(page.getByTitle("Излез от канала")).toBeVisible({ timeout: 20_000 });
}

async function voiceTrio(browser: import("@playwright/test").Browser) {
  const ana = await register("ana");
  const bob = await register("bob");
  const cleo = await register("cleo");
  const server = await serverWith(ana, bob, cleo);
  await api(ana.token, "POST", `/servers/${server.id}/voice-channels`, { name: "Втора стая" });
  const a = await openAs(browser, ana);
  const b = await openAs(browser, bob);
  const c = await openAs(browser, cleo);
  for (const p of [a.page, b.page]) await p.addInitScript(TRACK_PCS);
  // addInitScript applies to the next navigation.
  for (const p of [a.page, b.page]) await p.reload();
  for (const p of [a.page, b.page, c.page]) await openServer(p, server.name);
  return { ana, bob, cleo, server, a, b, c };
}

test.describe("Глас (SFU, фалшив микрофон и камера)", () => {
  test.setTimeout(120_000);

  test("двама в канала: виждат се, звукът реално тече в двете посоки, третият вижда брояч 2", async ({ browser }) => {
    const { ana, bob, a, b, c } = await voiceTrio(browser);
    await joinVoice(a.page, "General");
    await joinVoice(b.page, "General");

    await expect(a.page.locator(".voice-participant-list")).toContainText(bob.username);
    await expect(b.page.locator(".voice-participant-list")).toContainText(ana.username);
    const general = c.page.locator(".channel-item", { has: c.page.locator(".channel-item-name", { hasText: /(^|\s)General$/ }) });
    await expect(general.locator(".voice-count")).toHaveText("2");

    await expect.poll(() => received(a.page, "audio"), { timeout: 20_000, message: "Ана получава звук от Боб" }).toBeGreaterThan(2000);
    await expect.poll(() => received(b.page, "audio"), { timeout: 20_000, message: "Боб получава звук от Ана" }).toBeGreaterThan(2000);

    // Боб излиза → изчезва от списъка при Ана, броячът при Клео пада на 1.
    await b.page.getByTitle("Излез от канала").click();
    await expect(a.page.locator(".voice-participant-list")).not.toContainText(bob.username);
    await expect(general.locator(".voice-count")).toHaveText("1");
    expectNoCrashes(a.page);
    expectNoCrashes(b.page);
    await closeAll(a.context, b.context, c.context);
  });

  test("🩺 отчет за гласа: показва как идва гласът на другия, връзката и извод", async ({ browser }) => {
    const { ana, a, b, c } = await voiceTrio(browser);
    await joinVoice(a.page, "General");
    await joinVoice(b.page, "General");
    await expect.poll(() => received(b.page, "audio"), { timeout: 20_000 }).toBeGreaterThan(5000);
    await b.page.waitForTimeout(9000); // a few 2.5 s samples
    await b.page.locator(".voice-report-button").click();
    const text = b.page.locator(".voice-report-text");
    await expect(text).toContainText("Отчет за гласа");
    await expect(text).toContainText(ana.username);
    await expect(text).toContainText(/Връзка: (UDP|TCP)/);
    await expect(text).toContainText("Извод:");
    console.log(await text.innerText());
    await b.page.getByRole("button", { name: "Затвори" }).click();
    await expect(text).toHaveCount(0);
    expectNoCrashes(b.page);
    await closeAll(a.context, b.context, c.context);
  });

  test("push-to-talk: без клавиша Ана не чува Боб, с клавиша чува (и микрофонната обработка не спира между натисканията)", async ({ browser }) => {
    const { server, a, b, c } = await voiceTrio(browser);
    await b.page.evaluate(() => {
      localStorage.setItem("micMode", "push-to-talk");
      localStorage.setItem("pushToTalkKey", "F8");
    });
    await b.page.reload();
    await openServer(b.page, server.name);
    await joinVoice(a.page, "General");
    await joinVoice(b.page, "General");
    const rate = async () => {
      const x = await received(a.page, "audio");
      await a.page.waitForTimeout(3000);
      return ((await received(a.page, "audio")) - x) / 3;
    };
    await a.page.waitForTimeout(4000);
    const silent = await rate();
    await b.page.keyboard.down("F8");
    await a.page.waitForTimeout(1500);
    const talking = await rate();
    await b.page.keyboard.up("F8");
    await a.page.waitForTimeout(1500);
    const after = await rate();
    console.log(`PTT bytes/s: released ${Math.round(silent)}, held ${Math.round(talking)}, released again ${Math.round(after)}`);
    expect(talking).toBeGreaterThan(silent * 3 + 1000);
    expect(after).toBeLessThan(talking / 3);
    expectNoCrashes(b.page);
    await closeAll(a.context, b.context, c.context);
  });

  test("камера: Боб вижда видеото на Ана (байтове видео идват)", async ({ browser }) => {
    const { a, b, c } = await voiceTrio(browser);
    await joinVoice(a.page, "General");
    await joinVoice(b.page, "General");
    await a.page.getByTitle("Включи камерата").click();
    await expect(a.page.getByTitle("Изключи камерата")).toBeVisible();
    await expect.poll(() => received(b.page, "video"), { timeout: 25_000 }).toBeGreaterThan(20_000);
    await a.page.getByTitle("Изключи камерата").click();
    await closeAll(a.context, b.context, c.context);
  });

  test("заглушаване на микрофона спира звука към другия", async ({ browser }) => {
    const { a, b, c } = await voiceTrio(browser);
    await joinVoice(a.page, "General");
    await joinVoice(b.page, "General");
    await expect.poll(() => received(b.page, "audio"), { timeout: 20_000 }).toBeGreaterThan(2000);
    await a.page.getByTitle("Заглуши микрофона").click();
    await expect(a.page.getByTitle("Включи микрофона")).toBeVisible();
    await b.page.waitForTimeout(1500);
    const before = await received(b.page, "audio");
    await b.page.waitForTimeout(3000);
    const after = await received(b.page, "audio");
    // Заглушен = (почти) нищо ново. Opus/RTCP може да пусне по някой байт.
    expect(after - before, "байтове звук за 3 s след заглушаване").toBeLessThan(3000);
    await closeAll(a.context, b.context, c.context);
  });

  test("звук при Mute / Deafen: чуваш го ти и другите в канала (deafen = един звук, не два)", async ({ browser }) => {
    const { a, b, c, server } = await voiceTrio(browser);
    // Брои „нотите“ на звука (triangle осцилатори) — гласовете и фалшивият микрофон не ползват такива.
    const COUNT = () => {
      const orig = AudioContext.prototype.createOscillator;
      (window as unknown as { __blips: number }).__blips = 0;
      AudioContext.prototype.createOscillator = function (this: AudioContext) {
        const o = orig.call(this);
        queueMicrotask(() => {
          if (o.type === "triangle") (window as unknown as { __blips: number }).__blips++;
        });
        return o;
      };
    };
    for (const p of [a.page, b.page]) await p.addInitScript(COUNT);
    for (const p of [a.page, b.page]) await p.reload();
    for (const p of [a.page, b.page]) await openServer(p, server.name);
    await joinVoice(a.page, "General");
    await joinVoice(b.page, "General");
    await expect(b.page.locator(".voice-participant-list")).toContainText("ana");
    const blips = (p: Page) => p.evaluate(() => (window as unknown as { __blips: number }).__blips);
    const step = async (title: string, notes: number) => {
      const [a0, b0] = [await blips(a.page), await blips(b.page)];
      await a.page.getByTitle(title).first().click();
      await expect.poll(async () => (await blips(a.page)) - a0, { message: `${title}: Ана` }).toBe(notes);
      await expect.poll(async () => (await blips(b.page)) - b0, { message: `${title}: Боб` }).toBe(notes);
      await b.page.waitForTimeout(800);
      expect((await blips(b.page)) - b0, `${title}: Боб чу повече от един звук`).toBe(notes);
    };
    await step("Заглуши микрофона", 2);
    await step("Включи микрофона", 2);
    await step("Заглуши всички", 3);
    await step("Включи звука", 3);
    expectNoCrashes(a.page);
    expectNoCrashes(b.page);
    await closeAll(a.context, b.context, c.context);
  });

  test("собственикът мести член в друг гласов канал", async ({ browser }) => {
    const { bob, a, b, c } = await voiceTrio(browser);
    await joinVoice(a.page, "General");
    await joinVoice(b.page, "General");
    await a.page.locator(".member-row", { hasText: bob.username }).click();
    const move = a.page.locator(".profile-card .member-menu-row", { hasText: "Премести" }).locator("select");
    const value = await move.locator("option", { hasText: "Втора стая" }).getAttribute("value", { timeout: 5000 });
    await move.selectOption(value!);
    const second = b.page.locator(".channel-item.active", { has: b.page.locator(".channel-item-name", { hasText: "Втора стая" }) });
    await expect(second).toBeVisible({ timeout: 20_000 });
    await expect(a.page.locator("div:has(> .channel-item.active) > .voice-participant-list")).not.toContainText(bob.username);
    await closeAll(a.context, b.context, c.context);
  });

  test("стрийм на екрана: Боб получава видео", async ({ browser }) => {
    const { a, b, c } = await voiceTrio(browser);
    await joinVoice(a.page, "General");
    await joinVoice(b.page, "General");
    await a.page.getByTitle("Започни стрийм (Go Live)").click();
    // Може да има избор на качество / източник — приемаме първото предложено.
    const go = a.page.getByRole("button", { name: /Започни|Go Live|Стриймвай|Сподели/ });
    if (await go.first().isVisible({ timeout: 3000 }).catch(() => false)) await go.first().click();
    await expect(a.page.getByTitle("Спри стрийма")).toBeVisible({ timeout: 15_000 });
    // Боб вижда, че Ана стриймва, и гледа.
    await expect(b.page.locator(".participant-name.streaming")).toBeVisible({ timeout: 15_000 });
    await b.page.locator(".participant-watch").first().click();
    await expect.poll(() => received(b.page, "video"), { timeout: 25_000 }).toBeGreaterThan(20_000);
    await closeAll(a.context, b.context, c.context);
  });
});
