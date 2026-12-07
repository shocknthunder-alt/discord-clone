import { expect, test, type Page, type WebSocketRoute } from "@playwright/test";
import { api, closeAll, openAs, openServer, openTextChannel, register, serverWith } from "./helpers";

/**
 * A friend: after a long time just TALKING (no stream, no games) the app used ~15% CPU/GPU until a restart.
 * Two people sit in voice for a few minutes with some media-link drops; we watch whether timers, audio
 * contexts, peer connections, DOM nodes and CPU time per second keep growing.
 * Only with VOICE_IDLE=1 (slow): writes explore/voice-idle.txt.
 */
test.skip(!process.env.VOICE_IDLE, "VOICE_IDLE=1 to run");

const MEDIA_WS = /:4710\/socket\.io\//;

const TRACK = () => {
  const w = window as unknown as Record<string, unknown>;
  const live = new Set<number>();
  const oSet = window.setInterval.bind(window);
  const oClear = window.clearInterval.bind(window);
  (window as { setInterval: unknown }).setInterval = (fn: TimerHandler, ms?: number, ...a: unknown[]) => {
    const id = oSet(fn, ms, ...a);
    live.add(id);
    return id;
  };
  (window as { clearInterval: unknown }).clearInterval = (id?: number) => {
    if (id !== undefined) live.delete(id);
    oClear(id);
  };
  let raf = 0;
  const oRaf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => {
    raf++;
    return oRaf(cb);
  };
  const ctxs: AudioContext[] = [];
  const OAC = window.AudioContext;
  window.AudioContext = class extends OAC {
    constructor(o?: AudioContextOptions) {
      super(o);
      ctxs.push(this);
    }
  } as typeof AudioContext;
  const pcs: RTCPeerConnection[] = [];
  const OPC = window.RTCPeerConnection;
  window.RTCPeerConnection = class extends OPC {
    constructor(...args: ConstructorParameters<typeof RTCPeerConnection>) {
      super(...args);
      pcs.push(this);
    }
  } as typeof RTCPeerConnection;
  w.__idle = () => ({
    intervals: live.size,
    raf,
    audioCtx: ctxs.filter((c) => c.state !== "closed").length,
    audioRunning: ctxs.filter((c) => c.state === "running").length,
    pcs: pcs.filter((p) => p.connectionState !== "closed").length,
    nodes: document.getElementsByTagName("*").length,
    audioEls: document.querySelectorAll("audio,video").length,
  });
};

async function sample(page: Page, cdp: import("@playwright/test").CDPSession) {
  const m = await cdp.send("Performance.getMetrics");
  const get = (n: string) => m.metrics.find((x) => x.name === n)?.value ?? 0;
  const s = (await page.evaluate(() => (window as unknown as { __idle: () => Record<string, number> }).__idle())) as Record<string, number>;
  return { t: get("Timestamp"), task: get("TaskDuration"), script: get("ScriptDuration"), layout: get("LayoutDuration"), style: get("RecalcStyleDuration"), heap: get("JSHeapUsedSize") / 1e6, listeners: get("JSEventListeners"), ...s };
}

test("гласов разговор дълго време: нищо не се трупа", async ({ browser }) => {
  const MIN = Number(process.env.VOICE_IDLE_MIN ?? 5);
  test.setTimeout((MIN + 3) * 60_000);
  const ana = await register("ana");
  const bob = await register("bob");
  const server = await serverWith(ana, bob);
  const sockets: WebSocketRoute[] = [];
  const a = await openAs(browser, ana, {
    setup: async (ctx) => {
      await ctx.addInitScript(() => localStorage.setItem("audioAiNoiseSuppression", "true"));
      await ctx.routeWebSocket(MEDIA_WS, (ws) => {
        ws.connectToServer();
        sockets.push(ws);
      });
    },
  });
  const b = await openAs(browser, bob);
  for (const p of [a.page, b.page]) await p.addInitScript(TRACK);
  for (const p of [a.page, b.page]) await p.reload();
  for (const p of [a.page, b.page]) await openServer(p, server.name);
  for (const p of [a.page, b.page]) {
    await p.locator(".channel-item", { has: p.locator(".channel-item-name", { hasText: /(^|\s)General$/ }) }).first().click();
    await expect(p.getByTitle("Излез от канала")).toBeVisible({ timeout: 20_000 });
  }
  const cdp = await a.context.newCDPSession(a.page);
  await cdp.send("Performance.enable");
  await a.page.waitForTimeout(10_000);

  const lines: string[] = [];
  let prev = await sample(a.page, cdp);
  const steps = Math.round((MIN * 60) / 20);
  for (let i = 1; i <= steps; i++) {
    await a.page.waitForTimeout(20_000);
    // a Wi-Fi blip every ~minute
    if (i % 3 === 0) for (const ws of sockets.splice(0)) await ws.close({ code: 4000, reason: "test drop" }).catch(() => {});
    const cur = await sample(a.page, cdp);
    const dt = cur.t - prev.t;
    const line = `t=${i * 20}s cpu=${((100 * (cur.task - prev.task)) / dt).toFixed(1)}% script=${((100 * (cur.script - prev.script)) / dt).toFixed(1)}% style+layout=${((100 * (cur.style + cur.layout - prev.style - prev.layout)) / dt).toFixed(1)}% heap=${cur.heap.toFixed(1)}MB listeners=${cur.listeners} intervals=${cur.intervals} raf/s=${((cur.raf - prev.raf) / dt).toFixed(0)} audioCtx=${cur.audioCtx}(${cur.audioRunning} run) pcs=${cur.pcs} nodes=${cur.nodes} media=${cur.audioEls}`;
    console.log(line);
    lines.push(line);
    prev = cur;
  }
  (await import("node:fs")).writeFileSync("explore/voice-idle.txt", lines.join("\n") + "\n");
  await closeAll(a.context, b.context);
});

test("игри → обратно в чата: нищо не продължава да върти", async ({ browser }) => {
  test.setTimeout(6 * 60_000);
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
  const a = await openAs(browser, ana);
  await a.page.addInitScript(TRACK);
  await a.page.reload();
  await openServer(a.page, server.name);
  const cdp = await a.context.newCDPSession(a.page);
  await cdp.send("Performance.enable");
  const lines: string[] = [];
  const measure = async (label: string, ms = 15_000) => {
    const s0 = await sample(a.page, cdp);
    await a.page.waitForTimeout(ms);
    const s1 = await sample(a.page, cdp);
    const dt = s1.t - s0.t;
    const line = `${label.padEnd(28)} cpu=${((100 * (s1.task - s0.task)) / dt).toFixed(1)}% script=${((100 * (s1.script - s0.script)) / dt).toFixed(1)}% style+layout=${((100 * (s1.style + s1.layout - s0.style - s0.layout)) / dt).toFixed(1)}% raf/s=${((s1.raf - s0.raf) / dt).toFixed(0)} intervals=${s1.intervals} audioCtx=${s1.audioCtx}(${s1.audioRunning} run) heap=${s1.heap.toFixed(0)}MB nodes=${s1.nodes}`;
    console.log(line);
    lines.push(line);
  };
  await openTextChannel(a.page, "general");
  await measure("чат, преди игрите");
  for (const [name] of games) {
    await openTextChannel(a.page, name);
    await a.page.waitForTimeout(2500);
    // start whatever can be started with one click
    for (const re of [/^Играй$/, /Играй сам/, /^▶/]) {
      const b = a.page.getByRole("button", { name: re }).first();
      if (await b.isVisible().catch(() => false)) {
        await b.click().catch(() => {});
        break;
      }
    }
    if (name === "шмирколет") await a.page.keyboard.press("Space");
    await a.page.waitForTimeout(4000);
    await measure(`в ${name}`, 6000);
    await openTextChannel(a.page, "general");
    await measure(`чат след ${name}`, 8000);
  }
  await measure("чат накрая", 30_000);
  await a.page.evaluate(() => Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true }));
  await a.page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  (await import("node:fs")).writeFileSync("explore/app-idle.txt", lines.join("\n") + "\n");
  await closeAll(a.context);
});
