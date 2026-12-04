import type { BatSkinId } from "@discord-clone/shared";
import { drawFlyer } from "./flyers";
import { botForest, botIce, botStone, botVillage } from "./gateBottoms";
import { topForest, topIce, topStone, topVillage } from "./gateTops";
import { BAT_R, GOLD_SLOW_S, SHIELD_EVERY, BIOME_NAMES, BIOME_NAMES_EN, GATE_W, GROUND, H, biomeOf, rng, type BatGame, type Gate } from "./engine";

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
    // 2026-12-04: Коледен Пирин — the old icy colours were too bright and contrasty; now a deep snowy night
    sky: ["#04081a", "#0b1733", "#182c4b", "#2e4462"],
    moon: "#c3cddb",
    moonGlow: "150,170,200",
    far: "#33465f",
    farTop: "#4a5e7a",
    mid: "#1c2c45",
    near: "#0f1a2e",
    groundTop: "#8495ac",
    ground: "#3a4a60",
    fog: "120,140,170",
    glow: "#ffc96e",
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
/** room above the ground line for the grass (it used to be cut off at the layer's top edge = "dashes") */
const GRASS_UP = 34;

/** a #rrggbb colour made lighter (k > 0) or darker (k < 0) */
function shade(hex: string, k: number) {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v: number) => Math.round(k >= 0 ? v + (255 - v) * k : v * (1 + k));
  return `rgb(${ch((n >> 16) & 255)},${ch((n >> 8) & 255)},${ch(n & 255)})`;
}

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
        c.fillStyle = "rgba(140,158,184,0.55)";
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
      // a snowy hamlet: log cabins with warm windows, firs, some of them dressed in lights
      for (let i = 0; i < 6; i++) {
        const x = 90 + i * 245 + r() * 70;
        const k = 0.8 + r() * 0.45;
        wrapDraw(x, 40, (xx) => cabin(c, xx, f(xx) + 6, k, p));
      }
      for (let i = 0; i < 34; i++) {
        const x = r() * LW;
        const h = 30 + r() * 34;
        const lit = r() < 0.3;
        const seed = Math.floor(r() * 1e6);
        wrapDraw(x, 16, (xx) => {
          pine(c, xx, f(xx) + 8, h, p.mid, true);
          if (lit) xmasLights(c, xx, f(xx) + 8, h, seed);
        });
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
      else if (b === 2) {
        if (i % 4 === 1) {
          const k = 0.8 + r() * 0.4;
          const seed = Math.floor(r() * 1e6);
          wrapDraw(x, 30, (xx) => snowman(c, xx, f(xx) + 6, k, seed));
        } else wrapDraw(x, 20, (xx) => pine(c, xx, f(xx) + 8, 46 + r() * 40, p.near, true));
      }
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

  // GROUND strip (scrolls with the gates). The surface line is GRASS_UP below the layer's top, so the grass
  // has room to grow (2026-12-03: it was cut off at the top edge and looked like a row of dashes).
  const ground = layer(GROUND_H + GRASS_UP, (c) => {
    const y0 = GRASS_UP + 6;
    const g = c.createLinearGradient(0, y0 - 2, 0, y0 + GROUND_H);
    g.addColorStop(0, p.groundTop);
    g.addColorStop(0.16, p.ground);
    g.addColorStop(1, p.ground);
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(0, y0 + 2);
    for (let x = 0; x <= LW; x += 30) c.lineTo(x, y0 + Math.sin((x / LW) * TAU * 9) * 1.5);
    c.lineTo(LW, y0 + GROUND_H);
    c.lineTo(0, y0 + GROUND_H);
    c.closePath();
    c.fill();
    const rr = rng(90 + b);
    if (b === 2) {
      // snow: soft drifts with blue shadows, sparkles, a few dry stalks and stones poking out
      for (let x = -20; x < LW + 20; x += 22) {
        const w = 22 + rr() * 16;
        const h = 6 + rr() * 6;
        c.fillStyle = "rgba(30,45,70,0.45)";
        c.beginPath();
        c.ellipse(x + 3, y0 + 4, w, h, 0, Math.PI, 0);
        c.fill();
        c.fillStyle = p.groundTop;
        c.beginPath();
        c.ellipse(x, y0 + 3, w, h, 0, Math.PI, 0);
        c.fill();
      }
      c.strokeStyle = "rgba(90,70,50,0.7)";
      c.lineWidth = 1.2;
      for (let i = 0; i < 40; i++) {
        const x = rr() * LW;
        const h = 6 + rr() * 12;
        c.beginPath();
        c.moveTo(x, y0 - 2);
        c.quadraticCurveTo(x + 2, y0 - h * 0.6, x + (rr() - 0.5) * 6, y0 - h);
        c.stroke();
      }
      for (let i = 0; i < 120; i++) {
        c.fillStyle = `rgba(220,232,250,${0.12 + rr() * 0.3})`;
        c.fillRect(rr() * LW, y0 - 6 + rr() * 34, 1.5, 1.5);
      }
    } else {
      // soil: pebbles, roots
      for (let i = 0; i < 90; i++) {
        c.fillStyle = `rgba(0,0,0,${0.12 + rr() * 0.12})`;
        c.beginPath();
        c.ellipse(rr() * LW, y0 + 10 + rr() * 34, 2 + rr() * 4, 1 + rr() * 2, 0, 0, TAU);
        c.fill();
      }
      for (let i = 0; i < 40; i++) {
        c.fillStyle = "rgba(255,255,255,0.05)";
        c.beginPath();
        c.ellipse(rr() * LW, y0 + 12 + rr() * 30, 1.5 + rr() * 2, 1, 0, 0, TAU);
        c.fill();
      }
      // grass in three rows: dark at the back, the place's green in front, a few light tips on top.
      // Each blade is a filled, tapering, bending leaf, in clumps of different heights.
      const back = shade(p.groundTop, -0.45);
      const mid = p.groundTop;
      const light = shade(p.groundTop, 0.35);
      const blade = (x: number, base: number, h: number, bend: number, wd: number, col: string) => {
        c.fillStyle = col;
        c.beginPath();
        c.moveTo(x - wd, base);
        c.quadraticCurveTo(x - wd * 0.3 + bend * 0.4, base - h * 0.55, x + bend, base - h);
        c.quadraticCurveTo(x + wd * 0.3 + bend * 0.4, base - h * 0.5, x + wd, base);
        c.closePath();
        c.fill();
      };
      const row = (col: string, dens: number, minH: number, maxH: number, baseY: number) => {
        let x = -6;
        while (x < LW + 6) {
          const clump = rr() < 0.18;
          const n = clump ? 4 + Math.floor(rr() * 4) : 1;
          for (let k = 0; k < n; k++) {
            const h = (minH + rr() * (maxH - minH)) * (clump ? 1.35 : 1);
            const bend = (rr() - 0.5) * h * 0.7;
            const xx = x + (k - n / 2) * 2.2;
            for (const w of [xx, xx - LW, xx + LW]) if (w > -20 && w < LW + 20) blade(w, baseY, h, bend, 1.4 + rr() * 1.4, col);
          }
          x += dens * (0.6 + rr() * 0.8);
        }
      };
      row(back, 5, 9, 20, y0 + 2);
      row(mid, 4, 6, 16, y0 + 4);
      row(light, 14, 4, 10, y0 + 5);
      // flowers / mushrooms by the place
      for (let i = 0; i < (b === 0 ? 34 : 22); i++) {
        const x = rr() * LW;
        const h = 8 + rr() * 12;
        if (b === 0) {
          // small field flowers: white daisies and yellow buttercups
          c.strokeStyle = back;
          c.lineWidth = 1;
          c.beginPath();
          c.moveTo(x, y0 + 3);
          c.lineTo(x + 1, y0 - h);
          c.stroke();
          const col = rr() < 0.6 ? "rgba(240,236,255,0.85)" : "rgba(255,214,90,0.85)";
          c.fillStyle = col;
          for (let k = 0; k < 5; k++) {
            const aa = (k / 5) * TAU;
            c.beginPath();
            c.arc(x + 1 + Math.cos(aa) * 2, y0 - h + Math.sin(aa) * 2, 1.4, 0, TAU);
            c.fill();
          }
          c.fillStyle = "#ffcf6b";
          c.beginPath();
          c.arc(x + 1, y0 - h, 1.1, 0, TAU);
          c.fill();
        } else if (b === 1) {
          // pale glowing mushrooms in the grass
          const gl = c.createRadialGradient(x, y0 - 3, 0, x, y0 - 3, 11);
          gl.addColorStop(0, p.glow);
          gl.addColorStop(1, "rgba(0,0,0,0)");
          c.globalAlpha = 0.55;
          c.fillStyle = gl;
          c.fillRect(x - 11, y0 - 14, 22, 22);
          c.globalAlpha = 1;
          c.fillStyle = "#cfe9dc";
          c.fillRect(x - 0.8, y0 - 5, 1.6, 6);
          c.fillStyle = "#9dffe0";
          c.beginPath();
          c.ellipse(x, y0 - 5, 4, 2.6, 0, Math.PI, 0);
          c.fill();
        } else {
          // star flowers: little glowing violet bells
          c.strokeStyle = back;
          c.lineWidth = 1;
          c.beginPath();
          c.moveTo(x, y0 + 3);
          c.quadraticCurveTo(x + 3, y0 - h * 0.6, x + 4, y0 - h);
          c.stroke();
          const gl = c.createRadialGradient(x + 4, y0 - h, 0, x + 4, y0 - h, 8);
          gl.addColorStop(0, p.glow);
          gl.addColorStop(1, "rgba(0,0,0,0)");
          c.globalAlpha = 0.6;
          c.fillStyle = gl;
          c.fillRect(x - 4, y0 - h - 8, 16, 16);
          c.globalAlpha = 1;
          c.fillStyle = "#ecd4ff";
          c.beginPath();
          c.arc(x + 4, y0 - h, 1.8, 0, TAU);
          c.fill();
        }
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

/** Коледен Пирин: a log cabin with a heavy snow roof, warm windows, a wreath on the door and a smoking chimney. */
function cabin(c: CanvasRenderingContext2D, x: number, y: number, k: number, p: Palette) {
  const w = 40 * k;
  const h = 24 * k;
  c.fillStyle = "#2a2a3a";
  c.fillRect(x - w / 2, y - h, w, h + 8);
  // logs
  c.strokeStyle = "rgba(0,0,0,0.25)";
  c.lineWidth = 1;
  for (let yy = y - h + 5 * k; yy < y + 6; yy += 5 * k) {
    c.beginPath();
    c.moveTo(x - w / 2, yy);
    c.lineTo(x + w / 2, yy);
    c.stroke();
  }
  // chimney + roof
  c.fillStyle = "#2a2a3a";
  c.fillRect(x + w * 0.2, y - h - 20 * k, 6 * k, 14 * k);
  c.fillStyle = p.mid;
  c.beginPath();
  c.moveTo(x - w / 2 - 6, y - h);
  c.lineTo(x, y - h - 20 * k);
  c.lineTo(x + w / 2 + 6, y - h);
  c.closePath();
  c.fill();
  // a thick snow blanket on the roof, rounded, hanging over the eaves
  c.fillStyle = "#7d8da4";
  c.beginPath();
  c.moveTo(x - w / 2 - 8, y - h + 2);
  c.quadraticCurveTo(x - w / 4, y - h - 14 * k, x, y - h - 22 * k);
  c.quadraticCurveTo(x + w / 4, y - h - 14 * k, x + w / 2 + 8, y - h + 2);
  c.quadraticCurveTo(x + w / 2 + 2, y - h - 4, x + w / 4, y - h - 6 * k);
  c.quadraticCurveTo(x, y - h - 10 * k, x - w / 4, y - h - 6 * k);
  c.quadraticCurveTo(x - w / 2 - 2, y - h - 4, x - w / 2 - 8, y - h + 2);
  c.fill();
  c.fillStyle = "#6f7f96";
  c.fillRect(x + w * 0.2 - 1, y - h - 22 * k, 6 * k + 2, 3 * k);
  // warm windows with a cross
  c.save();
  c.shadowColor = p.glow;
  c.shadowBlur = 10;
  c.fillStyle = p.glow;
  c.fillRect(x - w * 0.36, y - h * 0.68, 8 * k, 7 * k);
  c.fillRect(x + w * 0.14, y - h * 0.68, 8 * k, 7 * k);
  c.restore();
  c.fillStyle = "#2a2a3a";
  c.fillRect(x - w * 0.36 + 3.5 * k, y - h * 0.68, 1, 7 * k);
  c.fillRect(x + w * 0.14 + 3.5 * k, y - h * 0.68, 1, 7 * k);
  // door with a wreath
  c.fillStyle = "#1a1a26";
  c.fillRect(x - 4 * k, y - 12 * k, 8 * k, 14 * k);
  c.strokeStyle = "#2f6b3e";
  c.lineWidth = 2 * k;
  c.beginPath();
  c.arc(x, y - 7 * k, 2.6 * k, 0, TAU);
  c.stroke();
  c.fillStyle = "#b8343a";
  c.fillRect(x - 1 * k, y - 5 * k, 2 * k, 2 * k);
  // smoke
  c.fillStyle = "rgba(110,125,150,0.18)";
  for (let s = 0; s < 4; s++) {
    c.beginPath();
    c.arc(x + w * 0.2 + 3 * k + s * 5 * k, y - h - 26 * k - s * 9 * k, (3 + s * 1.6) * k, 0, TAU);
    c.fill();
  }
}

/** Little coloured bulbs zig-zagging down a fir (cached into the layer, so they don't blink). */
function xmasLights(c: CanvasRenderingContext2D, x: number, y: number, h: number, seed: number) {
  const r = rng(seed);
  const cols = ["255,90,90", "255,200,90", "110,220,140", "120,170,255"];
  for (let k = 0; k < 9; k++) {
    const t = (k + 0.5) / 9;
    const yy = y - 4 - t * h * 0.95;
    const half = (h / 3) * (1 - t) * 0.85;
    const xx = x + (k % 2 ? half : -half) * (0.4 + r() * 0.5);
    const col = cols[Math.floor(r() * cols.length)]!;
    const g = c.createRadialGradient(xx, yy, 0, xx, yy, 4);
    g.addColorStop(0, `rgba(${col},0.75)`);
    g.addColorStop(1, `rgba(${col},0)`);
    c.fillStyle = g;
    c.fillRect(xx - 4, yy - 4, 8, 8);
    c.fillStyle = `rgba(${col},0.95)`;
    c.fillRect(xx - 0.8, yy - 0.8, 1.6, 1.6);
  }
  // a star on top
  c.fillStyle = "rgba(255,214,120,0.9)";
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rad = i % 2 ? 1.4 : 3.4;
    c.lineTo(x + Math.cos(a) * rad, y - h * 1.0 - 2 + Math.sin(a) * rad);
  }
  c.closePath();
  c.fill();
}

/** A snowman: muted snow (not bright white), coal eyes and buttons, a carrot nose, a scarf, a hat or a pot. */
function snowman(c: CanvasRenderingContext2D, x: number, y: number, k: number, seed: number) {
  const r = rng(seed);
  const snow = (cx: number, cy: number, rad: number) => {
    const g = c.createRadialGradient(cx - rad * 0.35, cy - rad * 0.4, rad * 0.1, cx, cy, rad);
    g.addColorStop(0, "#8f9fb6");
    g.addColorStop(1, "#56677f");
    c.fillStyle = g;
    c.beginPath();
    c.arc(cx, cy, rad, 0, TAU);
    c.fill();
  };
  const r1 = 13 * k;
  const r2 = 9.5 * k;
  const r3 = 7 * k;
  const y1 = y - r1 + 2;
  const y2 = y1 - r1 - r2 + 5 * k;
  const y3 = y2 - r2 - r3 + 4 * k;
  // stick arms
  c.strokeStyle = "#3b2c22";
  c.lineWidth = 1.6;
  c.lineCap = "round";
  const wave = r() < 0.5 ? -1 : 1;
  c.beginPath();
  c.moveTo(x - r2 * 0.8, y2);
  c.lineTo(x - r2 * 2.1, y2 - 6 * k * wave);
  c.moveTo(x - r2 * 1.7, y2 - 4 * k * wave);
  c.lineTo(x - r2 * 2.0, y2 - 9 * k * wave);
  c.moveTo(x + r2 * 0.8, y2);
  c.lineTo(x + r2 * 2.1, y2 + 4 * k);
  c.stroke();
  snow(x, y1, r1);
  snow(x, y2, r2);
  snow(x, y3, r3);
  // buttons + face
  c.fillStyle = "#1a1a22";
  for (let i = 0; i < 3; i++) c.fillRect(x - 1.2, y2 - r2 * 0.5 + i * r2 * 0.45, 2.4, 2.4);
  c.fillRect(x - r3 * 0.42, y3 - r3 * 0.25, 2, 2);
  c.fillRect(x + r3 * 0.22, y3 - r3 * 0.25, 2, 2);
  c.fillStyle = "#d9772e";
  c.beginPath();
  c.moveTo(x - 0.5, y3 + 0.5);
  c.lineTo(x - r3 * 1.2, y3 + 2.4);
  c.lineTo(x - 0.5, y3 + 2.8);
  c.closePath();
  c.fill();
  // scarf
  const scarf = r() < 0.5 ? "#a8323a" : "#2f7a4a";
  c.fillStyle = scarf;
  c.fillRect(x - r3 * 1.05, y3 + r3 * 0.65, r3 * 2.1, 3.2 * k);
  c.fillRect(x + r3 * 0.3, y3 + r3 * 0.65, 3.4 * k, 9 * k);
  // hat: a black top hat or a red knitted cap
  if (r() < 0.55) {
    c.fillStyle = "#15151c";
    c.fillRect(x - r3 * 1.05, y3 - r3 * 0.85, r3 * 2.1, 2.4 * k);
    c.fillRect(x - r3 * 0.7, y3 - r3 * 0.85 - 9 * k, r3 * 1.4, 9 * k);
    c.fillStyle = scarf;
    c.fillRect(x - r3 * 0.7, y3 - r3 * 0.85 - 3 * k, r3 * 1.4, 1.6 * k);
  } else {
    c.fillStyle = "#a8323a";
    c.beginPath();
    c.moveTo(x - r3 * 0.95, y3 - r3 * 0.55);
    c.quadraticCurveTo(x, y3 - r3 * 2.1, x + r3 * 1.1, y3 - r3 * 1.6);
    c.lineTo(x + r3 * 0.95, y3 - r3 * 0.55);
    c.closePath();
    c.fill();
    c.fillStyle = "#8f9fb6";
    c.beginPath();
    c.arc(x + r3 * 1.15, y3 - r3 * 1.6, 2.2 * k, 0, TAU);
    c.fill();
    c.fillRect(x - r3 * 1.0, y3 - r3 * 0.7, r3 * 2.0, 2.2 * k);
  }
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
      c.fillStyle = "rgba(160,178,204,0.45)";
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
  /** ✦ the bought look of the flyer */
  skin: BatSkinId = "rooster";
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
    } else if (ev.type === "firefly" && ev.gold) {
      // ✨ the golden one: a big golden burst, "+10" and the world slows down
      for (const [mx, sz] of [
        [0.5, 8],
        [0.8, 14],
      ] as const)
        this.particles.push({ x: ev.x, y: ev.y, vx: 0, vy: 0, life: 0, max: mx, size: sz, color: "rgba(255,210,90,", kind: "ring" });
      for (let i = 0; i < 26; i++) {
        const a = Math.random() * TAU;
        const v = 80 + Math.random() * 160;
        this.particles.push({ x: ev.x, y: ev.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0, max: 0.9, size: 1.8 + Math.random() * 2, color: "rgba(255,215,90,", kind: "spark" });
      }
      this.particles.push({ x: ev.x, y: ev.y - 16, vx: 0, vy: -36, life: 0, max: 1.1, size: 20, color: "rgba(255,220,110,", kind: "text", text: "+10 ✦" });
      this.banner = { text: en ? "Slow motion!" : "Забавен кадър!", sub: "", t: 0, gold: true };
    } else if (ev.type === "shield") {
      this.particles.push({ x: bx, y: game.y, vx: 0, vy: 0, life: 0, max: 0.6, size: 16, color: "rgba(140,220,255,", kind: "ring" });
      this.particles.push({ x: bx, y: game.y - 34, vx: 0, vy: -30, life: 0, max: 1.1, size: 17, color: "rgba(170,230,255,", kind: "text", text: en ? "🛡️ Shield!" : "🛡️ Щит!" });
    } else if (ev.type === "shieldPop") {
      this.shake = 6;
      this.flash = 0.5;
      for (let i = 0; i < 22; i++) {
        const a = Math.random() * TAU;
        this.particles.push({ x: bx + Math.cos(a) * 26, y: game.y + Math.sin(a) * 26, vx: Math.cos(a) * 170, vy: Math.sin(a) * 170, life: 0, max: 0.6, size: 2 + Math.random() * 2, color: "rgba(160,225,255,", kind: "spark" });
      }
      this.particles.push({ x: bx, y: game.y, vx: 0, vy: 0, life: 0, max: 0.5, size: 22, color: "rgba(160,225,255,", kind: "ring" });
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
      const fy = game.flyY(f, t);
      if (f.gold) {
        goldFly(c, f.x, fy, now, f.phase);
        continue;
      }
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
    {
      const ground = (b: number, a: number) => {
        if (a <= 0) return;
        c.save();
        c.globalAlpha = a;
        this.drawGround(c, b, camX, sx, sy);
        c.restore();
      };
      if (this.blend < 1) ground(this.biomeFrom, 1);
      ground(this.biomeTo, this.blend < 1 ? easeInOut(this.blend) : 1);
    }

    // the bat's shadow on the ground
    const hgt = Math.max(0, GROUND - batY);
    c.fillStyle = `rgba(0,0,0,${Math.max(0, 0.32 - hgt / 1400)})`;
    c.beginPath();
    c.ellipse(batX, GROUND + 3, Math.max(6, 22 - hgt / 30), 4, 0, 0, TAU);
    c.fill();

    // the bat
    const tilt = game.ptilt + (game.tilt - game.ptilt) * alpha;
    // after the shield popped: blink while flying through things
    const blinking = game.safeT > 0 && Math.floor(now * 14) % 2 === 0;
    if (blinking) c.globalAlpha = 0.45;
    drawFlyer(c, batX, batY, tilt, game.flapT, now, game.state === "dead", game.spin, 1, this.skin);
    c.globalAlpha = 1;
    if (game.shield && game.state === "play") shieldBubble(c, batX, batY, now);
    if (game.state === "dead" && game.landed) dizzyStars(c, batX, batY - 30, now);

    // particles (world)
    this.drawParticles(c, dt);
    c.restore();

    // foreground fog + ambient (screen space in world units)
    this.drawAmbient(c, vw, dt, now, camX);

    // ✨ slow motion: a warm golden edge round the screen while it lasts
    if (game.slowT > 0 && game.state === "play") {
      c.setTransform(s, 0, 0, s, 0, 0);
      const k = Math.min(1, game.slowT / 0.6);
      const vg = c.createRadialGradient(vw / 2, H / 2, H * 0.35, vw / 2, H / 2, Math.max(vw, H) * 0.75);
      vg.addColorStop(0, "rgba(255,200,90,0)");
      vg.addColorStop(1, `rgba(255,190,70,${0.28 * k})`);
      c.fillStyle = vg;
      c.fillRect(0, 0, vw, H);
    }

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
          const a = (0.035 + Math.sin(x * 0.01 + now * 0.8 + k) * 0.02) * a0;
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
  }

  /** the ground + grass, drawn after the gates so the grass grows in front of their feet */
  private drawGround(c: CanvasRenderingContext2D, b: number, camX: number, sx: number, sy: number) {
    const l = this.layers(b);
    const s = this.s;
    c.setTransform(1, 0, 0, 1, 0, 0);
    const vwPx = this.canvas.width;
    const cv = l.ground;
    const off = ((camX % LW) + LW) % LW;
    const y = Math.round((GROUND - 4 - GRASS_UP + sy) * s);
    for (let x = -off * s + sx * s; x < vwPx; x += LW * s) c.drawImage(cv, Math.floor(x), y, cv.width + 1, cv.height);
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
        c.fillStyle = `rgba(220,230,245,${(0.3 + q.size * 0.3) * a0})`;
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
    let hy = 60;
    if (game.best > 0) {
      c.font = `700 14px system-ui, "Segoe UI", sans-serif`;
      c.textAlign = "left";
      c.lineWidth = 4;
      c.strokeStyle = "rgba(20,10,40,0.6)";
      const label = `🏆 ${Math.max(game.best, game.score)}`;
      c.strokeText(label, 18, hy);
      c.fillStyle = "rgba(255,240,200,0.85)";
      c.fillText(label, 18, hy);
      hy += 26;
    }
    // 🛡️ the shield: held, or how far to the next one
    {
      const held = game.shield;
      const have = SHIELD_EVERY - (game.nextShieldAt - game.fireflies);
      const k = held ? 1 : Math.max(0, Math.min(1, have / SHIELD_EVERY));
      c.save();
      c.translate(28, hy);
      shieldIcon(c, 9, held ? 1 : 0.45);
      c.restore();
      const bw = 64;
      c.fillStyle = "rgba(20,10,40,0.55)";
      c.beginPath();
      c.roundRect(44, hy - 4, bw, 8, 4);
      c.fill();
      c.fillStyle = held ? "#8fe3ff" : "rgba(140,220,255,0.75)";
      c.beginPath();
      c.roundRect(44, hy - 4, Math.max(4, bw * k), 8, 4);
      c.fill();
      c.font = `700 12px system-ui, "Segoe UI", sans-serif`;
      c.lineWidth = 3;
      c.strokeStyle = "rgba(20,10,40,0.6)";
      const lb = held ? (en ? "ready" : "готов") : `${Math.max(0, have)}/${SHIELD_EVERY}`;
      c.strokeText(lb, 114, hy + 1);
      c.fillStyle = "#d8f3ff";
      c.fillText(lb, 114, hy + 1);
      hy += 24;
    }
    // ⏳ slow motion left
    if (game.slowT > 0) {
      const k = game.slowT / GOLD_SLOW_S;
      c.font = `800 13px system-ui, "Segoe UI", sans-serif`;
      c.lineWidth = 3;
      c.strokeStyle = "rgba(20,10,40,0.6)";
      c.strokeText("⏳", 20, hy + 1);
      c.fillText("⏳", 20, hy + 1);
      c.fillStyle = "rgba(20,10,40,0.55)";
      c.beginPath();
      c.roundRect(44, hy - 4, 64, 8, 4);
      c.fill();
      c.fillStyle = "#ffd56b";
      c.beginPath();
      c.roundRect(44, hy - 4, Math.max(4, 64 * k), 8, 4);
      c.fill();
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

/** ✨ the golden firefly: bigger, a slow golden halo, a ring of sparkles round it */
function goldFly(c: CanvasRenderingContext2D, x: number, y: number, now: number, ph: number) {
  const pulse = 0.8 + Math.sin(now * 5 + ph) * 0.2;
  glowDot(c, x, y, 44 * pulse, "255,170,30", 0.6);
  glowDot(c, x, y, 16, "255,215,80", 0.95);
  // slow golden rays
  c.save();
  c.translate(x, y);
  c.rotate(now * 0.8);
  c.fillStyle = "rgba(255,200,60,0.35)";
  for (let i = 0; i < 4; i++) {
    c.rotate(Math.PI / 4);
    c.beginPath();
    c.moveTo(-1.5, 0);
    c.lineTo(0, -30 * pulse);
    c.lineTo(1.5, 0);
    c.lineTo(0, 30 * pulse);
    c.closePath();
    c.fill();
  }
  c.restore();
  c.fillStyle = "#ffd24a";
  c.strokeStyle = "#a86a00";
  c.lineWidth = 1.2;
  c.beginPath();
  c.arc(x, y, 5.6, 0, TAU);
  c.fill();
  c.stroke();
  c.fillStyle = "#fff6d0";
  c.beginPath();
  c.arc(x - 1.6, y - 1.6, 1.8, 0, TAU);
  c.fill();
  c.fillStyle = "rgba(255,255,255,0.6)";
  const w = Math.sin(now * 40 + ph) * 2;
  c.beginPath();
  c.ellipse(x - 4.5, y - 4, 4.4, 2 + w * 0.3, -0.5, 0, TAU);
  c.ellipse(x + 4.5, y - 4, 4.4, 2 - w * 0.3, 0.5, 0, TAU);
  c.fill();
  for (let i = 0; i < 6; i++) {
    const a = now * 1.6 + (i / 6) * TAU;
    const r = 18 + Math.sin(now * 3 + i) * 2;
    const tw = 0.5 + Math.sin(now * 7 + i * 2) * 0.5;
    c.fillStyle = `rgba(255,210,70,${0.5 + tw * 0.5})`;
    c.fillRect(x + Math.cos(a) * r - 1.5, y + Math.sin(a) * r - 1.5, 3, 3);
  }
}

/** 🛡️ a soft glassy bubble round the flyer while a shield is held */
function shieldBubble(c: CanvasRenderingContext2D, x: number, y: number, now: number) {
  const r = 34 + Math.sin(now * 3) * 1.5;
  const g = c.createRadialGradient(x, y, r * 0.55, x, y, r);
  g.addColorStop(0, "rgba(140,220,255,0)");
  g.addColorStop(0.8, "rgba(140,220,255,0.16)");
  g.addColorStop(1, "rgba(170,235,255,0.42)");
  c.fillStyle = g;
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  c.fill();
  c.strokeStyle = `rgba(190,240,255,${0.55 + Math.sin(now * 4) * 0.15})`;
  c.lineWidth = 1.6;
  c.stroke();
  // a shine and a slowly turning hexagon pattern hint
  c.strokeStyle = "rgba(255,255,255,0.55)";
  c.lineWidth = 2;
  c.beginPath();
  c.arc(x, y, r - 5, -2.4, -1.6);
  c.stroke();
  c.strokeStyle = "rgba(190,240,255,0.25)";
  c.lineWidth = 1;
  for (let i = 0; i < 6; i++) {
    const a = now * 0.6 + (i / 6) * TAU;
    c.beginPath();
    c.arc(x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, r * 0.22, 0, TAU);
    c.stroke();
  }
}

/** a small shield shape for the HUD (centred at 0, 0) */
function shieldIcon(c: CanvasRenderingContext2D, s: number, a: number) {
  c.globalAlpha = a;
  const g = c.createLinearGradient(0, -s, 0, s);
  g.addColorStop(0, "#bdf0ff");
  g.addColorStop(1, "#3f8fd0");
  c.fillStyle = g;
  c.strokeStyle = "rgba(20,10,40,0.8)";
  c.lineWidth = 1.6;
  c.beginPath();
  c.moveTo(0, -s);
  c.quadraticCurveTo(s * 0.6, -s * 0.7, s, -s * 0.75);
  c.quadraticCurveTo(s, s * 0.35, 0, s * 1.1);
  c.quadraticCurveTo(-s, s * 0.35, -s, -s * 0.75);
  c.quadraticCurveTo(-s * 0.6, -s * 0.7, 0, -s);
  c.closePath();
  c.fill();
  c.stroke();
  c.globalAlpha = 1;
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
  // each place has its own standing piece (gateBottoms.ts) and hanging piece (gateTops.ts)
  if (g.biome === 0) {
    botVillage(c, x, w, bot, g.seed, now);
    topVillage(c, x, w, top, g.seed, now);
  } else if (g.biome === 1) {
    botForest(c, x, w, bot, g.seed, now);
    topForest(c, x, w, top, g.seed, now);
  } else if (g.biome === 2) {
    botIce(c, x, w, bot, g.seed, now);
    topIce(c, x, w, top, g.seed, now);
  } else {
    botStone(c, x, w, bot, g.seed, now);
    topStone(c, x, w, top, g.seed, now);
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
