import { BAT_R, BIOME_NAMES, BIOME_NAMES_EN, GATE_W, GROUND, H, biomeOf, rng, type BatGame, type Gate } from "./engine";

/**
 * 🦇 Шмирколет — everything you see, drawn with canvas paths (no picture files): a night sky with a moon,
 * stars / aurora / milky way, 3 parallax layers per place made once and cached, fog, the gates of each
 * place (chimneys + beams with lanterns, dead trees + roots, ice, rune stones), fireflies, and the bat:
 * round and fuzzy, big ears, big shiny eyes, blush, two little fangs, wings that really beat.
 */

const LW = 1500; // width of a parallax layer before it repeats (world units)
const TAU = Math.PI * 2;

interface Palette {
  sky: [string, string, string, string];
  moon: string;
  moonGlow: string;
  far: string;
  farTop: string;
  mid: string;
  near: string;
  groundTop: string;
  ground: string;
  fog: string; // "r,g,b"
  glow: string; // accent light (windows, mushrooms, runes)
  ambient: "fireflies" | "spores" | "snow" | "sparkles";
}

const PAL: Palette[] = [
  {
    sky: ["#0a0f2e", "#2a1d5c", "#7a3f7a", "#f0a57a"],
    moon: "#fff3c4",
    moonGlow: "255,232,170",
    far: "#3f3a78",
    farTop: "#5e57a0",
    mid: "#272153",
    near: "#150f30",
    groundTop: "#3d7a4c",
    ground: "#16261d",
    fog: "214,170,226",
    glow: "#ffcf6b",
    ambient: "fireflies",
  },
  {
    sky: ["#020a0c", "#07302c", "#1b5546", "#78b082"],
    moon: "#e2ffe9",
    moonGlow: "190,255,215",
    far: "#134238",
    farTop: "#1d5a4b",
    mid: "#0b2924",
    near: "#041310",
    groundTop: "#3a5a2c",
    ground: "#0e1a12",
    fog: "150,225,190",
    glow: "#7dffd4",
    ambient: "spores",
  },
  {
    sky: ["#030a24", "#0c2a5c", "#2d6a9e", "#b4e0f4"],
    moon: "#f4fbff",
    moonGlow: "210,240,255",
    far: "#7e9cc6",
    farTop: "#f4f9ff",
    mid: "#2e4c78",
    near: "#16304f",
    groundTop: "#f4faff",
    ground: "#9fbcd6",
    fog: "225,242,255",
    glow: "#bff0ff",
    ambient: "snow",
  },
  {
    sky: ["#05020f", "#1b0b3c", "#3f1b60", "#c4627c"],
    moon: "#ffe2f2",
    moonGlow: "255,200,235",
    far: "#2d1849",
    farTop: "#47286a",
    mid: "#1c0f32",
    near: "#0c061a",
    groundTop: "#5b3a7a",
    ground: "#1a1028",
    fog: "232,175,232",
    glow: "#d39bff",
    ambient: "sparkles",
  },
];

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: string;
  kind: "spark" | "dust" | "ring" | "text" | "star";
  text?: string;
}

interface Layers {
  far: HTMLCanvasElement;
  mid: HTMLCanvasElement;
  near: HTMLCanvasElement;
  ground: HTMLCanvasElement;
}

const FAR_H = 330;
const MID_H = 250;
const NEAR_H = 170;
const GROUND_H = H - GROUND + 6;

function canvasOf(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
}

/** A height line that repeats exactly every LW (whole-number sine periods). */
function ridge(seed: number, base: number, amps: number[]) {
  const r = rng(seed);
  const parts = amps.map((a, i) => ({ a, k: i + 1 + Math.floor(r() * (i + 2)), p: r() * TAU }));
  return (x: number) => base + parts.reduce((s, q) => s + q.a * Math.sin((x / LW) * TAU * q.k + q.p), 0);
}

/** Draw `fn` at x, and again one layer-width left/right when it crosses an edge. */
function wrapDraw(x: number, w: number, fn: (x: number) => void) {
  fn(x);
  if (x - w < 0) fn(x + LW);
  if (x + w > LW) fn(x - LW);
}

/* ───────────── the cached parallax layers ───────────── */

function makeLayers(b: number, s: number): Layers {
  const p = PAL[b]!;
  const r = rng(1000 + b * 77);
  const layer = (h: number, draw: (c: CanvasRenderingContext2D) => void) => {
    const cv = canvasOf(LW * s, h * s);
    const c = cv.getContext("2d")!;
    c.scale(s, s);
    draw(c);
    return cv;
  };
  const fillRidge = (c: CanvasRenderingContext2D, h: number, f: (x: number) => number, fill: string | CanvasGradient, step = 6) => {
    c.beginPath();
    c.moveTo(0, h);
    for (let x = 0; x <= LW; x += step) c.lineTo(x, f(x));
    c.lineTo(LW, h);
    c.closePath();
    c.fillStyle = fill;
    c.fill();
  };

  // FAR: mountains / tree line far away
  const far = layer(FAR_H, (c) => {
    const g = c.createLinearGradient(0, 0, 0, FAR_H);
    g.addColorStop(0, p.farTop);
    g.addColorStop(0.45, p.far);
    g.addColorStop(1, p.far);
    if (b === 0) {
      fillRidge(c, FAR_H, ridge(11, 150, [55, 30, 14, 6]), g);
    } else if (b === 1) {
      // a jagged pine line
      const f = ridge(21, 170, [30, 14]);
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(0, FAR_H);
      for (let x = 0; x <= LW; x += 14) {
        const y = f(x);
        c.lineTo(x, y + 18);
        c.lineTo(x + 7, y - 18 - r() * 26);
      }
      c.lineTo(LW, FAR_H);
      c.closePath();
      c.fill();
    } else if (b === 2) {
      // sharp peaks with snow caps
      const pts: [number, number][] = [];
      const f = ridge(31, 150, [40, 20]);
      for (let x = 0; x <= LW; x += 60) pts.push([x, x === 0 || x >= LW ? f(0) : f(x) - r() * 90]);
      pts[pts.length - 1] = [LW, pts[0]![1]];
      c.beginPath();
      c.moveTo(0, FAR_H);
      for (const [x, y] of pts) c.lineTo(x, y);
      c.lineTo(LW, FAR_H);
      c.closePath();
      c.fillStyle = p.far;
      c.fill();
      // snow caps: the top part of each peak, lighter
      c.save();
      c.clip();
      for (let i = 1; i < pts.length - 1; i++) {
        const [x, y] = pts[i]!;
        if (y > 150) continue;
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(x - 40, y + 46);
        for (let k = 0; k < 4; k++) c.lineTo(x - 30 + k * 20, y + 40 + (k % 2 ? 12 : 0));
        c.lineTo(x + 40, y + 46);
        c.closePath();
        c.fillStyle = "rgba(246,251,255,0.92)";
        c.fill();
      }
      c.restore();
    } else {
      fillRidge(c, FAR_H, ridge(41, 170, [40, 26, 10]), g);
    }
    // a soft haze at the bottom of the far layer
    const hz = c.createLinearGradient(0, FAR_H * 0.5, 0, FAR_H);
    hz.addColorStop(0, `rgba(${p.fog},0)`);
    hz.addColorStop(1, `rgba(${p.fog},0.22)`);
    c.fillStyle = hz;
    c.fillRect(0, 0, LW, FAR_H);
  });

  // MID: hills with houses / dead trees / snowy pines / chapels
  const mid = layer(MID_H, (c) => {
    const f = ridge(50 + b, 120, [26, 14, 6]);
    fillRidge(c, MID_H, f, p.mid);
    if (b === 0) {
      for (let i = 0; i < 9; i++) {
        const x = 60 + i * 165 + r() * 60;
        wrapDraw(x, 40, (xx) => house(c, xx, f(xx) + 6, 0.8 + r() * 0.5, p));
      }
      for (let i = 0; i < 26; i++) {
        const x = r() * LW;
        wrapDraw(x, 20, (xx) => roundTree(c, xx, f(xx) + 4, 12 + r() * 12, p.mid));
      }
    } else if (b === 1) {
      for (let i = 0; i < 16; i++) {
        const x = r() * LW;
        wrapDraw(x, 60, (xx) => deadTree(c, xx, f(xx) + 6, 60 + r() * 70, p.mid, r));
      }
    } else if (b === 2) {
      for (let i = 0; i < 40; i++) {
        const x = r() * LW;
        wrapDraw(x, 16, (xx) => pine(c, xx, f(xx) + 8, 30 + r() * 34, p.mid, true));
      }
    } else {
      for (let i = 0; i < 4; i++) {
        const x = 150 + i * 370 + r() * 80;
        wrapDraw(x, 40, (xx) => chapel(c, xx, f(xx) + 6, p));
      }
      for (let i = 0; i < 20; i++) {
        const x = r() * LW;
        wrapDraw(x, 20, (xx) => roundTree(c, xx, f(xx) + 4, 10 + r() * 10, p.mid));
      }
    }
  });

  // NEAR: dark silhouettes close by
  const near = layer(NEAR_H, (c) => {
    const f = ridge(60 + b, 110, [16, 8]);
    fillRidge(c, NEAR_H, f, p.near);
    for (let i = 0; i < 18; i++) {
      const x = r() * LW;
      if (b === 0) {
        if (i % 3 === 0) wrapDraw(x, 30, (xx) => haystack(c, xx, f(xx) + 4, p.near));
        else wrapDraw(x, 14, (xx) => poplar(c, xx, f(xx) + 6, 60 + r() * 50, p.near));
      } else if (b === 1) wrapDraw(x, 30, (xx) => deadTree(c, xx, f(xx) + 6, 70 + r() * 60, p.near, r));
      else if (b === 2) wrapDraw(x, 20, (xx) => pine(c, xx, f(xx) + 8, 46 + r() * 40, p.near, true));
      else wrapDraw(x, 10, (xx) => grassTuft(c, xx, f(xx) + 4, p.near, 30));
    }
    if (b === 0) {
      // a long wattle fence
      c.strokeStyle = p.near;
      c.lineWidth = 3;
      for (let x = 0; x < LW; x += 18) {
        c.beginPath();
        c.moveTo(x, f(x) - 22);
        c.lineTo(x, f(x) + 4);
        c.stroke();
      }
    }
  });

  // GROUND strip (scrolls with the gates)
  const ground = layer(GROUND_H, (c) => {
    const g = c.createLinearGradient(0, 0, 0, GROUND_H);
    g.addColorStop(0, p.groundTop);
    g.addColorStop(0.18, p.ground);
    g.addColorStop(1, p.ground);
    c.fillStyle = g;
    c.fillRect(0, 4, LW, GROUND_H);
    const rr = rng(90 + b);
    if (b === 2) {
      // snow lumps + sparkles
      c.fillStyle = p.groundTop;
      for (let x = 0; x < LW; x += 24) {
        c.beginPath();
        c.ellipse(x, 6, 18 + rr() * 10, 6 + rr() * 3, 0, 0, TAU);
        c.fill();
      }
      for (let i = 0; i < 80; i++) {
        c.fillStyle = "rgba(255,255,255,0.9)";
        c.fillRect(rr() * LW, 6 + rr() * 30, 1.5, 1.5);
      }
    } else {
      // grass blades along the top edge
      c.strokeStyle = p.groundTop;
      c.lineWidth = 2;
      for (let x = 0; x < LW; x += 4) {
        const h = 4 + rr() * 9;
        c.beginPath();
        c.moveTo(x, 6);
        c.quadraticCurveTo(x + 1, 6 - h * 0.6, x + (rr() - 0.5) * 6, 6 - h);
        c.stroke();
      }
      // little glowing things in the grass (forest mushrooms / star flowers)
      if (b === 1 || b === 3) {
        for (let i = 0; i < 26; i++) {
          const x = rr() * LW;
          const gl = c.createRadialGradient(x, 6, 0, x, 6, 9);
          gl.addColorStop(0, p.glow);
          gl.addColorStop(1, "rgba(0,0,0,0)");
          c.fillStyle = gl;
          c.fillRect(x - 9, -3, 18, 18);
        }
      }
      // pebbles / soil texture
      for (let i = 0; i < 70; i++) {
        c.fillStyle = "rgba(0,0,0,0.18)";
        c.beginPath();
        c.ellipse(rr() * LW, 16 + rr() * 30, 2 + rr() * 4, 1 + rr() * 2, 0, 0, TAU);
        c.fill();
      }
    }
  });

  return { far, mid, near, ground };
}

/* little scenery pieces */

function house(c: CanvasRenderingContext2D, x: number, y: number, k: number, p: Palette) {
  const w = 34 * k;
  const h = 24 * k;
  c.fillStyle = p.mid;
  c.fillRect(x - w / 2, y - h, w, h + 8);
  c.beginPath();
  c.moveTo(x - w / 2 - 5, y - h);
  c.lineTo(x, y - h - 18 * k);
  c.lineTo(x + w / 2 + 5, y - h);
  c.closePath();
  c.fill();
  c.fillRect(x + w * 0.18, y - h - 18 * k, 5 * k, 12 * k); // chimney
  // glowing windows
  c.save();
  c.shadowColor = p.glow;
  c.shadowBlur = 8;
  c.fillStyle = p.glow;
  c.fillRect(x - w * 0.3, y - h * 0.7, 6 * k, 6 * k);
  if (k > 1) c.fillRect(x + w * 0.08, y - h * 0.7, 6 * k, 6 * k);
  c.restore();
}

function roundTree(c: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  c.fillStyle = color;
  c.fillRect(x - 1.5, y - r, 3, r);
  c.beginPath();
  c.arc(x, y - r * 1.4, r, 0, TAU);
  c.arc(x - r * 0.6, y - r * 1.1, r * 0.7, 0, TAU);
  c.arc(x + r * 0.6, y - r * 1.1, r * 0.7, 0, TAU);
  c.fill();
}

function poplar(c: CanvasRenderingContext2D, x: number, y: number, h: number, color: string) {
  c.fillStyle = color;
  c.beginPath();
  c.ellipse(x, y - h / 2, h * 0.14, h / 2, 0, 0, TAU);
  c.fill();
}

function haystack(c: CanvasRenderingContext2D, x: number, y: number, color: string) {
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(x - 22, y);
  c.quadraticCurveTo(x - 20, y - 40, x, y - 46);
  c.quadraticCurveTo(x + 20, y - 40, x + 22, y);
  c.closePath();
  c.fill();
  c.fillRect(x - 1, y - 60, 2, 16);
}

function pine(c: CanvasRenderingContext2D, x: number, y: number, h: number, color: string, snow: boolean) {
  c.fillStyle = color;
  for (let k = 0; k < 3; k++) {
    const yy = y - (h * k) / 3.2;
    const w = (h / 3) * (1 - k * 0.22);
    c.beginPath();
    c.moveTo(x - w, yy);
    c.lineTo(x, yy - h / 2.2);
    c.lineTo(x + w, yy);
    c.closePath();
    c.fill();
    if (snow) {
      c.fillStyle = "rgba(240,248,255,0.55)";
      c.beginPath();
      c.moveTo(x - w * 0.5, yy - h / 4.4);
      c.lineTo(x, yy - h / 2.2);
      c.lineTo(x + w * 0.5, yy - h / 4.4);
      c.closePath();
      c.fill();
      c.fillStyle = color;
    }
  }
}

function deadTree(c: CanvasRenderingContext2D, x: number, y: number, h: number, color: string, r: () => number) {
  c.strokeStyle = color;
  c.lineCap = "round";
  const branch = (bx: number, by: number, len: number, ang: number, w: number, depth: number) => {
    const ex = bx + Math.cos(ang) * len;
    const ey = by + Math.sin(ang) * len;
    c.lineWidth = w;
    c.beginPath();
    c.moveTo(bx, by);
    c.quadraticCurveTo(bx + Math.cos(ang + 0.4) * len * 0.5, by + Math.sin(ang + 0.4) * len * 0.5, ex, ey);
    c.stroke();
    if (depth > 0) {
      branch(ex, ey, len * 0.66, ang - 0.5 - r() * 0.4, w * 0.62, depth - 1);
      branch(ex, ey, len * 0.6, ang + 0.4 + r() * 0.5, w * 0.6, depth - 1);
    }
  };
  branch(x, y, h * 0.45, -Math.PI / 2 + (r() - 0.5) * 0.3, h * 0.09, 3);
}

function chapel(c: CanvasRenderingContext2D, x: number, y: number, p: Palette) {
  c.fillStyle = p.mid;
  c.fillRect(x - 22, y - 34, 44, 40);
  c.beginPath();
  c.moveTo(x - 26, y - 34);
  c.lineTo(x, y - 52);
  c.lineTo(x + 26, y - 34);
  c.closePath();
  c.fill();
  c.fillRect(x + 8, y - 80, 14, 50); // bell tower
  c.beginPath();
  c.arc(x + 15, y - 80, 7, Math.PI, 0);
  c.fill();
  c.fillRect(x + 14, y - 96, 2, 10);
  c.fillRect(x + 10, y - 92, 10, 2);
  c.save();
  c.shadowColor = p.glow;
  c.shadowBlur = 10;
  c.fillStyle = p.glow;
  c.beginPath();
  c.arc(x - 6, y - 16, 4, Math.PI, 0);
  c.fillRect(x - 10, y - 16, 8, 8);
  c.fill();
  c.restore();
}

function grassTuft(c: CanvasRenderingContext2D, x: number, y: number, color: string, h: number) {
  c.strokeStyle = color;
  c.lineWidth = 2;
  for (let k = -3; k <= 3; k++) {
    c.beginPath();
    c.moveTo(x + k * 2, y);
    c.quadraticCurveTo(x + k * 3, y - h * 0.6, x + k * 6, y - h * (0.6 + Math.abs(k) * -0.05 + 0.3));
    c.stroke();
  }
}

/* ───────────── the renderer ───────────── */

export class BatRenderer {
  private ctx: CanvasRenderingContext2D;
  private s = 1; // pixels per world unit
  private viewW = 900;
  private cache = new Map<number, Layers>();
  private vignette: HTMLCanvasElement | null = null;
  private stars: { x: number; y: number; r: number; tw: number }[][] = [];
  private milky: HTMLCanvasElement | null = null;
  private particles: Particle[] = [];
  private ambient: { x: number; y: number; vx: number; vy: number; ph: number; size: number }[] = [];
  private shake = 0;
  private flash = 0;
  private scorePop = 0;
  private banner: { text: string; sub: string; t: number; gold: boolean } | null = null;
  private biomeFrom = 0;
  private biomeTo = 0;
  private blend = 1;
  private shooting: { x: number; y: number; t: number } | null = null;
  low = false;

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext("2d", { alpha: false })!;
    for (let b = 0; b < 4; b++) {
      const r = rng(500 + b);
      const list: { x: number; y: number; r: number; tw: number }[] = [];
      const n = b === 3 ? 170 : b === 1 ? 50 : 110;
      for (let i = 0; i < n; i++) list.push({ x: r() * 1600, y: r() * 380, r: r() < 0.1 ? 1.6 : 0.6 + r() * 0.8, tw: r() * TAU });
      this.stars.push(list);
    }
    for (let i = 0; i < 46; i++) this.ambient.push({ x: Math.random() * 1600, y: Math.random() * H, vx: 0, vy: 0, ph: Math.random() * TAU, size: Math.random() });
  }

  resize(cssW: number, cssH: number, dpr: number) {
    const w = Math.max(1, Math.round(cssW * dpr));
    const h = Math.max(1, Math.round(cssH * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    const s = h / H;
    if (Math.abs(s - this.s) > 0.001) this.cache.clear();
    this.s = s;
    this.viewW = w / s;
    // vignette
    const v = canvasOf(w, h);
    const vc = v.getContext("2d")!;
    const g = vc.createRadialGradient(w / 2, h * 0.45, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.75);
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(1, "rgba(0,0,0,0.5)");
    vc.fillStyle = g;
    vc.fillRect(0, 0, w, h);
    this.vignette = v;
    this.milky = null;
  }

  get batScreenX() {
    return Math.max(150, Math.min(380, this.viewW * 0.3));
  }

  private layers(b: number) {
    let l = this.cache.get(b);
    if (!l) {
      l = makeLayers(b, this.s);
      this.cache.set(b, l);
      // keep memory small: only the place we're in and the one we're fading to
      for (const k of [...this.cache.keys()]) if (k !== this.biomeFrom && k !== this.biomeTo && k !== b) this.cache.delete(k);
    }
    return l;
  }

  /** Effects for the game's events (called by the view as they come). */
  fx(ev: BatGame["events"][number], game: BatGame, en: boolean) {
    const bx = game.x;
    if (ev.type === "flap") {
      for (let i = 0; i < 4; i++) {
        this.particles.push({ x: bx - 14, y: game.y + 6, vx: -60 - Math.random() * 80, vy: 20 + Math.random() * 60, life: 0, max: 0.5, size: 1.5 + Math.random() * 2, color: "rgba(230,215,255,", kind: "dust" });
      }
    } else if (ev.type === "point") {
      this.scorePop = 1;
    } else if (ev.type === "firefly") {
      this.particles.push({ x: ev.x, y: ev.y, vx: 0, vy: 0, life: 0, max: 0.45, size: 6, color: "rgba(255,245,160,", kind: "ring" });
      for (let i = 0; i < 10; i++) {
        const a = Math.random() * TAU;
        this.particles.push({ x: ev.x, y: ev.y, vx: Math.cos(a) * (60 + Math.random() * 90), vy: Math.sin(a) * (60 + Math.random() * 90), life: 0, max: 0.55, size: 1.5 + Math.random() * 1.5, color: "rgba(255,240,150,", kind: "spark" });
      }
      this.particles.push({ x: ev.x, y: ev.y - 12, vx: 0, vy: -40, life: 0, max: 0.8, size: 15, color: "rgba(255,240,170,", kind: "text", text: "+1 ✦" });
    } else if (ev.type === "hit") {
      this.shake = ev.ground ? 7 : 11;
      this.flash = 1;
      for (let i = 0; i < 14; i++) {
        const a = Math.random() * TAU;
        this.particles.push({ x: bx, y: game.y, vx: Math.cos(a) * 140, vy: Math.sin(a) * 140 - 40, life: 0, max: 0.7, size: 2 + Math.random() * 2, color: "rgba(255,255,255,", kind: "spark" });
      }
    } else if (ev.type === "land") {
      this.shake = Math.max(this.shake, 4);
      for (let i = 0; i < 8; i++) {
        this.particles.push({ x: bx + (Math.random() - 0.5) * 20, y: GROUND - 2, vx: (Math.random() - 0.5) * 120, vy: -30 - Math.random() * 60, life: 0, max: 0.6, size: 2 + Math.random() * 3, color: "rgba(200,190,220,", kind: "dust" });
      }
    } else if (ev.type === "biome") {
      this.banner = { text: en ? BIOME_NAMES_EN[ev.biome]! : BIOME_NAMES[ev.biome]!, sub: "", t: 0, gold: false };
    } else if (ev.type === "record") {
      this.banner = { text: en ? "New best!" : "Нов рекорд!", sub: "", t: 0, gold: true };
    }
  }

  draw(game: BatGame, alpha: number, dt: number, now: number, en: boolean) {
    const c = this.ctx;
    const s = this.s;
    const vw = this.viewW;
    const batX = game.px + (game.x - game.px) * alpha;
    const batY = game.py + (game.y - game.py) * alpha;
    const camX = batX - this.batScreenX;
    const t = game.t;

    // which place: fade over 2.5 s when it changes
    const want = game.state === "ready" ? 0 : biomeOf(game.score);
    if (want !== this.biomeTo) {
      this.biomeFrom = this.blend >= 1 ? this.biomeTo : this.biomeFrom;
      this.biomeTo = want;
      this.blend = 0;
    }
    if (this.blend < 1) this.blend = Math.min(1, this.blend + dt / 2.5);

    let sx = 0;
    let sy = 0;
    if (this.shake > 0) {
      sx = (Math.random() - 0.5) * this.shake;
      sy = (Math.random() - 0.5) * this.shake;
      this.shake = Math.max(0, this.shake - dt * 30);
    }
    c.setTransform(1, 0, 0, 1, 0, 0);

    // backgrounds (the old place underneath, the new one fading in)
    const drawPlace = (b: number, a: number) => {
      if (a <= 0) return;
      c.globalAlpha = a;
      this.drawSky(c, b, vw, now, camX);
      this.drawLayers(c, b, camX, sx, sy);
      c.globalAlpha = 1;
    };
    if (this.blend < 1) drawPlace(this.biomeFrom, 1);
    drawPlace(this.biomeTo, this.blend < 1 ? easeInOut(this.blend) : 1);

    // world space from here
    c.setTransform(s, 0, 0, s, sx * s, sy * s);
    c.save();
    c.translate(-camX, 0);

    // fireflies (behind the gates a little)
    for (const f of game.flies) {
      if (f.x < camX - 40 || f.x > camX + vw + 40) continue;
      if (f.taken) continue;
      const fy = f.y + Math.sin(t * 3 + f.phase) * 6;
      const pulse = 0.75 + Math.sin(now * 6 + f.phase) * 0.25;
      glowDot(c, f.x, fy, 18 * pulse, "255,236,140", 0.55);
      c.fillStyle = "#fffbe0";
      c.beginPath();
      c.arc(f.x, fy, 3.2, 0, TAU);
      c.fill();
      // tiny wings
      c.fillStyle = "rgba(255,255,255,0.45)";
      const w = Math.sin(now * 40 + f.phase) * 2;
      c.beginPath();
      c.ellipse(f.x - 3, fy - 3, 3, 1.4 + w * 0.3, -0.5, 0, TAU);
      c.ellipse(f.x + 3, fy - 3, 3, 1.4 - w * 0.3, 0.5, 0, TAU);
      c.fill();
    }

    // gates
    for (const g of game.gates) {
      if (g.x > camX + vw + 40 || g.x + GATE_W < camX - 40) continue;
      const center = game.gapCenter(g);
      drawGate(c, g, center - g.gap / 2, center + g.gap / 2, t, now);
    }

    // the bat's shadow on the ground
    const hgt = Math.max(0, GROUND - batY);
    c.fillStyle = `rgba(0,0,0,${Math.max(0, 0.32 - hgt / 1400)})`;
    c.beginPath();
    c.ellipse(batX, GROUND + 3, Math.max(6, 22 - hgt / 30), 4, 0, 0, TAU);
    c.fill();

    // the bat
    const tilt = game.ptilt + (game.tilt - game.ptilt) * alpha;
    drawBat(c, batX, batY, tilt, game.flapT, now, game.state === "dead", game.spin);
    if (game.state === "dead" && game.landed) dizzyStars(c, batX, batY - 30, now);

    // particles (world)
    this.drawParticles(c, dt);
    c.restore();

    // foreground fog + ambient (screen space in world units)
    this.drawAmbient(c, vw, dt, now, camX);

    // HUD
    c.setTransform(s, 0, 0, s, 0, 0);
    if (game.state !== "ready") this.drawHud(c, game, vw, dt, en);
    this.drawBanner(c, vw, dt);

    c.setTransform(1, 0, 0, 1, 0, 0);
    if (this.flash > 0) {
      c.fillStyle = `rgba(255,255,255,${this.flash * 0.35})`;
      c.fillRect(0, 0, this.canvas.width, this.canvas.height);
      this.flash = Math.max(0, this.flash - dt * 6);
    }
    if (this.vignette) c.drawImage(this.vignette, 0, 0);
  }

  private drawSky(c: CanvasRenderingContext2D, b: number, vw: number, now: number, camX: number) {
    const p = PAL[b]!;
    const s = this.s;
    c.setTransform(s, 0, 0, s, 0, 0);
    const g = c.createLinearGradient(0, 0, 0, GROUND);
    g.addColorStop(0, p.sky[0]);
    g.addColorStop(0.45, p.sky[1]);
    g.addColorStop(0.78, p.sky[2]);
    g.addColorStop(1, p.sky[3]);
    c.fillStyle = g;
    c.fillRect(0, 0, vw + 2, H);

    // milky way (starry sky)
    if (b === 3) {
      if (!this.milky) this.milky = makeMilky(vw, s);
      c.save();
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.drawImage(this.milky, 0, 0);
      c.restore();
    }
    // stars, twinkling, a very slow drift
    const a0 = c.globalAlpha;
    const off = (camX * 0.02) % 1600;
    for (const st of this.stars[b]!) {
      let x = st.x - off;
      if (x < 0) x += 1600;
      if (x > vw) continue;
      const tw = 0.55 + Math.sin(now * 2 + st.tw) * 0.45;
      c.globalAlpha = a0 * tw * (b === 1 ? 0.6 : 1);
      c.fillStyle = "#fff";
      c.fillRect(x, st.y, st.r, st.r);
    }
    c.globalAlpha = a0;

    // aurora over Pirin
    if (b === 2) {
      c.save();
      c.globalCompositeOperation = "lighter";
      for (let k = 0; k < 3; k++) {
        const col = k === 1 ? "160,110,255" : "90,255,190";
        for (let x = -20; x < vw + 20; x += 14) {
          const y = 95 + k * 26 + Math.sin(x * 0.005 + now * 0.35 + k * 1.7) * 34 + Math.sin(x * 0.013 - now * 0.5) * 10;
          const a = (0.07 + Math.sin(x * 0.01 + now * 0.8 + k) * 0.04) * a0;
          const gg = c.createLinearGradient(0, y - 60, 0, y + 20);
          gg.addColorStop(0, `rgba(${col},0)`);
          gg.addColorStop(0.75, `rgba(${col},${a})`);
          gg.addColorStop(1, `rgba(${col},0)`);
          c.fillStyle = gg;
          c.fillRect(x, y - 60, 15, 80);
        }
      }
      c.restore();
    }

    // the moon
    const mx = vw * 0.78;
    const my = b === 3 ? 90 : 110;
    const mr = b === 2 ? 30 : 38;
    const halo = c.createRadialGradient(mx, my, mr * 0.6, mx, my, mr * 4.5);
    halo.addColorStop(0, `rgba(${p.moonGlow},0.35)`);
    halo.addColorStop(1, `rgba(${p.moonGlow},0)`);
    c.fillStyle = halo;
    c.fillRect(mx - mr * 5, my - mr * 5, mr * 10, mr * 10);
    c.fillStyle = p.moon;
    if (b === 3) {
      // a crescent: the moon clipped outside a second circle (no painted "shadow" disc)
      c.save();
      c.beginPath();
      c.rect(mx - mr * 2, my - mr * 2, mr * 4, mr * 4);
      c.arc(mx + mr * 0.42, my - mr * 0.18, mr * 0.92, 0, TAU, true);
      c.clip("evenodd");
      c.beginPath();
      c.arc(mx, my, mr, 0, TAU);
      c.fill();
      c.restore();
    } else {
      c.beginPath();
      c.arc(mx, my, mr, 0, TAU);
      c.fill();
      c.fillStyle = "rgba(0,0,0,0.06)";
      for (const [dx, dy, r] of [
        [-10, -8, 8],
        [12, 6, 6],
        [-4, 14, 5],
        [14, -14, 4],
      ] as const) {
        c.beginPath();
        c.arc(mx + dx, my + dy, r, 0, TAU);
        c.fill();
      }
    }

    // a shooting star now and then (village + starry sky)
    if ((b === 0 || b === 3) && !this.low) {
      if (!this.shooting && Math.random() < 0.002) this.shooting = { x: vw * (0.3 + Math.random() * 0.6), y: 30 + Math.random() * 120, t: 0 };
      const sh = this.shooting;
      if (sh) {
        sh.t += 1 / 60;
        const k = sh.t / 0.8;
        const x = sh.x - k * 260;
        const y = sh.y + k * 110;
        const tail = c.createLinearGradient(x, y, x + 70, y - 30);
        tail.addColorStop(0, `rgba(255,255,255,${(1 - k) * a0})`);
        tail.addColorStop(1, "rgba(255,255,255,0)");
        c.strokeStyle = tail;
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(x + 70, y - 30);
        c.stroke();
        if (k >= 1) this.shooting = null;
      }
    }
  }

  private drawLayers(c: CanvasRenderingContext2D, b: number, camX: number, sx: number, sy: number) {
    const l = this.layers(b);
    const s = this.s;
    c.setTransform(1, 0, 0, 1, 0, 0);
    const vwPx = this.canvas.width;
    const put = (cv: HTMLCanvasElement, factor: number, top: number, shakeK: number) => {
      const off = (((camX * factor) % LW) + LW) % LW;
      const y = Math.round((top + sy * shakeK) * s);
      // 1 px overlap so the tiles never show a seam
      for (let x = -off * s + sx * shakeK * s; x < vwPx; x += LW * s) c.drawImage(cv, Math.floor(x), y, cv.width + 1, cv.height);
    };
    put(l.far, 0.1, GROUND - FAR_H + 4, 0.2);
    // mist between far and mid
    c.setTransform(s, 0, 0, s, 0, 0);
    const p = PAL[b]!;
    const mg = c.createLinearGradient(0, GROUND - 200, 0, GROUND);
    mg.addColorStop(0, `rgba(${p.fog},0)`);
    mg.addColorStop(1, `rgba(${p.fog},0.16)`);
    c.fillStyle = mg;
    c.fillRect(0, GROUND - 200, this.viewW + 2, 200);
    c.setTransform(1, 0, 0, 1, 0, 0);
    put(l.mid, 0.28, GROUND - MID_H + 4, 0.5);
    put(l.near, 0.55, GROUND - NEAR_H + 4, 0.8);
    put(l.ground, 1, GROUND - 4, 1);
  }

  private drawParticles(c: CanvasRenderingContext2D, dt: number) {
    const keep: Particle[] = [];
    for (const q of this.particles) {
      q.life += dt;
      if (q.life >= q.max) continue;
      keep.push(q);
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      q.vx *= 1 - dt * 2;
      q.vy *= 1 - dt * 2;
      const k = q.life / q.max;
      const a = 1 - k;
      if (q.kind === "ring") {
        c.strokeStyle = `${q.color}${a})`;
        c.lineWidth = 2;
        c.beginPath();
        c.arc(q.x, q.y, q.size + k * 26, 0, TAU);
        c.stroke();
      } else if (q.kind === "text") {
        c.font = `800 ${q.size}px system-ui, "Segoe UI", sans-serif`;
        c.textAlign = "center";
        c.fillStyle = `${q.color}${a})`;
        c.fillText(q.text ?? "", q.x, q.y);
      } else {
        c.fillStyle = `${q.color}${a})`;
        c.beginPath();
        c.arc(q.x, q.y, q.size * (q.kind === "dust" ? 1 + k : 1 - k * 0.5), 0, TAU);
        c.fill();
      }
    }
    this.particles = keep.length > 300 ? keep.slice(-300) : keep;
  }

  private drawAmbient(c: CanvasRenderingContext2D, vw: number, dt: number, now: number, camX: number) {
    if (this.low) return;
    const s = this.s;
    c.setTransform(s, 0, 0, s, 0, 0);
    const b = this.biomeTo;
    const kind = PAL[b]!.ambient;
    const a0 = this.blend < 1 ? easeInOut(this.blend) : 1;
    for (const q of this.ambient) {
      if (kind === "snow") {
        q.vy = 30 + q.size * 40;
        q.vx = -20 - q.size * 20 + Math.sin(now + q.ph) * 12;
      } else if (kind === "spores") {
        q.vy = -6 + Math.sin(now * 0.7 + q.ph) * 8;
        q.vx = -12 + Math.cos(now * 0.5 + q.ph) * 10;
      } else {
        q.vy = Math.sin(now * 0.9 + q.ph) * 14;
        q.vx = Math.cos(now * 0.6 + q.ph) * 14;
      }
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      if (q.y > GROUND) q.y = -5;
      if (q.y < -10) q.y = GROUND - 5;
      const x = (((q.x - camX * (0.4 + q.size * 0.6)) % (vw + 40)) + vw + 40) % (vw + 40) - 20;
      if (kind === "snow") {
        c.fillStyle = `rgba(255,255,255,${(0.5 + q.size * 0.4) * a0})`;
        c.beginPath();
        c.arc(x, q.y, 1 + q.size * 1.8, 0, TAU);
        c.fill();
      } else if (kind === "fireflies" || kind === "spores") {
        const blink = kind === "fireflies" ? Math.max(0, Math.sin(now * 1.6 + q.ph * 3)) : 0.6;
        if (blink <= 0.05) continue;
        glowDot(c, x, q.y, 6 + q.size * 6, kind === "fireflies" ? "255,220,120" : "140,255,210", 0.35 * blink * a0);
      } else {
        const tw = Math.max(0, Math.sin(now * 2.5 + q.ph * 5));
        c.fillStyle = `rgba(255,220,255,${tw * 0.8 * a0})`;
        c.fillRect(x, q.y, 1.6, 1.6);
      }
    }
    // low fog drifting over the ground, in front of everything
    const p = PAL[b]!;
    const fg = c.createLinearGradient(0, GROUND - 70, 0, H);
    fg.addColorStop(0, `rgba(${p.fog},0)`);
    fg.addColorStop(1, `rgba(${p.fog},${0.13 + Math.sin(now * 0.4) * 0.03})`);
    c.fillStyle = fg;
    c.fillRect(0, GROUND - 70, vw + 2, H - GROUND + 70);
  }

  private drawHud(c: CanvasRenderingContext2D, game: BatGame, vw: number, dt: number, en: boolean) {
    // the score: big, centred, pops on every gate
    const pop = this.scorePop;
    this.scorePop = Math.max(0, pop - dt * 4);
    const size = 58 * (1 + pop * 0.25);
    c.save();
    c.translate(vw / 2, 74);
    c.font = `900 ${size}px system-ui, "Segoe UI", sans-serif`;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.lineJoin = "round";
    c.lineWidth = 9;
    c.strokeStyle = "rgba(20,10,40,0.75)";
    c.strokeText(String(game.score), 0, 0);
    const g = c.createLinearGradient(0, -size / 2, 0, size / 2);
    g.addColorStop(0, "#ffffff");
    g.addColorStop(1, game.best > 0 && game.score > game.best ? "#ffd56b" : "#e6dcff");
    c.fillStyle = g;
    c.fillText(String(game.score), 0, 0);
    c.restore();
    // fireflies
    c.font = `800 20px system-ui, "Segoe UI", sans-serif`;
    c.textAlign = "left";
    c.textBaseline = "middle";
    glowDot(c, 28, 30, 14, "255,236,140", 0.6);
    c.fillStyle = "#fffbe0";
    c.beginPath();
    c.arc(28, 30, 4, 0, TAU);
    c.fill();
    c.lineWidth = 5;
    c.strokeStyle = "rgba(20,10,40,0.7)";
    c.strokeText(String(game.fireflies), 44, 31);
    c.fillStyle = "#fff6c8";
    c.fillText(String(game.fireflies), 44, 31);
    if (game.best > 0) {
      c.font = `700 14px system-ui, "Segoe UI", sans-serif`;
      c.textAlign = "left";
      c.lineWidth = 4;
      c.strokeStyle = "rgba(20,10,40,0.6)";
      const label = `🏆 ${Math.max(game.best, game.score)}`;
      c.strokeText(label, 18, 60);
      c.fillStyle = "rgba(255,240,200,0.85)";
      c.fillText(label, 18, 60);
    }
  }

  private drawBanner(c: CanvasRenderingContext2D, vw: number, dt: number) {
    const bn = this.banner;
    if (!bn) return;
    bn.t += dt;
    const k = bn.t / 2.6;
    if (k >= 1) {
      this.banner = null;
      return;
    }
    const a = k < 0.15 ? k / 0.15 : k > 0.75 ? (1 - k) / 0.25 : 1;
    const y = 150 - (1 - Math.min(1, k / 0.15)) * 14;
    c.save();
    c.globalAlpha = a;
    c.font = `800 ${bn.gold ? 34 : 30}px Georgia, "Times New Roman", serif`;
    c.textAlign = "center";
    c.textBaseline = "middle";
    const w = c.measureText(bn.text).width;
    c.strokeStyle = bn.gold ? "rgba(255,213,107,0.8)" : "rgba(255,255,255,0.55)";
    c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(vw / 2 - w / 2 - 70, y);
    c.lineTo(vw / 2 - w / 2 - 16, y);
    c.moveTo(vw / 2 + w / 2 + 16, y);
    c.lineTo(vw / 2 + w / 2 + 70, y);
    c.stroke();
    c.lineWidth = 6;
    c.strokeStyle = "rgba(10,5,25,0.6)";
    c.strokeText(bn.text, vw / 2, y);
    c.fillStyle = bn.gold ? "#ffd56b" : "#fff";
    c.fillText(bn.text, vw / 2, y);
    c.restore();
  }
}

function easeInOut(k: number) {
  return k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
}

function glowDot(c: CanvasRenderingContext2D, x: number, y: number, r: number, rgb: string, a: number) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${rgb},${a})`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  c.fillStyle = g;
  c.fillRect(x - r, y - r, r * 2, r * 2);
}

function makeMilky(vw: number, s: number) {
  const cv = canvasOf((vw + 2) * s, GROUND * s);
  const c = cv.getContext("2d")!;
  c.scale(s, s);
  const r = rng(77);
  c.save();
  c.translate(vw * 0.5, 200);
  c.rotate(-0.35);
  const g = c.createLinearGradient(0, -90, 0, 90);
  g.addColorStop(0, "rgba(200,170,255,0)");
  g.addColorStop(0.5, "rgba(220,190,255,0.16)");
  g.addColorStop(1, "rgba(200,170,255,0)");
  c.fillStyle = g;
  c.fillRect(-vw, -90, vw * 2, 180);
  for (let i = 0; i < 700; i++) {
    const x = (r() - 0.5) * vw * 2;
    const y = (r() + r() + r() - 1.5) * 60;
    c.fillStyle = `rgba(255,240,255,${0.15 + r() * 0.5})`;
    c.fillRect(x, y, r() < 0.1 ? 1.4 : 0.8, r() < 0.1 ? 1.4 : 0.8);
  }
  // darker dust lane
  c.fillStyle = "rgba(10,0,25,0.18)";
  for (let i = 0; i < 40; i++) {
    c.beginPath();
    c.ellipse((r() - 0.5) * vw * 2, (r() - 0.5) * 20, 30 + r() * 60, 6 + r() * 8, 0, 0, TAU);
    c.fill();
  }
  c.restore();
  return cv;
}

/* ───────────── gates ───────────── */

function drawGate(c: CanvasRenderingContext2D, g: Gate, top: number, bot: number, t: number, now: number) {
  const x = g.x;
  const w = GATE_W;
  const r = rng(g.seed);
  if (g.biome === 0) {
    // bottom: a brick chimney with a cap and a wisp of smoke
    columnFill(c, x, bot + 12, w, GROUND - bot - 12, ["#6b3024", "#b9654c", "#6a2e22"]);
    c.strokeStyle = "rgba(40,10,5,0.35)";
    c.lineWidth = 1.2;
    for (let y = bot + 24, row = 0; y < GROUND; y += 12, row++) {
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + w, y);
      for (let bx = x + (row % 2 ? 12 : 0); bx < x + w; bx += 24) {
        c.moveTo(bx, y);
        c.lineTo(bx, y + 12);
      }
      c.stroke();
    }
    capFill(c, x - 6, bot, w + 12, 14, ["#3f2520", "#7a4436"]);
    c.fillStyle = "rgba(20,10,10,0.6)";
    c.fillRect(x + 8, bot + 2, w - 16, 4);
    for (let k = 0; k < 3; k++) {
      const ph = (now * 0.35 + k / 3 + r()) % 1;
      c.fillStyle = `rgba(220,215,235,${0.16 * (1 - ph)})`;
      c.beginPath();
      c.arc(x + w / 2 + Math.sin(ph * 6 + k) * 8, bot - 4 - ph * 38, 6 + ph * 12, 0, TAU);
      c.fill();
    }
    // top: a dark wooden beam with iron bands and a lantern
    columnFill(c, x, -20, w, top - 14 + 20, ["#2e1f15", "#6f4d31", "#2c1d13"]);
    c.strokeStyle = "rgba(0,0,0,0.35)";
    c.lineWidth = 1.5;
    for (let px = x + 18; px < x + w; px += 18) {
      c.beginPath();
      c.moveTo(px, -20);
      c.lineTo(px, top - 14);
      c.stroke();
    }
    c.fillStyle = "#3b3b46";
    for (let y = top - 80; y > -20; y -= 90) c.fillRect(x, y, w, 6);
    capFill(c, x - 6, top - 14, w + 12, 14, ["#7a5436", "#3a281a"]);
    const lx = x + w / 2;
    const ly = top - 34;
    const sw = Math.sin(now * 1.6 + g.seed) * 0.12;
    c.save();
    c.translate(lx, ly - 10);
    c.rotate(sw);
    glowDot(c, 0, 12, 34, "255,200,110", 0.45);
    c.fillStyle = "#2a2a30";
    c.fillRect(-1, -6, 2, 8);
    c.fillStyle = "#ffcf6b";
    c.beginPath();
    c.roundRect(-6, 2, 12, 16, 3);
    c.fill();
    c.strokeStyle = "#2a2a30";
    c.lineWidth = 1.5;
    c.stroke();
    c.restore();
  } else if (g.biome === 1) {
    // bottom: a gnarled dead trunk with a broken top and glowing mushrooms
    columnFill(c, x, bot + 10, w, GROUND - bot - 10, ["#25211b", "#5b5246", "#221e18"]);
    c.strokeStyle = "rgba(0,0,0,0.35)";
    c.lineWidth = 2;
    for (let k = 0; k < 5; k++) {
      const bx = x + 8 + k * 14 + r() * 4;
      c.beginPath();
      c.moveTo(bx, bot + 14);
      for (let y = bot + 14; y < GROUND; y += 20) c.lineTo(bx + Math.sin(y * 0.05 + k) * 3, y);
      c.stroke();
    }
    c.fillStyle = "#3a3229";
    c.beginPath();
    c.moveTo(x, bot + 14);
    for (let k = 0; k <= 6; k++) c.lineTo(x + (k * w) / 6, bot + (k % 2 ? 0 : 12) + r() * 4);
    c.lineTo(x + w, bot + 14);
    c.closePath();
    c.fill();
    c.fillStyle = "rgba(80,140,70,0.45)"; // moss
    c.beginPath();
    c.ellipse(x + w * 0.3, bot + 50 + r() * 40, 14, 6, 0.3, 0, TAU);
    c.fill();
    for (let k = 0; k < 3; k++) {
      const mx = x + (k === 1 ? w + 2 : -2);
      const my = bot + 40 + k * 26 + r() * 10;
      const pulse = 0.7 + Math.sin(now * 2 + k + g.seed) * 0.3;
      glowDot(c, mx, my, 18, "125,255,212", 0.4 * pulse);
      c.fillStyle = "#9dffe0";
      c.beginPath();
      c.ellipse(mx, my, 7, 4, k === 1 ? 0.3 : -0.3, Math.PI, 0);
      c.fill();
    }
    // top: hanging roots and vines
    columnFill(c, x, -20, w, top - 10 + 20, ["#1f1a14", "#43392c", "#1c1712"]);
    c.strokeStyle = "#2f2820";
    c.lineCap = "round";
    for (let k = 0; k < 6; k++) {
      const rx = x + 6 + k * 12;
      const len = 6 + r() * 10;
      c.lineWidth = 4 - k * 0.3;
      c.beginPath();
      c.moveTo(rx, top - 12);
      c.quadraticCurveTo(rx + 3, top - 12 + len * 0.5, rx - 1, top - 12 + len * 0.6);
      c.stroke();
    }
    c.strokeStyle = "rgba(90,150,80,0.7)";
    c.lineWidth = 2;
    for (const vx of [x + 4, x + w - 4]) {
      c.beginPath();
      c.moveTo(vx, -20);
      for (let y = -20; y < top - 14; y += 16) c.lineTo(vx + Math.sin(y * 0.1 + vx) * 4, y);
      c.stroke();
    }
  } else if (g.biome === 2) {
    // ice pillars: bottom with a snow cap, top ending in icicles
    const ice = ["rgba(70,150,200,0.95)", "rgba(215,244,255,0.97)", "rgba(60,130,185,0.95)"] as [string, string, string];
    columnFill(c, x, bot + 8, w, GROUND - bot - 8, ice);
    columnFill(c, x, -20, w, top - 8 + 20, ice);
    c.strokeStyle = "rgba(255,255,255,0.55)";
    c.lineWidth = 1.5;
    for (let k = 0; k < 4; k++) {
      const yy = bot + 30 + k * 70 + r() * 20;
      c.beginPath();
      c.moveTo(x + 6, yy);
      c.lineTo(x + w * 0.5, yy + 18);
      c.lineTo(x + w - 8, yy + 4);
      c.stroke();
      const yt = top - 40 - k * 80 - r() * 20;
      c.beginPath();
      c.moveTo(x + 8, yt);
      c.lineTo(x + w * 0.55, yt - 16);
      c.stroke();
    }
    // snow cap
    c.fillStyle = "#f5fbff";
    c.beginPath();
    c.roundRect(x - 5, bot, w + 10, 14, 7);
    c.fill();
    for (let k = 0; k < 4; k++) {
      c.beginPath();
      c.ellipse(x + 8 + k * 19, bot + 13, 4, 5 + r() * 5, 0, 0, TAU);
      c.fill();
    }
    // icicles hanging from the top pillar
    c.fillStyle = "rgba(220,246,255,0.95)";
    c.beginPath();
    c.moveTo(x, top - 10);
    for (let k = 0; k < 6; k++) {
      const ix = x + (k * w) / 6;
      c.lineTo(ix + w / 12, top - 1 - (k % 2) * 4);
      c.lineTo(ix + w / 6, top - 10);
    }
    c.closePath();
    c.fill();
    c.fillStyle = "rgba(255,255,255,0.85)";
    c.fillRect(x, top - 12, w, 4);
    // a cold glow on the edges
    c.save();
    c.globalCompositeOperation = "lighter";
    glowDot(c, x + w / 2, bot + 6, 40, "180,235,255", 0.18);
    glowDot(c, x + w / 2, top - 6, 40, "180,235,255", 0.18);
    c.restore();
  } else {
    // old rune stones with a capital, the runes glow and breathe
    const stone = ["#2f2840", "#6c5f88", "#2b2439"] as [string, string, string];
    columnFill(c, x, bot + 14, w, GROUND - bot - 14, stone);
    columnFill(c, x, -20, w, top - 14 + 20, stone);
    c.strokeStyle = "rgba(10,5,20,0.4)";
    c.lineWidth = 1.5;
    for (let y = bot + 60; y < GROUND; y += 46) {
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + w, y);
      c.stroke();
    }
    for (let y = top - 60; y > -20; y -= 46) {
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + w, y);
      c.stroke();
    }
    capFill(c, x - 7, bot, w + 14, 16, ["#4b4063", "#2a2238"]);
    capFill(c, x - 7, top - 16, w + 14, 16, ["#2a2238", "#4b4063"]);
    const pulse = 0.6 + Math.sin(now * 1.5 + g.seed) * 0.4;
    for (const ry of [bot + 46, top - 50]) {
      c.save();
      c.globalCompositeOperation = "lighter";
      glowDot(c, x + w / 2, ry, 30, "200,140,255", 0.35 * pulse);
      c.restore();
      c.strokeStyle = `rgba(220,170,255,${0.5 + pulse * 0.5})`;
      c.lineWidth = 2.2;
      c.lineCap = "round";
      const k = r();
      c.beginPath();
      c.moveTo(x + w / 2, ry - 12);
      c.lineTo(x + w / 2, ry + 12);
      if (k < 0.33) {
        c.moveTo(x + w / 2, ry - 4);
        c.lineTo(x + w / 2 + 8, ry - 12);
        c.moveTo(x + w / 2, ry + 2);
        c.lineTo(x + w / 2 - 8, ry - 6);
      } else if (k < 0.66) {
        c.moveTo(x + w / 2 - 8, ry - 8);
        c.lineTo(x + w / 2 + 8, ry + 8);
      } else {
        c.moveTo(x + w / 2, ry - 12);
        c.lineTo(x + w / 2 + 8, ry - 4);
        c.lineTo(x + w / 2, ry + 4);
      }
      c.stroke();
    }
  }
  // a gentle moving gate hint: two little arrows on the side
  if (g.move) {
    c.fillStyle = "rgba(255,255,255,0.25)";
    const ay = (top + bot) / 2;
    for (const d of [-1, 1]) {
      c.beginPath();
      c.moveTo(x + w + 10, ay + d * (g.gap / 2 - 10));
      c.lineTo(x + w + 16, ay + d * (g.gap / 2 - 18));
      c.lineTo(x + w + 4, ay + d * (g.gap / 2 - 18));
      c.closePath();
      c.fill();
    }
  }
  // where a friend (or you) stopped last time
  if (g.marker) {
    const mx = x + w / 2;
    const my = bot - 20;
    c.font = `800 13px system-ui, "Segoe UI", sans-serif`;
    c.textAlign = "center";
    c.textBaseline = "middle";
    const label = `${g.marker.mine ? "🏆 " : "🦇 "}${g.marker.label}`;
    const tw = c.measureText(label).width + 16;
    c.fillStyle = g.marker.mine ? "rgba(255,200,80,0.85)" : "rgba(255,255,255,0.75)";
    c.beginPath();
    c.roundRect(mx - tw / 2, my - 10, tw, 20, 10);
    c.fill();
    c.fillStyle = "#1c1030";
    c.fillText(label, mx, my + 1);
  }
}

function columnFill(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, cols: [string, string, string]) {
  if (h <= 0) return;
  const g = c.createLinearGradient(x, 0, x + w, 0);
  g.addColorStop(0, cols[0]);
  g.addColorStop(0.35, cols[1]);
  g.addColorStop(1, cols[2]);
  c.fillStyle = g;
  c.fillRect(x, y, w, h);
  // rim light from the moon (right side)
  c.fillStyle = "rgba(255,255,255,0.08)";
  c.fillRect(x + w - 5, y, 3, h);
  c.fillStyle = "rgba(0,0,0,0.25)";
  c.fillRect(x, y, 4, h);
}

function capFill(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, cols: [string, string]) {
  const g = c.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, cols[0]);
  g.addColorStop(1, cols[1]);
  c.fillStyle = g;
  c.beginPath();
  c.roundRect(x, y, w, h, 4);
  c.fill();
  c.fillStyle = "rgba(255,255,255,0.12)";
  c.fillRect(x + 3, y + 1, w - 6, 2);
}

/* ───────────── the bat ───────────── */

/** Wing angle (radians, + = up) from the time since the last beat: a quick downstroke, a slower lift. */
function wingAngle(flapT: number, now: number, dead: boolean) {
  if (dead) return 0.9 + Math.sin(now * 20) * 0.1;
  if (flapT < 0.09) return 0.95 - (flapT / 0.09) * 1.75; // down
  if (flapT < 0.32) return -0.8 + ((flapT - 0.09) / 0.23) * 1.25; // back up
  return 0.45 + Math.sin(now * 7) * 0.12; // gliding, wings a bit up
}

export function drawBat(c: CanvasRenderingContext2D, x: number, y: number, tilt: number, flapT: number, now: number, dead: boolean, spin: number, scale = 1) {
  const squash = Math.max(0, 1 - flapT / 0.14);
  c.save();
  c.translate(x, y);
  c.rotate(dead ? tilt + Math.sin(spin) * 0.3 : tilt * 0.55);
  c.scale(scale * (1 + squash * 0.1), scale * (1 - squash * 0.09));

  // a soft light around it, so it never gets lost on a dark sky
  const halo = c.createRadialGradient(0, 0, 8, 0, 0, 46);
  halo.addColorStop(0, "rgba(200,170,255,0.28)");
  halo.addColorStop(1, "rgba(200,170,255,0)");
  c.fillStyle = halo;
  c.fillRect(-46, -46, 92, 92);

  const a = wingAngle(flapT, now, dead);
  wing(c, a, 1);
  wing(c, a, -1);

  // ears
  for (const d of [-1, 1]) {
    c.fillStyle = "#8d6fd0";
    c.strokeStyle = "#2b1b4d";
    c.lineWidth = 1.6;
    c.beginPath();
    c.moveTo(d * 4, -13);
    c.quadraticCurveTo(d * 9, -34, d * 15, -30);
    c.quadraticCurveTo(d * 16, -18, d * 13, -9);
    c.closePath();
    c.fill();
    c.stroke();
    c.fillStyle = "#f3a6cf";
    c.beginPath();
    c.moveTo(d * 7, -14);
    c.quadraticCurveTo(d * 10, -27, d * 13.5, -26);
    c.quadraticCurveTo(d * 13.5, -18, d * 11.5, -12);
    c.closePath();
    c.fill();
  }

  // the round fuzzy body
  const bg = c.createRadialGradient(-6, -8, 2, 0, 0, 22);
  bg.addColorStop(0, "#c9b2ff");
  bg.addColorStop(0.6, "#9a7ce0");
  bg.addColorStop(1, "#6d50b0");
  c.fillStyle = bg;
  c.strokeStyle = "#2b1b4d";
  c.lineWidth = 1.8;
  c.beginPath();
  const n = 16;
  for (let i = 0; i <= n; i++) {
    const ang = (i / n) * TAU;
    const rr = 17.5 + (i % 2 ? 1.2 : -0.4);
    const px = Math.cos(ang) * rr;
    const py = Math.sin(ang) * rr * 0.96;
    if (i === 0) c.moveTo(px, py);
    else c.lineTo(px, py);
  }
  c.closePath();
  c.fill();
  c.stroke();
  // fluffy belly
  c.fillStyle = "rgba(240,228,255,0.75)";
  c.beginPath();
  c.ellipse(0, 7.5, 9.5, 7.5, 0, 0, TAU);
  c.fill();
  c.strokeStyle = "rgba(160,130,210,0.6)";
  c.lineWidth = 1;
  for (const [fx, fy] of [
    [-4, 4],
    [0, 3],
    [4, 4],
  ] as const) {
    c.beginPath();
    c.moveTo(fx - 1.5, fy + 2);
    c.lineTo(fx, fy);
    c.lineTo(fx + 1.5, fy + 2);
    c.stroke();
  }
  // moon rim light
  c.strokeStyle = "rgba(255,248,230,0.55)";
  c.lineWidth = 1.6;
  c.beginPath();
  c.arc(0, 0, 16, -1.3, 0.2);
  c.stroke();

  // face
  if (dead) {
    c.strokeStyle = "#1a1030";
    c.lineWidth = 2.2;
    c.lineCap = "round";
    for (const d of [-1, 1]) {
      c.beginPath();
      c.moveTo(d * 6.5 - 3, -6);
      c.lineTo(d * 6.5 + 3, 0);
      c.moveTo(d * 6.5 + 3, -6);
      c.lineTo(d * 6.5 - 3, 0);
      c.stroke();
    }
    c.fillStyle = "#1a1030";
    c.beginPath();
    c.ellipse(0, 6, 2.6, 3, 0, 0, TAU);
    c.fill();
  } else {
    const blink = (now % 3.7) < 0.12;
    for (const d of [-1, 1]) {
      if (blink) {
        c.strokeStyle = "#1a1030";
        c.lineWidth = 2;
        c.beginPath();
        c.arc(d * 6.5, -3, 4.5, 0.2, Math.PI - 0.2);
        c.stroke();
        continue;
      }
      c.fillStyle = "#1a1030";
      c.beginPath();
      c.ellipse(d * 6.5, -3, 5, 5.6, 0, 0, TAU);
      c.fill();
      const eg = c.createRadialGradient(d * 6.5, 0, 0, d * 6.5, -1, 5);
      eg.addColorStop(0, "rgba(140,90,255,0.6)");
      eg.addColorStop(1, "rgba(140,90,255,0)");
      c.fillStyle = eg;
      c.beginPath();
      c.ellipse(d * 6.5, -3, 5, 5.6, 0, 0, TAU);
      c.fill();
      c.fillStyle = "#fff";
      c.beginPath();
      c.arc(d * 6.5 + 1.6, -5, 1.9, 0, TAU);
      c.fill();
      c.beginPath();
      c.arc(d * 6.5 - 1.6, -0.8, 0.9, 0, TAU);
      c.fill();
    }
    // cheeks
    c.fillStyle = "rgba(255,130,180,0.55)";
    for (const d of [-1, 1]) {
      c.beginPath();
      c.ellipse(d * 11.5, 3.5, 3.2, 2, 0, 0, TAU);
      c.fill();
    }
    // smile + two little fangs
    c.strokeStyle = "#1a1030";
    c.lineWidth = 1.4;
    c.lineCap = "round";
    c.beginPath();
    c.moveTo(-3.6, 3.2);
    c.quadraticCurveTo(-1.8, 5.2, 0, 3.6);
    c.quadraticCurveTo(1.8, 5.2, 3.6, 3.2);
    c.stroke();
    c.fillStyle = "#fff";
    c.beginPath();
    c.moveTo(-2.6, 4.2);
    c.lineTo(-1.9, 6.4);
    c.lineTo(-1.2, 4.4);
    c.moveTo(1.2, 4.4);
    c.lineTo(1.9, 6.4);
    c.lineTo(2.6, 4.2);
    c.fill();
  }
  // tiny feet
  c.fillStyle = "#3a2768";
  for (const d of [-1, 1]) {
    c.beginPath();
    c.ellipse(d * 5, 17, 2.6, 1.8, 0, 0, TAU);
    c.fill();
  }
  c.restore();
}

function wing(c: CanvasRenderingContext2D, angle: number, d: number) {
  c.save();
  c.translate(d * 12, -1);
  c.scale(d, 1);
  c.rotate(-angle);
  // membrane: from the shoulder out to three finger tips, scalloped edge
  const g = c.createLinearGradient(0, 0, 40, 0);
  g.addColorStop(0, "#7a5bc4");
  g.addColorStop(1, "#4d3590");
  c.fillStyle = g;
  c.strokeStyle = "#2b1b4d";
  c.lineWidth = 1.6;
  c.lineJoin = "round";
  c.beginPath();
  c.moveTo(0, -4);
  c.quadraticCurveTo(16, -16, 36, -12); // top edge to the first tip
  c.quadraticCurveTo(30, -3, 33, 4); // scallop
  c.quadraticCurveTo(24, 3, 24, 12); // scallop to the 2nd
  c.quadraticCurveTo(15, 7, 10, 14); // to the 3rd
  c.quadraticCurveTo(5, 6, 0, 8);
  c.closePath();
  c.fill();
  c.stroke();
  // finger bones
  c.strokeStyle = "rgba(43,27,77,0.8)";
  c.lineWidth = 1.2;
  c.beginPath();
  c.moveTo(2, -2);
  c.lineTo(33, 4);
  c.moveTo(2, -1);
  c.lineTo(24, 12);
  c.moveTo(2, 0);
  c.lineTo(10, 14);
  c.stroke();
  // a little claw on the top
  c.fillStyle = "#2b1b4d";
  c.beginPath();
  c.moveTo(36, -12);
  c.lineTo(40, -15);
  c.lineTo(37, -10);
  c.fill();
  // soft highlight
  c.strokeStyle = "rgba(220,200,255,0.35)";
  c.lineWidth = 1.2;
  c.beginPath();
  c.moveTo(4, -6);
  c.quadraticCurveTo(16, -14, 32, -11);
  c.stroke();
  c.restore();
}

function dizzyStars(c: CanvasRenderingContext2D, x: number, y: number, now: number) {
  for (let k = 0; k < 3; k++) {
    const a = now * 3 + (k * TAU) / 3;
    const sx = x + Math.cos(a) * 18;
    const sy = y + Math.sin(a) * 6;
    c.fillStyle = "#ffe27a";
    c.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 2.2 : 5;
      const aa = (i / 10) * TAU - Math.PI / 2;
      c.lineTo(sx + Math.cos(aa) * r, sy + Math.sin(aa) * r);
    }
    c.closePath();
    c.fill();
  }
}

export { BAT_R };
