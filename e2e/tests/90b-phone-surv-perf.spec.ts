import { test } from "@playwright/test";
import { writeFileSync } from "node:fs";
import { api, closeAll, openAs, register, serverWith } from "./helpers";

// 🧟 Шмиркленд on a slow phone (SURV_PHONE_PERF=1 npm test -- tests/90b): CPU throttled ×6, a finger keeps moving the
// joystick for 8 s; frame times + long tasks + where the main thread's time goes → explore/surv-phone-perf.txt.
// (2026-12-10: a friend's phone report — game 0.7 ms + draw 2.7 ms, yet 41 "freezes" > 50 ms in 10 s.)
test.skip(!process.env.SURV_PHONE_PERF, "perf only on demand");

test("Шмиркленд: телефон, джойстик, бавен процесор", async ({ browser }) => {
  test.setTimeout(3 * 60_000);
  const ana = await register("ana");
  const server = await serverWith(ana);
  await api(ana.token, "POST", `/servers/${server.id}/text-channels`, { name: "шмиркленд", type: "survivors" });
  const a = await openAs(browser, ana, { viewport: { width: 360, height: 805 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 });
  const p = a.page;
  await p.addInitScript(() => {
    localStorage.setItem("survMusic", "0");
    localStorage.setItem("survSfx", "0");
    localStorage.setItem("survSeason4", "1");
  });
  await p.reload();
  await p.locator(`.server-icon[title^="${server.name}"]`).tap();
  await p.locator(".games-title-text").first().waitFor();
  if (!(await p.locator(".channel-item", { hasText: "шмиркленд" }).first().isVisible().catch(() => false))) await p.locator(".games-title-text").first().tap();
  await p.locator(".channel-item", { hasText: "шмиркленд" }).first().tap();
  await p.getByRole("button", { name: /Играй сам/ }).first().tap();
  await p.waitForTimeout(2500);
  // god mode so the 8 s are all play
  await p.evaluate(() => {
    const w = (window as unknown as { __survWorld: () => { players: { hp: number; maxHp: number; invulnT: number; dead: boolean }[] } }).__survWorld();
    setInterval(() => {
      const pl = w.players[0]!;
      pl.hp = pl.maxHp;
      pl.invulnT = 1;
      pl.dead = false;
    }, 50);
  });
  const cdp = await a.context.newCDPSession(p);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 6 });
  await p.evaluate(() => {
    const g = window as unknown as { __lt: number[] };
    g.__lt = [];
    new PerformanceObserver((l) => l.getEntries().forEach((e) => g.__lt.push(e.duration))).observe({ type: "longtask" });
  });
  const traceEv: { name: string; ph: string; dur?: number; tid: number; pid: number; args?: { data?: { frame?: string } } }[] = [];
  cdp.on("Tracing.dataCollected", (d: { value: typeof traceEv }) => traceEv.push(...d.value));
  const traceDone = new Promise<void>((r) => cdp.once("Tracing.tracingComplete", () => r()));
  await cdp.send("Tracing.start", { categories: "devtools.timeline,disabled-by-default-devtools.timeline", transferMode: "ReportEvents" });
  await cdp.send("Profiler.enable");
  await cdp.send("Profiler.setSamplingInterval", { interval: 500 });
  await cdp.send("Profiler.start");
  const frames = p.evaluate(
    () =>
      new Promise<number[]>((res) => {
        const times: number[] = [];
        let last = performance.now();
        const end = last + 8000;
        const tick = (t: number) => {
          times.push(t - last);
          last = t;
          if (t < end) requestAnimationFrame(tick);
          else res(times);
        };
        requestAnimationFrame(tick);
      }),
  );
  const pt = (x: number, y: number) => [{ x, y, id: 1, radiusX: 4, radiusY: 4, force: 1 }];
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: pt(110, 600) });
  const t0 = Date.now();
  for (let i = 0; Date.now() - t0 < 8000; i++) {
    const ang = i * 0.15;
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: pt(110 + Math.cos(ang) * 40, 600 + Math.sin(ang) * 40) });
    await p.waitForTimeout(12);
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  const times = await frames;
  const { profile } = await cdp.send("Profiler.stop");
  await cdp.send("Tracing.end");
  await traceDone;
  const mainTid = (() => {
    const m = traceEv.find((e) => e.name === "thread_name" && (e as unknown as { args: { name: string } }).args.name === "CrRendererMain");
    return m ? m.tid : -1;
  })();
  const byName = new Map<string, number>();
  for (const e of traceEv) if (e.tid === mainTid && e.ph === "X" && e.dur) byName.set(e.name, (byName.get(e.name) ?? 0) + e.dur / 1000);
  const traceTop = [...byName.entries()].sort((x, y) => y[1] - x[1]).slice(0, 18).map(([k, v]) => `${v.toFixed(0).padStart(6)} ms  [main] ${k}`);
  const lt = await p.evaluate(() => (window as unknown as { __lt: number[] }).__lt);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });

  // self time per function (top 25)
  const self = new Map<string, number>();
  const byId = new Map(profile.nodes.map((n) => [n.id, n]));
  const dt = profile.timeDeltas ?? [];
  (profile.samples ?? []).forEach((id, i) => {
    const n = byId.get(id)!;
    const cf = n.callFrame;
    const key = `${cf.functionName || "(anon)"} ${cf.url.split("/").pop()}:${cf.lineNumber + 1}`;
    self.set(key, (self.get(key) ?? 0) + (dt[i] ?? 0) / 1000);
  });
  const total = [...self.values()].reduce((s, v) => s + v, 0);
  const top = [...self.entries()].sort((x, y) => y[1] - x[1]).slice(0, 25);
  const sorted = [...times].sort((x, y) => x - y);
  const out = [
    `frames: ${times.length} in 8 s = ${(times.length / 8).toFixed(1)} fps, avg ${(times.reduce((s, v) => s + v, 0) / times.length).toFixed(1)} ms, p95 ${sorted[Math.floor(sorted.length * 0.95)]!.toFixed(1)} ms`,
    `long tasks: ${lt.length}, total ${lt.reduce((s, v) => s + v, 0).toFixed(0)} ms`,
    ...traceTop,
    `profile total ${total.toFixed(0)} ms`,
    ...top.map(([k, v]) => `${v.toFixed(0).padStart(6)} ms  ${k}`),
  ].join("\n");
  writeFileSync(`explore/surv-phone-perf${process.env.TAG ? "-" + process.env.TAG : ""}.txt`, out);
  console.log(out);
  await closeAll(a.context);
});
