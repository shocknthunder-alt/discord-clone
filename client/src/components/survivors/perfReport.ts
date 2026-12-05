// 📋 Performance report (2026-12-05, a friend's game and voice stuttered on a good PC — Ryzen 5 5600G + RX 6600 —
// and we could only guess). The loop feeds every frame's times in; "Копирай отчет" in ⚙️ turns the last ~10 s
// into a text to paste in chat: where the frame time goes (game maths / drawing / outside the game), which graphics
// card draws, whether the mic's and the game's audio keep up with real time, and the stream encoder.
import { audioClock, micHealth } from "../../webrtc/micProcessing";
import { getScreenShareStats } from "../../webrtc/useVoiceChannel";
import { audioGraph } from "../blocks/sounds";

interface Sample {
  at: number;
  frame: number; // ms since the previous frame
  step: number; // ms in the engine
  draw: number; // ms drawing 2D
  draw3d: number; // ms drawing 3D
}

const KEEP_MS = 10_000;

export class PerfMeter {
  private samples: Sample[] = [];
  private longTasks: { at: number; ms: number }[] = [];
  private obs: PerformanceObserver | null = null;
  private audioWatch = 0;
  private gameAudio = { speed: 1, worst: 1, seen: false };

  constructor() {
    try {
      this.obs = new PerformanceObserver((list) => {
        for (const e of list.getEntries()) this.longTasks.push({ at: e.startTime, ms: e.duration });
      });
      this.obs.observe({ type: "longtask", buffered: false });
    } catch {
      this.obs = null; // not in every browser
    }
    // the game's own sound: its clock falling behind the wall clock = sound dropped (crackles)
    let lastWall = performance.now();
    let lastAudio = -1;
    this.audioWatch = window.setInterval(() => {
      const ctx = audioGraph()?.ctx;
      if (!ctx || ctx.state !== "running") {
        lastAudio = -1;
        return;
      }
      const { wall, audio } = audioClock(ctx);
      if (lastAudio >= 0 && wall > lastWall) {
        const speed = (audio - lastAudio) / ((wall - lastWall) / 1000);
        this.gameAudio.speed = speed;
        this.gameAudio.worst = Math.min(this.gameAudio.worst, speed);
        this.gameAudio.seen = true;
      }
      lastWall = wall;
      lastAudio = audio;
    }, 2000);
  }

  add(frame: number, step: number, draw: number, draw3d: number) {
    const at = performance.now();
    this.samples.push({ at, frame, step, draw, draw3d });
    if (this.samples.length > 4000 || at - this.samples[0]!.at > KEEP_MS * 1.5) {
      const from = at - KEEP_MS;
      this.samples = this.samples.filter((s) => s.at >= from);
      this.longTasks = this.longTasks.filter((t) => t.at >= from);
    }
  }

  dispose() {
    this.obs?.disconnect();
    window.clearInterval(this.audioWatch);
  }

  async report(info: Record<string, string | number | boolean | null | undefined>): Promise<string> {
    const from = performance.now() - KEEP_MS;
    const s = this.samples.filter((x) => x.at >= from);
    const lt = this.longTasks.filter((t) => t.at >= from);
    const stat = (k: keyof Sample) => {
      const v = s.map((x) => x[k]).sort((a, b) => a - b);
      if (!v.length) return { avg: 0, p95: 0, max: 0 };
      return { avg: v.reduce((a, b) => a + b, 0) / v.length, p95: v[Math.floor(v.length * 0.95)]!, max: v[v.length - 1]! };
    };
    const fr = stat("frame");
    const st = stat("step");
    const dr = stat("draw");
    const d3 = stat("draw3d");
    const secs = s.length > 1 ? (s[s.length - 1]!.at - s[0]!.at) / 1000 : 0;
    const fps = secs ? s.length / secs : 0;
    const slow = s.filter((x) => x.frame > 33).length;
    const inside = st.avg + dr.avg + d3.avg;
    const mic = micHealth();
    let enc = "";
    try {
      const sh = await getScreenShareStats();
      if (sh) enc = `${sh.width}×${sh.height} ${sh.fps} fps · ${Math.round(sh.kbps / 100) / 10} Mbps · ${sh.encoder || "?"}${sh.captureFps ? ` (заснемане ${sh.captureFps} fps)` : ""} · ${sh.hardware ? "видеокарта" : "процесор"} · ограничава: ${sh.limitation}`;
    } catch {
      // not sharing
    }
    const f = (n: number) => n.toFixed(1);
    const pct = (n: number) => `${Math.round(n * 100)}%`;

    // the verdict: the biggest share of the frame wins
    const why: string[] = [];
    if (fps && fps < 50) {
      if (st.avg > 8) why.push("Изчисленията на играта са тежки (много врагове/снаряди) — проблем на играта, кажи на Claude.");
      else if (dr.avg + d3.avg > 10) why.push("Рисуването е бавно — Качество „Ниско“ / по-малко ефекти, или Шмирка рисува на слабата (вградената) видеокарта.");
      else if (fr.avg > inside * 2) why.push("Играта сама е бърза, но кадрите идват рядко — нещо друго държи браузъра/видеокартата (друга програма, запис/овърлей на AMD/NVIDIA, стрийм, прегряване).");
    }
    if (lt.length >= 5) why.push(`Има ${lt.length} „замръзвания“ над 50 ms за 10 с — браузърът е зает с нещо друго (събиране на боклук, друга страница, разширение).`);
    if (mic.live && mic.speed < 0.95) why.push(`Звукът на микрофона изостава (${pct(mic.speed)} от реалното време) — гласът ще се чува накъсан.`);
    if (this.gameAudio.seen && this.gameAudio.speed < 0.95) why.push(`Звукът на играта изостава (${pct(this.gameAudio.speed)}) — пращи/накъсва се.`);
    if (!why.length) why.push(fps >= 50 ? "В момента всичко е гладко — натисни бутона, ДОКАТО насича." : "Няма ясен виновник — прати отчета на Claude.");

    return [
      `📋 Шмиркленд отчет · ${new Date().toLocaleString("bg-BG")}`,
      `Кадри: ${f(fps)}/с за ${f(secs)} с · кадър ср. ${f(fr.avg)} ms, 95% ${f(fr.p95)}, най-лош ${f(fr.max)} · бавни (>33 ms) ${slow}`,
      `В играта: изчисления ${f(st.avg)} ms (95% ${f(st.p95)}) · рисуване 2D ${f(dr.avg)} ms (95% ${f(dr.p95)})${d3.max > 0 ? ` · 3D ${f(d3.avg)} ms (95% ${f(d3.p95)})` : ""}`,
      `Замръзвания на браузъра (>50 ms): ${lt.length}${lt.length ? `, общо ${Math.round(lt.reduce((a, t) => a + t.ms, 0))} ms` : ""}${this.obs ? "" : " (браузърът не ги дава)"}`,
      ...Object.entries(info).map(([k, v]) => `${k}: ${v ?? "—"}`),
      `Видеокарта: ${gpuName()}`,
      `Процесор: ${navigator.hardwareConcurrency ?? "?"} нишки · памет ${(navigator as { deviceMemory?: number }).deviceMemory ?? "?"} GB+ · екран ${screen.width}×${screen.height} @${Math.round(devicePixelRatio * 100)}%`,
      `Приложение: ${window.shmirkaDesktop ? "десктоп" : "браузър"} · ${navigator.userAgent.match(/(Electron|Chrome|Firefox|Edg)\/[\d.]+/g)?.join(" ") ?? navigator.userAgent}`,
      mic.live
        ? `Микрофон: ${mic.chain.join(" → ") || "—"} · звукова нишка ${pct(mic.speed)} (най-лошо ${pct(mic.worst)})${mic.gtcrnDropped ? " · GTCRN спрян (твърде тежък тук)" : ""}`
        : "Микрофон: не е в гласов канал",
      this.gameAudio.seen ? `Звук на играта: ${pct(this.gameAudio.speed)} от реалното време (най-лошо ${pct(this.gameAudio.worst)})` : "Звук на играта: —",
      `Стрийм: ${enc || "не стриймва"}`,
      `👉 ${why.join(" ")}`,
    ].join("\n");
  }
}

let gpu: string | null = null;
function gpuName(): string {
  if (gpu) return gpu;
  try {
    const c = document.createElement("canvas");
    const gl = (c.getContext("webgl2") ?? c.getContext("webgl")) as WebGLRenderingContext | null;
    if (!gl) return (gpu = "няма WebGL (рисува процесорът!)");
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    gpu = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    if (/swiftshader|llvmpipe|software|basic render/i.test(gpu)) gpu += " ⚠️ СОФТУЕРНО рисуване — хардуерното ускорение е изключено!";
  } catch {
    gpu = "?";
  }
  return gpu;
}
