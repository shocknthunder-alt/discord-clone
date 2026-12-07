import type { SurvHeroId, SurvMapId } from "@discord-clone/shared";
import { SURV_SETS, AFFIXES, AFFIX_TEXT, COMBO_IDS, ENEMIES, ENEMY_IDS, HEROES, RARITY, type EnemyId } from "./content";
import { isItemGem, itemGemRarity, BROOM_LEN, FX, GK, HEROES_ORDER, HOE_LEN, MK, PK, type Fx, type RPlayer, type RView } from "./engine";
import { drawMerchant } from "./merchant";
import { decorSprite, enemySize, enemySprite, garlicSprite, groundTile, heroSprite, petSprite, pickupSprite, projSprite, shrineSprite } from "./sprites";

// 🧟 Шмиркленд — draws a view (the host's world, or a guest's snapshot) onto the canvas: meadow, scenery,
// marks, gems, everything sorted by height, effects (particles, bolts, blasts, numbers), arrows to
// things off screen, the night of the "Тъмна нощ" curse.

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  col: string;
  size: number;
}
interface FloatText {
  x: number;
  y: number;
  text: string;
  col: string;
  life: number;
  big: boolean;
}
interface Bolt {
  pts: number[];
  life: number;
}
interface Ring {
  x: number;
  y: number;
  r0: number;
  r1: number;
  life: number;
  max: number;
  col: string;
  w: number;
}
interface Crack {
  x: number;
  y: number;
  pts: number[];
  life: number;
}
interface Boom {
  x: number;
  y: number;
  r: number;
  kind: number;
  life: number;
  max: number;
}

const DIE_COL: Partial<Record<EnemyId, string>> = {
  rat: "#9a938e",
  bat: "#6b3a7c",
  zombie: "#7d8f66",
  ghost: "#eef3ff",
  vampire: "#c4122a",
  werewolf: "#7a5636",
  witch: "#7fc35a",
  blatnik: "#5f8a3a",
  kuker: "#e9e3d6",
  wolf: "#86827c",
  yuda: "#b9d8ff",
  pot: "#b5652e",
};
const BOOM_COL = ["#ffd36b", "#ffe9a8", "#ffffff", "#ff8a2a", "#cfe9ff", "#b89a6a", "#8cff4a", "#c4122a", "#ff5fd2"];
/** kind 8 = a party burst (Киро's bass, Гошо's fireworks): the sparks take random colours */
const PARTY = ["#ff5fd2", "#2ef2ff", "#ffe27a", "#7dff8f", "#ff7a3a", "#a87aff"];
const BOOM_FILL = ["255,210,80", "255,230,150", "255,255,255", "255,140,60", "220,240,255", "190,160,110", "140,255,80", "200,20,40", "200,90,255"];
/** the size each projectile picture was drawn for (bigger r = a bigger "area" stat) */
const PROJ_BASE: Record<number, number> = {
  [PK.chalk]: 8,
  [PK.tsarvul]: 13,
  [PK.bigTsarvul]: 13,
  [PK.pig]: 18,
  [PK.boar]: 29,
  [PK.kob]: 16,
  [PK.mart]: 9,
  [PK.bullet]: 6,
  [PK.sheep]: 22,
  [PK.axe]: 20,
  [PK.bigAxe]: 20,
  [PK.note]: 8,
  [PK.bee]: 6,
  [PK.rock]: 12,
  [PK.bigBanitsa]: 40,
  [PK.dumbbell]: 12,
  [PK.barbell]: 34,
  [PK.mustache]: 44,
  [PK.ladle]: 13,
  [PK.cabbage]: 10,
  [PK.pork]: 10,
  [PK.bigPot]: 36,
  [PK.ghostDog]: 16,
  [PK.spark]: 9,
  [PK.soul]: 10,
};
/** drawn upright (not turned with the flight direction) */
const UPRIGHT = new Set<number>([PK.cauldron, PK.scarecrow, PK.jack, PK.note, PK.bigPot, PK.soul]);
/** spinning things leave a blurred trail */
const SPIN_TRAIL = new Set<number>([PK.kob, PK.axe, PK.bigAxe, PK.tsarvul, PK.bigTsarvul, PK.banitsa, PK.bigBanitsa, PK.dumbbell, PK.ladle]);
/** turned left/right only */
const SIDEWAYS = new Set<number>([PK.pig, PK.boar, PK.sheep]);
/** drawn upright and mirrored by the way they run (q.a = 0 right / π left) */
const RUNNERS = new Set<number>([PK.ghostDog]);
/** the enemies' attacks: drawn last, on top, with a dark halo + a red edge */
const FOE = new Set<number>([PK.eball, PK.ebolt, PK.batshot, PK.rock, PK.tornado, PK.poison, PK.mustache]);

export interface DrawOpts {
  me: string | null;
  /** how visible our own attacks are, 0..1 (so the enemies' attacks stand out) */
  fxAlpha?: number;
  night: boolean;
  numbers: boolean;
  /** where the camera looks */
  camX: number;
  camY: number;
  /** the 3D layer underneath draws the ground, scenery, heroes, enemies and pickups */
  three?: boolean;
  /** 🗺️ which map (its ground) */
  map?: SurvMapId;
  /** 🌗 the time of day: k = how dark the night is (0..1), dusk = warm light near dawn / dusk (0..1) */
  day?: { k: number; dusk: number; blood?: boolean };
  /** 🎯 targets of the running mission / task / event: big arrows at the edge, a bouncing pointer when on screen */
  goals?: { x: number; y: number; icon: string; col: string; label?: string }[];
  /** px on the right covered by the goals panel: the edge arrows stay left of it */
  insetR?: number;
  /** size of the edge arrows / goal markers (phones 0.6, 2026-12-07) */
  ui?: number;
  /** a box in the bottom-right corner the edge arrows keep out of (the phone's thumb buttons) */
  avoidBR?: { w: number; h: number };
}

/** World units visible at least (the zoom fits this into the canvas). */
/** in 3D the camera stands further back */
const THREE_ZOOM = 0.78;
const VIEW_W = 920;
const VIEW_H = 540;

/** cached pictures for things drawn many times a frame */
let firePuddleCv: HTMLCanvasElement | null = null;
/** scenery per new map (9 slots picked by the cell hash) */
const DECOR_BY_MAP: Partial<Record<SurvMapId, number[]>> = {
  strandzha: [10, 10, 11, 12, 13, 13, 10, 13, 11],
  rodopi: [20, 20, 21, 22, 23, 23, 21, 20, 22],
  more: [30, 31, 31, 32, 33, 31, 32, 30, 31],
};

function firePuddle() {
  if (firePuddleCv) return firePuddleCv;
  const cv = document.createElement("canvas");
  cv.width = 128;
  cv.height = 128;
  const g = cv.getContext("2d")!;
  const gr = g.createRadialGradient(64, 64, 2, 64, 64, 64);
  gr.addColorStop(0, "rgba(255,230,120,0.55)");
  gr.addColorStop(0.6, "rgba(255,110,30,0.35)");
  gr.addColorStop(1, "rgba(255,60,10,0)");
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
  firePuddleCv = cv;
  return cv;
}
const auraCv: (HTMLCanvasElement | null)[] = [null, null];
function auraGlow(evo: boolean) {
  const k = evo ? 1 : 0;
  if (auraCv[k]) return auraCv[k]!;
  const cv = document.createElement("canvas");
  cv.width = 256;
  cv.height = 256;
  const g = cv.getContext("2d")!;
  const gr = g.createRadialGradient(128, 128, 26, 128, 128, 128);
  gr.addColorStop(0, "rgba(255,255,235,0)");
  gr.addColorStop(0.7, evo ? "rgba(190,255,170,0.12)" : "rgba(250,245,220,0.1)");
  gr.addColorStop(0.97, evo ? "rgba(190,255,170,0.3)" : "rgba(250,245,220,0.24)");
  gr.addColorStop(1, "rgba(250,245,220,0)");
  g.fillStyle = gr;
  g.fillRect(0, 0, 256, 256);
  auraCv[k] = cv;
  return cv;
}

export class Renderer {
  private c: CanvasRenderingContext2D;
  private w = 1;
  private h = 1;
  private dpr = 1;
  zoom = 1;
  /** the zoom the last frame used (the 3D layer follows it) */
  zNow = 1;
  private particles: Particle[] = [];
  private texts: FloatText[] = [];
  private bolts: Bolt[] = [];
  private booms: Boom[] = [];
  private shake = 0;
  private trails = new Map<string, { x: number; y: number; t: number }[]>();
  private lastPos = new Map<number, { x: number; y: number; a: number }>();
  private rings: Ring[] = [];
  private cracks: Crack[] = [];
  /** a whole-screen flash of colour (skills) */
  private flash: { col: string; t: number; max: number } | null = null;
  private pattern: CanvasPattern | null = null;
  private patternMap: SurvMapId = "polyana";
  private clock = 0;
  /** the screen shake of the last frame (the 3D layer follows it) */
  shakeX = 0;
  shakeY = 0;

  constructor(private canvas: HTMLCanvasElement) {
    this.c = canvas.getContext("2d")!;
  }

  /** ⚙️ quality: "auto" lowers the resolution when frames get slow (the drawing, not the game, is the heavy part),
   *  "high" keeps it, "low" = low resolution + fewer effects */
  quality: "auto" | "high" | "low" = "auto";
  /** resolution scale 0.5..1 (auto) */
  private q = 1;
  private ema = 16;
  private adaptT = 0;
  /** fewer sparks / numbers / flames */
  lowFx = false;
  private adapt(dt: number) {
    this.ema = this.ema * 0.95 + Math.min(100, dt * 1000) * 0.05;
    this.adaptT += dt;
    if (this.adaptT < 1.5) return;
    this.adaptT = 0;
    let q = this.q;
    if (this.quality === "high") q = 1;
    else if (this.quality === "low") q = 0.6;
    else if (this.ema > 21 && q > 0.55) q = Math.max(0.5, q - 0.1);
    else if (this.ema < 13 && q < 1) q = Math.min(1, q + 0.05);
    this.lowFx = this.quality === "low" || (this.quality === "auto" && (q < 0.8 || this.ema > 24));
    if (Math.abs(q - this.q) > 0.001) {
      this.q = q;
      this.resize(this.w, this.h);
    }
  }
  /** for the 📊 corner (fps + resolution) */
  get perf() {
    return { fps: 1000 / this.ema, res: this.q };
  }

  resize(cssW: number, cssH: number) {
    this.w = Math.max(1, cssW);
    this.h = Math.max(1, cssH);
    // (2026-12-03) full screen on a 1440p / 4K screen = 4–8 million pixels a frame: friends lost fps (and their
    // streams stuttered). The picture is capped at a pixel budget and the browser scales it up.
    const budget = this.quality === "high" ? 2560 * 1440 : this.quality === "low" ? 1280 * 720 : 1920 * 1080;
    const cap = Math.sqrt(budget / (this.w * this.h));
    this.dpr = Math.min(2, window.devicePixelRatio || 1, cap) * (this.quality === "high" ? 1 : this.quality === "low" ? 0.6 : this.q);
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
    // by area, so narrow / tall windows (phones) are not tiny
    this.zoom = Math.max(0.6, Math.min(2.2, Math.sqrt((this.w * this.h) / (VIEW_W * VIEW_H))));
    this.pattern = null;
  }

  /** Effects → particles / text / bolts / blasts. Players are looked up for "hurt" shakes. */
  pushFx(list: Fx[], view: RView, me: string | null, numbers: boolean) {
    for (const f of list) {
      switch (f[0]) {
        case FX.die: {
          const type = ENEMY_IDS[f[3] as number] ?? "rat";
          const col = DIE_COL[type] ?? "#ddd";
          const n = this.particles.length > 500 ? 2 : 6;
          for (let i = 0; i < n; i++) {
            const a = Math.random() * Math.PI * 2;
            const s = 40 + Math.random() * 120;
            this.particles.push({ x: f[1] as number, y: f[2] as number, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 40, life: 0.5, max: 0.5, col, size: 2 + Math.random() * 2.5 });
          }
          break;
        }
        case FX.dmg:
          if (numbers && this.texts.length < 90) this.texts.push({ x: (f[1] as number) + (Math.random() - 0.5) * 10, y: f[2] as number, text: String(f[3]), col: f[4] ? "#ffdd33" : "#ffffff", life: f[4] ? 0.9 : 0.6, big: !!f[4] });
          break;
        case FX.bolt:
          this.bolts.push({ pts: (f.slice(1) as number[]).map(Number), life: 0.2 });
          break;
        case FX.boom:
          this.booms.push({ x: f[1] as number, y: f[2] as number, r: f[3] as number, kind: f[4] as number, life: f[4] === 2 ? 0.6 : 0.35, max: f[4] === 2 ? 0.6 : 0.35 });
          if (f[4] === 2) this.shake = 0.5;
          for (let i = 0; i < (f[4] === 2 ? 40 : 10); i++) {
            const a = Math.random() * Math.PI * 2;
            const s = 60 + Math.random() * 200;
            this.particles.push({ x: f[1] as number, y: f[2] as number, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.5, max: 0.5, col: f[4] === 8 ? PARTY[i % PARTY.length]! : BOOM_COL[f[4] as number] ?? "#fff", size: 2 + Math.random() * 3 });
          }
          break;
        case FX.text:
          this.texts.push({ x: f[1] as number, y: f[2] as number, text: String(f[3]), col: String(f[4]), life: 1.4, big: true });
          break;
        case FX.combo:
          if (this.particles.length < 700) this.comboLook(COMBO_IDS[f[1] as number], f[2] as number, f[3] as number, f[4] as number);
          break;
        case FX.bossDie:
          this.shake = 0.7;
          for (let i = 0; i < 80; i++) {
            const a = Math.random() * Math.PI * 2;
            const s = 80 + Math.random() * 320;
            this.particles.push({ x: f[1] as number, y: f[2] as number, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 1, max: 1, col: ["#ffd36b", "#ff5a3a", "#fff"][i % 3]!, size: 3 + Math.random() * 4 });
          }
          break;
        case FX.hurt: {
          const p = view.players[f[1] as number];
          if (p && p.uid === me) this.shake = Math.max(this.shake, 0.18);
          break;
        }
        case FX.skill: {
          const x = f[2] as number;
          const y = f[3] as number;
          const hero = HEROES_ORDER[f[4] as number];
          if (x === undefined || !hero) break;
          this.skillFx(hero, x, y);
          // 💬 the hero shouts their line
          const q = HEROES[hero]?.skill.quote;
          if (q) {
            this.bubbles = this.bubbles.filter((b) => b.pi !== f[1]);
            this.bubbles.push({ pi: f[1] as number, text: q, t: 2.6 });
          }
          break;
        }
        case FX.revive:
        case FX.evolve:
        case FX.level: {
          const p = f[0] === FX.level ? view.players.find((q) => q.uid === me) : view.players[f[1] as number];
          if (!p) break;
          for (let i = 0; i < 30; i++) {
            const a = (i / 30) * Math.PI * 2;
            this.particles.push({ x: p.x, y: p.y, vx: Math.cos(a) * 160, vy: Math.sin(a) * 160, life: 0.7, max: 0.7, col: f[0] === FX.revive ? "#9cff9c" : "#ffe27a", size: 3 });
          }
          break;
        }
      }
    }
  }

  private burst(x: number, y: number, n: number, cols: string[], speed: number, life = 0.8, size = 3, up = 0) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.4 + Math.random() * 0.8);
      this.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - up, life, max: life, col: cols[i % cols.length]!, size: size * (0.6 + Math.random() * 0.8) });
    }
  }
  private ring(x: number, y: number, r0: number, r1: number, life: number, col: string, w = 5) {
    this.rings.push({ x, y, r0, r1, life, max: life, col, w });
  }

  /** 🔗 every weapon combo has its own look */
  private comboLook(c: string | undefined, x: number, y: number, r: number) {
    const glyphs = (n: number, chars: string[], col: string, spread: number, life = 1) => {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const d = Math.random() * spread;
        this.texts.push({ x: x + Math.cos(a) * d, y: y + Math.sin(a) * d * 0.7, text: chars[i % chars.length]!, col, life: life * (0.7 + Math.random() * 0.5), big: true });
      }
    };
    switch (c) {
      case "gorburya":
        // fire + lightning: orange forks up out of the burning ground
        for (let i = 0; i < 3; i++) {
          const a = Math.random() * Math.PI * 2;
          this.bolts.push({ pts: [x, y, x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.5 - 20, x + Math.cos(a) * r * 1.4, y - 50 - Math.random() * 30], life: 0.25 });
        }
        this.burst(x, y, 14, ["#ff8a1a", "#ffd34d", "#9fdcff"], 140, 0.6, 3, 120);
        break;
      case "chesanprase":
        // a green garlic stink: puffs + garlic cloves
        this.burst(x, y, 10, ["#b8e05a", "#e8f0c0", "#7aa83a"], 70, 0.9, 5, 30);
        glyphs(1, ["🧄"], "#e8f0c0", 18, 0.8);
        break;
      case "svatba":
        // a wedding horo: rainbow rings + music notes flying out
        for (const [col, k] of [
          ["255,90,90", 1],
          ["255,210,80", 0.85],
          ["90,200,120", 0.7],
          ["90,150,255", 0.55],
        ] as [string, number][])
          this.ring(x, y, 10, r * k, 0.8, col, 5);
        glyphs(12, ["♪", "♫", "♬"], "#ffe08a", r * 0.8, 1.2);
        break;
      case "zakuska":
        // breakfast: golden crumbs and beans
        this.burst(x, y, 18, ["#e8b04a", "#f6d68a", "#8a4a20", "#c87a3a"], 180, 0.7, 3.5, 60);
        this.ring(x, y, 4, r, 0.35, "246,214,138", 3);
        break;
      case "zhatva":
        // the harvest: a golden scythe sweep + wheat
        this.rings.push({ x, y, r0: r * 0.4, r1: r * 1.3, life: 0.4, max: 0.4, col: "255,224,138", w: 6 });
        this.burst(x, y, 10, ["#ffe08a", "#d8b050"], 160, 0.5, 2.5, 40);
        glyphs(2, ["🌾"], "#ffe08a", 14, 0.9);
        break;
      case "haiduti":
        // outlaws: stunned stars over the head
        glyphs(3, ["★", "✦", "★"], "#fff27a", 14, 0.8);
        break;
      case "prolet":
        // spring: pink petals drifting down + a green ring
        this.ring(x, y, 20, r, 0.9, "124,255,138", 4);
        for (let i = 0; i < 26; i++) {
          const a = Math.random() * Math.PI * 2;
          const d = Math.random() * r;
          this.particles.push({ x: x + Math.cos(a) * d, y: y + Math.sin(a) * d * 0.7 - 60, vx: (Math.random() - 0.5) * 40, vy: 20 + Math.random() * 30, life: 1.4, max: 1.4, col: ["#ff9ad0", "#ffd0e8", "#ffffff"][i % 3]!, size: 4 });
        }
        break;
      case "roy":
        // a swarm: bees circling out
        for (let i = 0; i < 22; i++) {
          const a = (i / 22) * Math.PI * 2;
          const s = r * (1.4 + Math.random() * 0.8);
          this.particles.push({ x: x + Math.cos(a) * 20, y: y + Math.sin(a) * 14, vx: Math.cos(a + 1.2) * s, vy: Math.sin(a + 1.2) * s * 0.7 - 60, life: 0.9, max: 0.9, col: i % 2 ? "#ffd21a" : "#2a1a08", size: 3.5 });
        }
        this.ring(x, y, 20, r, 0.6, "255,210,30", 3);
        break;
      case "gramkrik":
        // a thunder shout: blue shock rings
        this.ring(x, y, 10, r * 0.6, 0.35, "140,200,255", 7);
        this.ring(x, y, 10, r, 0.55, "200,235,255", 3);
        this.burst(x, y, 12, ["#cdeeff", "#7ab8ff"], 220, 0.4, 2.5);
        break;
      case "ognenkazan":
        // a burning cauldron: a fire column + black smoke
        this.burst(x, y, 16, ["#ff5a1a", "#ffb21a", "#fff27a"], 120, 0.7, 4, 220);
        this.burst(x, y - 20, 8, ["#3a3430", "#5a524a"], 60, 1.1, 6, 90);
        break;
    }
  }

  /** 💬 speech bubbles over heroes (their skill line) */
  private bubbles: { pi: number; text: string; t: number }[] = [];
  /* ───────── 🟢 set looks (2026-12-06): 4 pieces = a ring under the feet, 6 = emblem + sparkles, 10 = the hero's signature ───────── */

  private puff(x: number, y: number, vx: number, vy: number, col: string, size: number, life = 0.8) {
    this.particles.push({ x, y, vx, vy, life, max: life, col, size });
  }

  /** on the ground, under the actors */
  private setGround(c: CanvasRenderingContext2D, p: RPlayer, dt: number) {
    const sv = p.sv!;
    const set = SURV_SETS[p.hero];
    const t = this.clock;
    c.save();
    // the ring under the feet, breathing
    const br = 1 + Math.sin(t * 4) * 0.06;
    c.beginPath();
    c.ellipse(p.x, p.y + 4, 34 * br, 12 * br, 0, 0, Math.PI * 2);
    c.fillStyle = set.glow + "22";
    c.fill();
    c.strokeStyle = set.glow;
    c.globalAlpha = 0.75;
    c.lineWidth = 2.2;
    c.stroke();
    if (sv.n >= 6) {
      // a second, turning dashed ring
      c.setLineDash([6, 7]);
      c.lineDashOffset = -t * 30;
      c.beginPath();
      c.ellipse(p.x, p.y + 4, 46, 16, 0, 0, Math.PI * 2);
      c.strokeStyle = set.accent;
      c.globalAlpha = 0.55;
      c.lineWidth = 1.6;
      c.stroke();
      c.setLineDash([]);
    }
    c.globalAlpha = 1;
    if (sv.n >= 10) {
      switch (p.hero) {
        case "tseko": {
          // 🕺 a dance floor of glowing tiles under him
          const cols = ["#ff5fd2", "#2ef2ff", "#ffe27a", "#7a2cff", "#7dff8f"];
          for (let i = -3; i <= 3; i++)
            for (let j = -1; j <= 1; j++) {
              const k = Math.floor(t * 4 + i * 3 + j * 7);
              c.globalAlpha = 0.18 + 0.22 * ((k % 3) / 2);
              c.fillStyle = cols[((k % cols.length) + cols.length) % cols.length]!;
              c.fillRect(p.x + i * 22 - 10, p.y + 4 + j * 14 - 6, 20, 12);
            }
          c.globalAlpha = 1;
          break;
        }
        case "vela": {
          // 🌨️ the eternal snow: a frosty circle
          const R = 260;
          const g = c.createRadialGradient(p.x, p.y, 30, p.x, p.y, R);
          g.addColorStop(0, "rgba(200,240,255,0.05)");
          g.addColorStop(0.8, "rgba(180,230,255,0.14)");
          g.addColorStop(1, "rgba(180,230,255,0)");
          c.fillStyle = g;
          c.beginPath();
          c.ellipse(p.x, p.y, R, R * 0.85, 0, 0, Math.PI * 2);
          c.fill();
          c.strokeStyle = "rgba(220,245,255,0.35)";
          c.setLineDash([3, 9]);
          c.lineWidth = 2;
          c.stroke();
          c.setLineDash([]);
          break;
        }
        case "strahil":
          if (sv.fury > 0) {
            // 🔥 the fury: a red blaze round him
            const g = c.createRadialGradient(p.x, p.y, 10, p.x, p.y, 120);
            g.addColorStop(0, "rgba(255,60,30,0.35)");
            g.addColorStop(1, "rgba(255,40,20,0)");
            c.fillStyle = g;
            c.beginPath();
            c.ellipse(p.x, p.y, 120, 100, 0, 0, Math.PI * 2);
            c.fill();
          }
          break;
        case "stana": {
          // ☠️ green mist creeping round her feet
          for (let i = 0; i < 6; i++) {
            const a = t * 0.6 + i * 1.05;
            c.globalAlpha = 0.16;
            c.fillStyle = "#5cff7a";
            c.beginPath();
            c.ellipse(p.x + Math.cos(a) * 46, p.y + 6 + Math.sin(a) * 16, 26, 10, 0, 0, Math.PI * 2);
            c.fill();
          }
          c.globalAlpha = 1;
          break;
        }
        case "gitsa":
        case "uti": {
          const g = c.createRadialGradient(p.x, p.y, 6, p.x, p.y, 80);
          g.addColorStop(0, "rgba(255,215,90,0.28)");
          g.addColorStop(1, "rgba(255,215,90,0)");
          c.fillStyle = g;
          c.beginPath();
          c.ellipse(p.x, p.y + 2, 80, 34, 0, 0, Math.PI * 2);
          c.fill();
          break;
        }
      }
    }
    // 👥 Киро's echo breaking where he started
    if (p.hero === "tseko" && sv.et > 0) {
      const sp = heroSprite("tseko", 8, 2, Math.floor(t * 8) % 2 === 0, p.skin, p.look);
      c.save();
      c.globalAlpha = 0.45 * Math.min(1, sv.et);
      c.translate(sv.ex, sv.ey - 14);
      c.rotate(Math.PI + Math.sin(t * 20) * 0.3);
      c.drawImage(sp, -sp.width / 4, -sp.height / 4, sp.width / 2, sp.height / 2);
      c.restore();
      c.beginPath();
      c.ellipse(sv.ex, sv.ey, 150 * (0.8 + 0.2 * Math.sin(t * 6)), 120, 0, 0, Math.PI * 2);
      c.strokeStyle = "rgba(192,75,255,0.45)";
      c.lineWidth = 3;
      c.stroke();
    }
    c.restore();
    void dt;
  }

  /** over the actors: emblem, sparkles, bars, signatures */
  private setOver(c: CanvasRenderingContext2D, p: RPlayer, dt: number) {
    const sv = p.sv!;
    const set = SURV_SETS[p.hero];
    const t = this.clock;
    const low = this.lowFx;
    const rate = (n: number) => !low && Math.random() < n * dt;
    c.save();
    if (sv.n >= 6) {
      // the emblem over the head + sparkles rising
      const y = p.y - 74 + Math.sin(t * 3) * 3;
      const g = c.createRadialGradient(p.x, y, 1, p.x, y, 16);
      g.addColorStop(0, set.glow + "aa");
      g.addColorStop(1, set.glow + "00");
      c.fillStyle = g;
      c.fillRect(p.x - 16, y - 16, 32, 32);
      c.font = "15px system-ui, sans-serif";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(set.emblem, p.x, y);
      if (rate(10)) this.puff(p.x + (Math.random() - 0.5) * 34, p.y - 10 - Math.random() * 30, (Math.random() - 0.5) * 10, -40 - Math.random() * 30, Math.random() < 0.5 ? set.glow : set.accent, 1.6 + Math.random() * 1.6, 0.9);
    }
    if (sv.n >= 10) {
      switch (p.hero) {
        case "peyo":
          if (rate(6)) this.puff(p.x + (Math.random() - 0.5) * 40, p.y - 20, (Math.random() - 0.5) * 30, -25, "#fffaf0", 3, 1);
          break;
        case "tseko":
          if (rate(5)) this.puff(p.x + (Math.random() - 0.5) * 50, p.y - 30, (Math.random() - 0.5) * 50, -60, PARTY[Math.floor(Math.random() * PARTY.length)]!, 2.6, 0.8);
          if (sv.drop > 0) {
            c.font = "bold 12px system-ui, sans-serif";
            c.textAlign = "center";
            c.fillStyle = "#2ef2ff";
            c.fillText("🔊 DROP " + Math.ceil(sv.drop), p.x, p.y + 30);
          }
          break;
        case "nikola":
          // ⚡ lightning crawling round his legs (he floats a little on it)
          if (!low && Math.random() < dt * 8) {
            const a = Math.random() * Math.PI * 2;
            this.bolts.push({ pts: [p.x + Math.cos(a) * 6, p.y - 8, p.x + Math.cos(a) * 18, p.y + 2, p.x + Math.cos(a) * 26, p.y + 8], life: 0.12 });
          }
          break;
        case "gitsa":
          if (rate(7)) this.puff(p.x + (Math.random() - 0.5) * 30, p.y - 30, (Math.random() - 0.5) * 12, -35, "rgba(255,240,200,0.8)", 4, 1.1);
          break;
        case "strahil":
          if (rate(sv.fury > 0 ? 30 : 6)) this.puff(p.x + (Math.random() - 0.5) * 30, p.y - 36, (Math.random() - 0.5) * 20, -45, sv.fury > 0 ? "#ff4a3a" : "rgba(220,200,200,0.7)", 3.5, 0.9);
          break;
        case "vela":
          // ❄️ snow falling round her
          if (!low) for (let i = 0; i < 2; i++) if (Math.random() < dt * 12) this.puff(p.x + (Math.random() - 0.5) * 480, p.y - 180 + Math.random() * 120, -8, 55, "#ffffff", 2 + Math.random() * 1.5, 2.2);
          break;
        case "gosho":
          // ✦ glints off the mask's mirrors
          if (Math.floor(t * 3) % 2 === 0) {
            const k = (t * 3) % 1;
            c.globalAlpha = 1 - k;
            c.fillStyle = "#ffffff";
            const gx = p.x + Math.sin(t * 1.7) * 10;
            const gy = p.y - 52;
            c.beginPath();
            c.moveTo(gx, gy - 6 - k * 4);
            c.lineTo(gx + 1.5, gy);
            c.lineTo(gx, gy + 6 + k * 4);
            c.lineTo(gx - 1.5, gy);
            c.closePath();
            c.moveTo(gx - 6 - k * 4, gy);
            c.lineTo(gx, gy + 1.5);
            c.lineTo(gx + 6 + k * 4, gy);
            c.lineTo(gx, gy - 1.5);
            c.fill();
            c.globalAlpha = 1;
          }
          break;
        case "mitko":
          // 💦 shine and sweat
          if (rate(4)) this.puff(p.x + (Math.random() - 0.5) * 24, p.y - 40, (Math.random() - 0.5) * 30, 20, "#bfe6ff", 2, 0.7);
          break;
        case "stana":
          if (rate(6)) this.puff(p.x + (Math.random() - 0.5) * 60, p.y - 10, (Math.random() - 0.5) * 16, -30, "rgba(120,255,140,0.75)", 3, 1.3);
          break;
        case "uti":
          if (rate(6)) this.puff(p.x + (Math.random() - 0.5) * 40, p.y - 50, (Math.random() - 0.5) * 16, -30, Math.random() < 0.4 ? "#ffe27a" : "rgba(255,245,220,0.7)", 2.6, 1.2);
          break;
      }
    }
    // bars: Стоян's rage, Митьо's shakes
    if (p.hero === "strahil") {
      const w = 40;
      const k = sv.fury > 0 ? 1 : sv.rage / 100;
      c.fillStyle = "rgba(0,0,0,0.6)";
      c.fillRect(p.x - w / 2 - 1, p.y + 16, w + 2, 5);
      c.fillStyle = sv.fury > 0 ? (Math.floor(t * 8) % 2 ? "#ff2a1a" : "#ffb03a") : k >= 1 ? "#ff3b2f" : "#b0302a";
      c.fillRect(p.x - w / 2, p.y + 17, w * k, 3);
      if (sv.fury > 0) {
        c.font = "bold 11px system-ui, sans-serif";
        c.textAlign = "center";
        c.fillStyle = "#ffdf8a";
        c.fillText("🪓 " + Math.ceil(sv.fury), p.x, p.y + 32);
      }
    } else if (p.hero === "mitko" && sv.n >= 10 && sv.stacks > 0) {
      c.font = "bold 11px system-ui, sans-serif";
      c.textAlign = "center";
      c.fillStyle = sv.stacks >= 10 ? "#ffb04a" : "#ffe2b0";
      c.fillText("🥤×" + sv.stacks, p.x, p.y + 28);
    }
    c.restore();
  }

  private drawBubbles(c: CanvasRenderingContext2D, players: RPlayer[], dt: number, three: boolean) {
    if (!this.bubbles.length) return;
    c.save();
    c.font = "bold 13px system-ui, sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    for (const b of this.bubbles) {
      b.t -= dt;
      const p = players[b.pi];
      if (!p || b.t <= 0) continue;
      const pop = Math.min(1, (2.6 - b.t) * 6);
      const a = Math.min(1, b.t * 2.5);
      const w = c.measureText(b.text).width + 16;
      const x = p.x;
      const y = p.y - (three ? 118 : 104) - (1 - pop) * 8;
      c.globalAlpha = a;
      c.fillStyle = "rgba(255,252,240,0.96)";
      c.strokeStyle = "rgba(30,20,10,0.9)";
      c.lineWidth = 2;
      c.beginPath();
      c.roundRect(x - w / 2, y - 12, w, 24, 10);
      c.moveTo(x - 6, y + 11);
      c.lineTo(x, y + 20);
      c.lineTo(x + 6, y + 11);
      c.fill();
      c.stroke();
      c.fillStyle = "#1a1208";
      c.fillText(b.text, x, y + 0.5);
    }
    c.globalAlpha = 1;
    c.restore();
    this.bubbles = this.bubbles.filter((b) => b.t > 0);
  }

  /** every hero's skill gets its own big, readable effect */
  private skillFx(hero: SurvHeroId, x: number, y: number) {
    switch (hero) {
      case "peyo":
        this.flash = { col: "255,240,200", t: 0.25, max: 0.25 };
        this.burst(x, y + 10, 40, ["#c9a56a", "#e8d6a8", "#ffffff"], 260, 0.9, 4);
        this.ring(x, y, 20, 260, 0.6, "255,240,210");
        break;
      case "tseko":
        this.ring(x, y, 10, 130, 0.5, "255,160,60", 7);
        this.ring(x, y, 10, 160, 0.8, "255,220,120", 3);
        this.burst(x, y, 30, ["#ffb21a", "#ff6a2a", "#fff27a"], 300, 0.6, 3);
        break;
      case "nikola":
        this.flash = { col: "120,180,255", t: 0.6, max: 0.6 };
        this.shake = 0.35;
        this.burst(x, y - 10, 36, ["#cdeeff", "#7ab8ff", "#ffffff"], 320, 0.6, 2.5);
        break;
      case "gitsa":
        this.flash = { col: "255,220,120", t: 0.35, max: 0.35 };
        this.ring(x, y, 20, 420, 0.9, "255,215,90", 8);
        this.ring(x, y, 20, 300, 0.7, "140,255,140", 4);
        for (let i = 0; i < 26; i++) this.texts.push({ x: x + (Math.random() - 0.5) * 220, y: y + (Math.random() - 0.5) * 160, text: "+", col: "#7cff8a", life: 0.9 + Math.random() * 0.5, big: true });
        break;
      case "strahil": {
        this.shake = 0.7;
        this.flash = { col: "255,200,150", t: 0.25, max: 0.25 };
        this.ring(x, y + 10, 20, 260, 0.55, "200,160,110", 10);
        for (let i = 0; i < 9; i++) {
          const a = (i / 9) * Math.PI * 2 + Math.random() * 0.4;
          const pts: number[] = [];
          let px = 0;
          let py = 0;
          for (let k = 0; k < 6; k++) {
            px += Math.cos(a + (Math.random() - 0.5) * 0.8) * 34;
            py += Math.sin(a + (Math.random() - 0.5) * 0.8) * 24;
            pts.push(px, py);
          }
          this.cracks.push({ x, y: y + 16, pts, life: 1.6 });
        }
        this.burst(x, y + 10, 50, ["#8a6a4a", "#b89a6a", "#5a4030"], 340, 0.9, 4, 120);
        break;
      }
      case "vela":
        this.flash = { col: "170,230,255", t: 0.6, max: 0.6 };
        this.ring(x, y, 20, 800, 1.1, "190,240,255", 10);
        this.ring(x, y, 20, 500, 0.8, "255,255,255", 4);
        this.burst(x, y, 60, ["#ffffff", "#cdeeff", "#9ad8ff"], 420, 1.4, 3);
        break;
      case "gosho":
        this.shake = 0.4;
        for (let i = 0; i < 3; i++) this.ring(x, y, 10 + i * 30, 450 - i * 60, 0.7 + i * 0.15, "255,210,80", 6 - i);
        this.burst(x, y, 30, ["#f2c230", "#ffe27a", "#ff3b3b", "#3bb3ff"], 300, 0.8, 3);
        break;
      case "mitko":
        this.flash = { col: "255,170,80", t: 0.4, max: 0.4 };
        this.ring(x, y, 20, 360, 0.8, "255,180,80", 6);
        this.burst(x, y - 10, 40, ["#ffd27a", "#fff6c0", "#ff9a3a"], 220, 1.2, 3, 160);
        break;
      case "uti":
        // the pot lands: a warm flash, a ring of steam, cabbage + pork everywhere
        this.shake = 0.5;
        this.flash = { col: "255,200,140", t: 0.35, max: 0.35 };
        this.ring(x, y, 20, 300, 0.7, "255,230,200", 7);
        this.burst(x, y - 10, 46, ["#cfd88a", "#9cc04a", "#c9744a", "#f2e2cc", "#ffffff"], 320, 1.1, 3.5, 90);
        break;
      case "stana":
        this.flash = { col: "150,255,150", t: 0.4, max: 0.4 };
        this.ring(x, y, 20, 320, 0.9, "150,255,140", 6);
        this.burst(x, y, 50, ["#5ec04a", "#a8e07a", "#3a8a2a", "#ffe27a"], 260, 1.4, 3.5, 60);
        break;
    }
  }

  private layer: HTMLCanvasElement | null = null;
  private nightLayer: HTMLCanvasElement | null = null;
  /** x, y, r of glowing scenery in view (filled while the scenery is drawn) */
  private decorLights: number[] = [];

  /** 🌫️ (2026-12-03) each new map's own air: embers + smoke, drips + dust, foam + wind + gulls (screen space,
   *  anchored to the world by hashed cells so it doesn't swim when you walk) */
  private ambient(c: CanvasRenderingContext2D, map: SurvMapId, x0: number, y0: number, x1: number, y1: number, z: number, dk: number) {
    if (map !== "strandzha" && map !== "rodopi" && map !== "more") return;
    const t = this.clock;
    const low = this.lowFx;
    const cells = (size: number, fn: (cx: number, cy: number, h: number) => void) => {
      for (let gx = Math.floor(x0 / size) - 1; gx <= Math.floor(x1 / size) + 1; gx++)
        for (let gy = Math.floor(y0 / size) - 1; gy <= Math.floor(y1 / size) + 1; gy++) {
          let h = (gx * 92837111) ^ (gy * 689287499);
          h = (h ^ (h >>> 13)) * 1274126177;
          h = (h ^ (h >>> 16)) >>> 0;
          fn(gx * size, gy * size, h);
        }
    };
    const S = (x: number, y: number) => [(x - x0) * z, (y - y0) * z] as const;
    c.save();
    if (map === "strandzha") {
      // rising embers
      c.globalCompositeOperation = "lighter";
      cells(150, (cx, cy, h) => {
        for (let k = 0; k < (low ? 1 : 2); k++) {
          const hh = (h >>> (k * 7)) & 1023;
          const T = 3.5 + (hh % 30) / 10;
          const ph = (t / T + hh / 1023) % 1;
          const wx = cx + (hh % 150) + Math.sin(t * 1.4 + hh) * 10;
          const wy = cy + 150 - ph * 280;
          const [sx, sy] = S(wx, wy);
          const a = Math.sin(ph * Math.PI) * (0.55 + 0.35 * dk);
          const r = (1.2 + (hh % 3) * 0.5) * z;
          c.fillStyle = `rgba(255,140,40,${a * 0.25})`;
          c.beginPath();
          c.arc(sx, sy, r * 3.2, 0, Math.PI * 2);
          c.fill();
          c.fillStyle = hh % 2 ? `rgba(255,200,90,${a})` : `rgba(255,120,40,${a})`;
          c.beginPath();
          c.arc(sx, sy, r, 0, Math.PI * 2);
          c.fill();
        }
      });
      c.globalCompositeOperation = "source-over";
      // low smoke drifting through the oaks
      if (!low)
        cells(460, (cx, cy, h) => {
          const wx = cx + (h % 460) + ((t * 14 + (h % 300)) % 460) - 230;
          const wy = cy + ((h >>> 9) % 460);
          const [sx, sy] = S(wx, wy);
          const g = c.createRadialGradient(sx, sy, 0, sx, sy, 170 * z);
          g.addColorStop(0, "rgba(150,140,130,0.13)");
          g.addColorStop(1, "rgba(150,140,130,0)");
          c.fillStyle = g;
          c.fillRect(sx - 170 * z, sy - 170 * z, 340 * z, 340 * z);
        });
      const v = c.createRadialGradient(this.w / 2, this.h / 2, Math.min(this.w, this.h) * 0.35, this.w / 2, this.h / 2, Math.max(this.w, this.h) * 0.75);
      v.addColorStop(0, "rgba(60,20,0,0)");
      v.addColorStop(1, "rgba(60,20,0,0.35)");
      c.fillStyle = v;
      c.fillRect(0, 0, this.w, this.h);
    } else if (map === "rodopi") {
      // water dripping from the cave roof: a falling streak, then a splash ring
      cells(240, (cx, cy, h) => {
        const T = 2.2 + (h % 20) / 10;
        const ph = (t / T + (h % 1000) / 1000) % 1;
        const wx = cx + (h % 240);
        const wy = cy + ((h >>> 8) % 240);
        const [sx, sy] = S(wx, wy);
        if (ph < 0.55) {
          const k = ph / 0.55;
          const fy = sy - (1 - k) * 90 * z;
          c.strokeStyle = `rgba(160,200,255,${0.25 + 0.5 * k})`;
          c.lineWidth = 1.5 * z;
          c.beginPath();
          c.moveTo(sx, fy - 8 * z);
          c.lineTo(sx, fy);
          c.stroke();
        } else if (ph < 0.8) {
          const k = (ph - 0.55) / 0.25;
          c.strokeStyle = `rgba(160,200,255,${0.6 * (1 - k)})`;
          c.lineWidth = 1.2 * z;
          c.beginPath();
          c.ellipse(sx, sy, (4 + k * 16) * z, (2 + k * 6) * z, 0, 0, Math.PI * 2);
          c.stroke();
        }
      });
      // dust motes in the lamp light
      if (!low) {
        c.globalCompositeOperation = "lighter";
        cells(130, (cx, cy, h) => {
          const wx = cx + (h % 130) + Math.sin(t * 0.4 + h) * 20;
          const wy = cy + ((h >>> 7) % 130) + Math.cos(t * 0.33 + h) * 16;
          const [sx, sy] = S(wx, wy);
          c.fillStyle = `rgba(200,210,255,${0.12 + 0.1 * Math.sin(t * 2 + h)})`;
          c.fillRect(sx, sy, 1.6 * z, 1.6 * z);
        });
        c.globalCompositeOperation = "source-over";
      }
    } else {
      // foam washing over the wet sand
      cells(320, (cx, cy, h) => {
        const T = 5 + (h % 30) / 10;
        const ph = (t / T + (h % 1000) / 1000) % 1;
        const wx = cx + (h % 320) + ph * 60;
        const wy = cy + ((h >>> 9) % 320);
        const [sx, sy] = S(wx, wy);
        const a = Math.sin(ph * Math.PI) * 0.4;
        const w = (50 + (h % 40)) * z;
        c.strokeStyle = `rgba(255,255,250,${a})`;
        c.lineWidth = 2.2 * z;
        c.beginPath();
        c.moveTo(sx - w, sy);
        c.bezierCurveTo(sx - w * 0.4, sy - 10 * z, sx + w * 0.4, sy + 8 * z, sx + w, sy - 2 * z);
        c.stroke();
        c.fillStyle = `rgba(120,170,200,${a * 0.25})`;
        c.beginPath();
        c.ellipse(sx, sy + 6 * z, w, 9 * z, 0, 0, Math.PI * 2);
        c.fill();
      });
      // the wind carrying sand
      if (!low)
        cells(200, (cx, cy, h) => {
          const ph = (t * 0.6 + (h % 1000) / 1000) % 1;
          const wx = cx + ph * 400 - 100;
          const wy = cy + ((h >>> 6) % 200);
          const [sx, sy] = S(wx, wy);
          c.strokeStyle = `rgba(255,240,210,${0.18 * Math.sin(ph * Math.PI)})`;
          c.lineWidth = 1 * z;
          c.beginPath();
          c.moveTo(sx, sy);
          c.lineTo(sx + 26 * z, sy - 2 * z);
          c.stroke();
        });
      // gulls in the sky (by day)
      if (dk < 0.5)
        for (let i = 0; i < 3; i++) {
          const sp = 40 + i * 12;
          const gx = ((t * sp + i * 500) % (this.w + 200)) - 100;
          const gy = 60 + i * 50 + Math.sin(t * 0.8 + i) * 14;
          const fl = Math.sin(t * 7 + i * 2) * 5;
          c.strokeStyle = `rgba(250,250,255,${0.8 * (1 - dk * 2)})`;
          c.lineWidth = 2;
          c.beginPath();
          c.moveTo(gx - 10, gy - fl);
          c.quadraticCurveTo(gx - 5, gy - 6, gx, gy);
          c.quadraticCurveTo(gx + 5, gy - 6, gx + 10, gy - fl);
          c.stroke();
        }
      const v = c.createRadialGradient(this.w / 2, this.h / 2, Math.min(this.w, this.h) * 0.4, this.w / 2, this.h / 2, Math.max(this.w, this.h) * 0.75);
      v.addColorStop(0, "rgba(20,60,90,0)");
      v.addColorStop(1, "rgba(20,60,90,0.28)");
      c.fillStyle = v;
      c.fillRect(0, 0, this.w, this.h);
    }
    c.restore();
  }

  draw(v: RView, o: DrawOpts, dt: number) {
    const main = this.c;
    let c = main;
    this.clock += dt;
    this.adapt(dt);
    // hard caps: a screen full of sparks / numbers costs more than it shows
    const pcap = this.lowFx ? 300 : 650;
    if (this.particles.length > pcap) this.particles.splice(0, this.particles.length - pcap);
    const tcap = this.lowFx ? 25 : 55;
    if (this.texts.length > tcap) this.texts.splice(0, this.texts.length - tcap);
    if (this.bolts.length > 50) this.bolts.splice(0, this.bolts.length - 50);
    // 3D: a bit further out (the models are bigger than the old pictures); both layers use the same zoom
    const z = this.zoom * (o.three ? THREE_ZOOM : 1);
    this.zNow = z;
    let camX = o.camX;
    let camY = o.camY;
    this.shakeX = 0;
    this.shakeY = 0;
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt);
      this.shakeX = (Math.random() - 0.5) * 18 * this.shake;
      this.shakeY = (Math.random() - 0.5) * 18 * this.shake;
      camX += this.shakeX;
      camY += this.shakeY;
    }
    const halfW = this.w / 2 / z;
    const halfH = this.h / 2 / z;
    const x0 = camX - halfW;
    const y0 = camY - halfH;
    const x1 = camX + halfW;
    const y1 = camY + halfH;
    const onScreen = (x: number, y: number, m: number) => x > x0 - m && x < x1 + m && y > y0 - m && y < y1 + m;

    const T = !!o.three;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, this.canvas.width, this.canvas.height);
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    // ground
    const map = o.map ?? "polyana";
    if (!this.pattern || this.patternMap !== map) {
      this.pattern = c.createPattern(groundTile(map), "repeat");
      this.patternMap = map;
    }
    c.save();
    c.scale(z, z);
    c.translate(-x0, -y0);
    if (this.pattern && !T) {
      c.fillStyle = this.pattern;
      c.fillRect(x0, y0, x1 - x0, y1 - y0);
    }

    // scenery from a hash of the 220-px cell
    const DC = 220;
    this.decorLights.length = 0;
    if (!T) for (let gx = Math.floor((x0 - 60) / DC); gx <= Math.floor((x1 + 60) / DC); gx++) {
      for (let gy = Math.floor((y0 - 80) / DC); gy <= Math.floor((y1 + 80) / DC); gy++) {
        let h = (gx * 73856093) ^ (gy * 19349663);
        h = (h ^ (h >>> 13)) * 1274126177;
        h = (h ^ (h >>> 16)) >>> 0;
        // the new maps are fuller (and their things come in little groups: a second one next to the first)
        const own0 = DECOR_BY_MAP[map];
        if (h % 100 > (own0 ? 42 : 26)) continue;
        const kind = (h >>> 8) % 9;
        // (2026-12-03) the new maps have their own scenery
        const own = DECOR_BY_MAP[map];
        const k = own ? own[kind]! : kind >= 6 ? 5 : kind; // flowers more often
        const sp = decorSprite(k);
        // (2026-12-03) glowing scenery lights up the dark (ember pits, crystals, mushrooms)
        if (k === 11 || k === 21 || k === 22) this.decorLights.push(gx * DC + ((h >>> 4) % 160) + 30, gy * DC + ((h >>> 12) % 160) + 30, k === 11 ? 230 : 170);
        const dx = gx * DC + ((h >>> 4) % 160) + 30;
        const dy = gy * DC + ((h >>> 12) % 160) + 30;
        c.drawImage(sp, dx - sp.width / 4, dy - sp.height / 4, sp.width / 2, sp.height / 2);
      }
    }

    // 🪨 the boss arena: dark outside, a ring of stones
    const A = v.arena;
    if (A && onScreen(A.x, A.y, A.r + 40)) {
      c.beginPath();
      c.rect(x0 - 100, y0 - 100, x1 - x0 + 200, y1 - y0 + 200);
      c.moveTo(A.x + A.r, A.y);
      c.arc(A.x, A.y, A.r, 0, Math.PI * 2, true);
      c.fillStyle = "rgba(10,6,4,0.45)";
      c.fill();
      c.beginPath();
      c.arc(A.x, A.y, A.r, 0, Math.PI * 2);
      c.strokeStyle = `rgba(255,120,60,${0.35 + 0.15 * Math.sin(this.clock * 3)})`;
      c.lineWidth = 5;
      c.stroke();
      const n = Math.round((Math.PI * 2 * A.r) / 46);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const sx = A.x + Math.cos(a) * (A.r + 10);
        const sy = A.y + Math.sin(a) * (A.r + 10);
        if (!onScreen(sx, sy, 30)) continue;
        const s = 11 + ((i * 7) % 5);
        c.beginPath();
        c.ellipse(sx, sy + 4, s * 1.1, s * 0.5, 0, 0, Math.PI * 2);
        c.fillStyle = "rgba(0,0,0,0.3)";
        c.fill();
        c.beginPath();
        c.ellipse(sx, sy - s * 0.3, s, s * 0.8, a, 0, Math.PI * 2);
        c.fillStyle = i % 3 ? "#7d766c" : "#8f887c";
        c.fill();
        c.strokeStyle = "rgba(20,12,8,0.8)";
        c.lineWidth = 1.5;
        c.stroke();
      }
    }

    // marks: the shrine under everything, warnings later (above our own attacks)
    const drawMark = (m: RView["marks"][number]) => {
      if (m.kind === MK.shrine) {
        c.beginPath();
        c.arc(m.x, m.y, m.r, 0, Math.PI * 2);
        c.fillStyle = "rgba(255,220,120,0.12)";
        c.fill();
        c.setLineDash([8, 6]);
        c.strokeStyle = "rgba(255,220,120,0.8)";
        c.lineWidth = 2;
        c.stroke();
        c.setLineDash([]);
        if (m.p > 0) {
          c.beginPath();
          c.arc(m.x, m.y, m.r + 6, -Math.PI / 2, -Math.PI / 2 + m.p * Math.PI * 2);
          c.strokeStyle = "#ffe27a";
          c.lineWidth = 5;
          c.stroke();
        }
        if (!T) {
          const sp = shrineSprite();
          c.drawImage(sp, m.x - sp.width / 4, m.y - sp.height / 2 + 6, sp.width / 2, sp.height / 2);
        }
      } else if (m.kind === MK.wisp) {
        // ✨ a will-o'-the-wisp: a pale blue flame bobbing above the grass with a soft halo and a tail of sparks
        const t = this.clock;
        const bob = Math.sin(t * 3 + m.x * 0.01) * 6;
        const y = m.y - 26 + bob;
        const g = c.createRadialGradient(m.x, y, 2, m.x, y, 46);
        g.addColorStop(0, "rgba(220,245,255,0.95)");
        g.addColorStop(0.25, "rgba(120,200,255,0.55)");
        g.addColorStop(1, "rgba(80,140,255,0)");
        c.fillStyle = g;
        c.beginPath();
        c.arc(m.x, y, 46, 0, Math.PI * 2);
        c.fill();
        c.save();
        c.translate(m.x, y);
        const fl = 1 + Math.sin(t * 11 + m.y) * 0.12;
        c.beginPath();
        c.moveTo(0, -16 * fl);
        c.bezierCurveTo(8, -6, 9, 6, 0, 9);
        c.bezierCurveTo(-9, 6, -8, -6, 0, -16 * fl);
        c.fillStyle = "#cdeeff";
        c.fill();
        c.beginPath();
        c.ellipse(0, 2, 3.5, 5, 0, 0, Math.PI * 2);
        c.fillStyle = "#ffffff";
        c.fill();
        c.restore();
        c.fillStyle = "rgba(0,0,0,0.22)";
        c.beginPath();
        c.ellipse(m.x, m.y + 6, 10, 3.5, 0, 0, Math.PI * 2);
        c.fill();
        if (!this.lowFx && Math.random() < 0.5) this.particles.push({ x: m.x + (Math.random() - 0.5) * 12, y: y + 6, vx: (Math.random() - 0.5) * 20, vy: 10 + Math.random() * 20, life: 0.7, max: 0.7, col: Math.random() < 0.5 ? "#9fd8ff" : "#e6f7ff", size: 2 });
      } else if (m.kind === MK.fire) {
        // 🔥 an old fireplace: a ring of stones + logs; lit = flames
        c.save();
        c.translate(m.x, m.y);
        c.beginPath();
        c.arc(0, 0, m.r, 0, Math.PI * 2);
        c.fillStyle = m.p >= 1 ? "rgba(255,150,40,0.16)" : "rgba(255,200,120,0.07)";
        c.fill();
        if (m.p < 1) {
          c.setLineDash([6, 6]);
          c.strokeStyle = "rgba(255,190,90,0.7)";
          c.lineWidth = 2;
          c.stroke();
          c.setLineDash([]);
        }
        for (let i = 0; i < 9; i++) {
          const a = (i / 9) * Math.PI * 2;
          c.beginPath();
          c.ellipse(Math.cos(a) * 17, Math.sin(a) * 11 + 4, 5, 4, 0, 0, Math.PI * 2);
          c.fillStyle = "#7d766c";
          c.fill();
          c.strokeStyle = "#2a241e";
          c.lineWidth = 1.2;
          c.stroke();
        }
        c.strokeStyle = "#5a3a1e";
        c.lineWidth = 5;
        c.beginPath();
        c.moveTo(-10, 6);
        c.lineTo(10, 0);
        c.moveTo(-10, 0);
        c.lineTo(10, 6);
        c.stroke();
        if (m.p >= 1) {
          for (let i = 0; i < 3; i++) {
            const h = 22 + Math.sin(this.clock * 9 + i * 2) * 5 - i * 5;
            c.beginPath();
            c.moveTo(-8 + i * 3, 2);
            c.quadraticCurveTo(-10 + i * 4, -h * 0.5, i * 2 - 2, -h);
            c.quadraticCurveTo(8 - i * 2, -h * 0.5, 8 - i * 3, 2);
            c.fillStyle = ["#ff6a1a", "#ffb02e", "#fff2a0"][i]!;
            c.fill();
          }
        } else if (m.p > 0) {
          c.beginPath();
          c.arc(0, 0, m.r + 6, -Math.PI / 2, -Math.PI / 2 + m.p * Math.PI * 2);
          c.strokeStyle = "#ffb02e";
          c.lineWidth = 5;
          c.stroke();
        }
        c.restore();
      } else if (m.kind === MK.deal) {
        // ⚖️ the crossroads: a dark altar on two crossing roads, red runes, fills while you stand in it
        c.save();
        c.translate(m.x, m.y);
        c.fillStyle = "rgba(60,40,30,0.55)";
        c.fillRect(-m.r * 1.6, -9, m.r * 3.2, 18);
        c.fillRect(-9, -m.r * 1.6, 18, m.r * 3.2);
        c.beginPath();
        c.arc(0, 0, m.r, 0, Math.PI * 2);
        c.fillStyle = "rgba(120,10,30,0.18)";
        c.fill();
        c.setLineDash([6, 8]);
        c.lineDashOffset = -this.clock * 20;
        c.strokeStyle = "rgba(255,70,90,0.85)";
        c.lineWidth = 2;
        c.stroke();
        c.setLineDash([]);
        for (let i = 0; i < 6; i++) {
          const a = this.clock * 0.6 + (i / 6) * Math.PI * 2;
          c.fillStyle = `rgba(255,90,110,${0.5 + 0.4 * Math.sin(this.clock * 3 + i)})`;
          c.font = "bold 14px serif";
          c.textAlign = "center";
          c.fillText("ᛉᚦᛟᛞᛗᚱ"[i]!, Math.cos(a) * (m.r - 10), Math.sin(a) * (m.r - 10) + 5);
        }
        // the altar stone + a pair of scales
        c.fillStyle = "#2a2224";
        c.strokeStyle = "#0d0a0b";
        c.lineWidth = 2;
        c.fillRect(-20, -14, 40, 24);
        c.strokeRect(-20, -14, 40, 24);
        c.strokeStyle = "#d8b25a";
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(0, -14);
        c.lineTo(0, -40);
        const tilt = Math.sin(this.clock * 1.5) * 4;
        c.moveTo(-18, -36 - tilt);
        c.lineTo(18, -36 + tilt);
        c.stroke();
        for (const s of [-1, 1]) {
          c.beginPath();
          c.arc(s * 18, -28 + s * tilt, 7, 0, Math.PI);
          c.stroke();
        }
        c.beginPath();
        c.arc(0, 0, m.r + 6, -Math.PI / 2, -Math.PI / 2 + m.p * Math.PI * 2);
        c.strokeStyle = "#ff4d6a";
        c.lineWidth = 5;
        if (m.p > 0) c.stroke();
        c.restore();
      } else if (m.kind === MK.portal) {
        // 🌀 the portal of the giant: swirling rings, fills while you stand in it
        for (let i = 0; i < 4; i++) {
          const a0 = this.clock * (2 + i * 0.6) * (i % 2 ? -1 : 1);
          c.beginPath();
          c.ellipse(m.x, m.y, m.r * (1 - i * 0.18), m.r * (1 - i * 0.18) * 0.8, 0, a0, a0 + 4.2);
          c.strokeStyle = `rgba(${i % 2 ? "190,120,255" : "120,200,255"},${0.85 - i * 0.15})`;
          c.lineWidth = 4 - i * 0.6;
          c.stroke();
        }
        c.beginPath();
        c.ellipse(m.x, m.y, m.r, m.r * 0.8, 0, 0, Math.PI * 2);
        c.fillStyle = `rgba(120,60,200,${0.16 + Math.sin(this.clock * 3) * 0.05})`;
        c.fill();
        if (m.p > 0) {
          c.beginPath();
          c.arc(m.x, m.y, m.r + 8, -Math.PI / 2, -Math.PI / 2 + m.p * Math.PI * 2);
          c.strokeStyle = "#e0b0ff";
          c.lineWidth = 6;
          c.stroke();
        }
      } else if (m.kind === MK.jar) {
        // 🫙 a jar of pickles falling (its shadow grows where it lands)
        const k = m.r / 54;
        c.beginPath();
        c.arc(m.x, m.y, m.r * (0.35 + 0.65 * m.p), 0, Math.PI * 2);
        c.fillStyle = `rgba(40,30,10,${0.2 + 0.3 * m.p})`;
        c.fill();
        c.beginPath();
        c.arc(m.x, m.y, m.r, 0, Math.PI * 2);
        c.strokeStyle = `rgba(255,${(170 - 100 * m.p) | 0},60,${0.65 + 0.35 * m.p})`;
        c.lineWidth = 2.5;
        c.setLineDash([7, 5]);
        c.stroke();
        c.setLineDash([]);
        c.save();
        c.translate(m.x, m.y - (1 - m.p) * 260 - 14 * k);
        c.rotate(m.p * 5 + m.x * 0.01);
        c.scale(k, k);
        c.fillStyle = "rgba(170,220,190,0.75)";
        c.strokeStyle = "rgba(30,50,40,0.9)";
        c.lineWidth = 1.5;
        c.beginPath();
        c.roundRect(-10, -12, 20, 26, 5);
        c.fill();
        c.stroke();
        c.fillStyle = "#4f8a2a";
        for (const [x, y] of [[-4, 0], [4, 5], [-3, 8], [3, -4]] as [number, number][]) {
          c.beginPath();
          c.ellipse(x, y, 2.6, 5, 0.4, 0, Math.PI * 2);
          c.fill();
        }
        c.fillStyle = "#d33a2c";
        c.fillRect(-11, -17, 22, 6);
        c.fillStyle = "#fff";
        for (let x = -9; x < 10; x += 6) c.fillRect(x, -17, 3, 3);
        c.fillStyle = "rgba(255,255,255,0.5)";
        c.fillRect(-7, -9, 3, 16);
        c.restore();
      } else if (m.kind === MK.brine) {
        // the sticky pickle brine on the ground
        c.beginPath();
        c.ellipse(m.x, m.y, m.r, m.r * 0.72, 0, 0, Math.PI * 2);
        c.fillStyle = `rgba(190,200,60,${0.32 * m.p})`;
        c.fill();
        c.strokeStyle = `rgba(230,240,120,${0.5 * m.p})`;
        c.lineWidth = 2;
        c.stroke();
        c.fillStyle = `rgba(90,140,30,${0.8 * m.p})`;
        for (let i = 0; i < 3; i++) {
          const a = i * 2.1 + m.x * 0.05;
          c.beginPath();
          c.ellipse(m.x + Math.cos(a) * m.r * 0.45, m.y + Math.sin(a) * m.r * 0.3, 3, 6, a, 0, Math.PI * 2);
          c.fill();
        }
      } else if (m.kind === MK.hoe || m.kind === MK.broom) {
        // ⛏️ the hoe's strip / 🧹 the broom's flight path
        const a = (m as { a?: number }).a ?? 0;
        const L = m.kind === MK.hoe ? HOE_LEN : BROOM_LEN;
        c.save();
        c.translate(m.x, m.y);
        c.rotate(a);
        c.fillStyle = m.kind === MK.hoe ? `rgba(150,70,20,${0.14 + 0.26 * m.p})` : `rgba(255,40,30,${0.1 + 0.22 * m.p})`;
        c.fillRect(0, -m.r, L, m.r * 2);
        c.fillStyle = m.kind === MK.hoe ? `rgba(255,140,60,${0.25 + 0.3 * m.p})` : `rgba(255,120,80,${0.2 + 0.25 * m.p})`;
        c.fillRect(0, -m.r, L * m.p, m.r * 2);
        c.setLineDash([12, 8]);
        c.strokeStyle = m.kind === MK.hoe ? `rgba(255,150,60,${0.6 + 0.4 * m.p})` : `rgba(255,80,60,${0.5 + 0.45 * m.p})`;
        c.lineWidth = 2.5;
        c.strokeRect(0, -m.r, L, m.r * 2);
        c.setLineDash([]);
        c.rotate(-a);
        c.font = "bold 26px sans-serif";
        c.textAlign = "center";
        c.fillText(m.kind === MK.hoe ? "⛏️" : "🧹", Math.cos(a) * (L + 22), Math.sin(a) * (L + 22) + 9);
        c.restore();
      } else if (m.kind === MK.hail) {
        c.beginPath();
        c.arc(m.x, m.y, m.r * (0.4 + 0.6 * m.p), 0, Math.PI * 2);
        c.fillStyle = `rgba(60,10,20,${0.25 + 0.35 * m.p})`;
        c.fill();
        c.beginPath();
        c.arc(m.x, m.y, m.r, 0, Math.PI * 2);
        c.strokeStyle = `rgba(255,${(120 - 80 * m.p) | 0},70,${0.7 + 0.3 * m.p})`;
        c.lineWidth = 2.5;
        c.setLineDash([7, 5]);
        c.stroke();
        c.setLineDash([]);
      } else if (m.kind === MK.acid) {
        c.beginPath();
        c.arc(m.x, m.y, m.r * (0.3 + 0.7 * m.p), 0, Math.PI * 2);
        c.fillStyle = `rgba(110,200,40,${0.18 + 0.3 * m.p})`;
        c.fill();
        c.beginPath();
        c.arc(m.x, m.y, m.r, 0, Math.PI * 2);
        c.strokeStyle = `rgba(190,255,70,${0.7 + 0.3 * m.p})`;
        c.lineWidth = 2.5;
        c.setLineDash([7, 5]);
        c.stroke();
        c.setLineDash([]);
      } else if (m.kind === MK.safe) {
        // ✚ a light circle: get IN (the poison bursts everywhere else)
        c.beginPath();
        c.arc(m.x, m.y, m.r, 0, Math.PI * 2);
        c.fillStyle = `rgba(255,255,220,${0.16 + 0.12 * Math.sin(this.clock * 6)})`;
        c.fill();
        c.strokeStyle = "rgba(240,255,200,0.95)";
        c.lineWidth = 4;
        c.stroke();
        c.beginPath();
        c.arc(m.x, m.y, m.r + 8, -Math.PI / 2, -Math.PI / 2 + m.p * Math.PI * 2);
        c.strokeStyle = "#ffe27a";
        c.lineWidth = 4;
        c.stroke();
        c.font = "bold 22px sans-serif";
        c.textAlign = "center";
        c.fillStyle = "rgba(255,255,230,0.9)";
        c.fillText("✚", m.x, m.y + 8);
      } else if (m.kind === MK.target || m.kind === MK.share) {
        // 🎯 the marked one runs off / 🤝 stand in it together
        const mk = m.kind === MK.target;
        c.beginPath();
        c.arc(m.x, m.y, m.r, 0, Math.PI * 2);
        c.fillStyle = mk ? `rgba(255,60,40,${0.08 + 0.2 * m.p})` : `rgba(255,210,80,${0.1 + 0.2 * m.p})`;
        c.fill();
        c.setLineDash(mk ? [10, 7] : []);
        c.strokeStyle = mk ? "rgba(255,90,60,0.95)" : "rgba(255,220,110,0.95)";
        c.lineWidth = 4;
        c.stroke();
        c.setLineDash([]);
        c.beginPath();
        c.arc(m.x, m.y, m.r * m.p, 0, Math.PI * 2);
        c.strokeStyle = "rgba(255,255,255,0.7)";
        c.lineWidth = 2;
        c.stroke();
        c.font = "bold 26px sans-serif";
        c.textAlign = "center";
        c.fillText(mk ? "🎯" : "🤝", m.x, m.y - m.r - 8);
      } else if (m.kind === MK.lane) {
        // 🐺 a lane a shadow will run down
        const a = (m as { a?: number }).a ?? 0;
        c.save();
        c.translate(m.x, m.y);
        c.rotate(a);
        c.fillStyle = `rgba(255,30,30,${0.1 + 0.25 * m.p})`;
        c.fillRect(0, -m.r, 1600, m.r * 2);
        c.setLineDash([14, 9]);
        c.strokeStyle = `rgba(255,70,50,${0.5 + 0.45 * m.p})`;
        c.lineWidth = 2.5;
        c.strokeRect(0, -m.r, 1600, m.r * 2);
        c.setLineDash([]);
        c.restore();
      } else if (m.kind === MK.leap || m.kind === MK.nova) {
        // a red warning that fills up: get out!
        c.beginPath();
        c.arc(m.x, m.y, m.r, 0, Math.PI * 2);
        c.fillStyle = `rgba(255,40,30,${0.1 + 0.25 * m.p})`;
        c.fill();
        c.setLineDash([10, 7]);
        c.strokeStyle = `rgba(255,80,60,${0.6 + 0.4 * m.p})`;
        c.lineWidth = 3;
        c.stroke();
        c.setLineDash([]);
        c.beginPath();
        c.arc(m.x, m.y, m.r * m.p, 0, Math.PI * 2);
        c.strokeStyle = "rgba(255,200,120,0.8)";
        c.lineWidth = 2;
        c.stroke();
      } else if (m.kind === MK.tongue) {
        // the mimic's tongue: exactly as long (380) and as wide as what it hits
        const a = (m as { a?: number }).a ?? 0;
        c.save();
        c.translate(m.x, m.y);
        c.rotate(a);
        c.fillStyle = `rgba(255,60,120,${0.14 + 0.24 * m.p})`;
        c.fillRect(0, -m.r, 380 * (0.25 + 0.75 * m.p), m.r * 2);
        c.strokeStyle = `rgba(255,90,140,${0.5 + 0.4 * m.p})`;
        c.lineWidth = 2;
        c.strokeRect(0, -m.r, 380, m.r * 2);
        c.restore();
      } else if (m.kind === MK.charge) {
        const a = (m as { a?: number }).a ?? 0;
        c.save();
        c.translate(m.x, m.y);
        c.rotate(a);
        c.fillStyle = `rgba(255,30,30,${0.12 + 0.22 * m.p})`;
        c.fillRect(0, -m.r, 480, m.r * 2);
        c.setLineDash([12, 8]);
        c.strokeStyle = `rgba(255,70,50,${0.5 + 0.4 * m.p})`;
        c.lineWidth = 2;
        c.strokeRect(0, -m.r, 480, m.r * 2);
        c.setLineDash([]);
        c.restore();
      }
    };
    for (const m of v.marks) if (m.kind === MK.shrine || m.kind === MK.portal || m.kind === MK.deal || m.kind === MK.fire) drawMark(m);
    // 🛒 Дядо Добри's cart (a = direction, p = 1 when he has stopped)
    for (const m of v.marks) if (m.kind === MK.merchant && onScreen(m.x, m.y, 220)) drawMerchant(c, m.x, m.y, ((m as { a?: number }).a ?? 1) < 0 ? -1 : 1, m.p >= 0.5, this.clock);

    // ground cracks (Баткан's punch)
    for (let i = this.cracks.length - 1; i >= 0; i--) {
      const k = this.cracks[i]!;
      k.life -= dt;
      if (k.life <= 0) {
        this.cracks.splice(i, 1);
        continue;
      }
      c.globalAlpha = Math.min(1, k.life);
      c.beginPath();
      c.moveTo(k.x, k.y);
      for (let j = 0; j < k.pts.length; j += 2) c.lineTo(k.x + k.pts[j]!, k.y + k.pts[j + 1]!);
      c.strokeStyle = "#1e140c";
      c.lineWidth = 3;
      c.stroke();
      c.strokeStyle = "rgba(255,150,60,0.6)";
      c.lineWidth = 1;
      c.stroke();
      c.globalAlpha = 1;
    }

    // 💎 relics: a pillar of light (also over the 3D layer)
    for (const g of v.gems) {
      const item = isItemGem(g.k);
      if ((g.k !== GK.relic && !(item && g.k !== GK.item)) || !onScreen(g.x, g.y, 40)) continue;
      if (item) {
        // 🎒 a magic+ item: a short pillar in its rarity colour
        const col = ["", "136,136,255", "255,255,119", "224,120,44", "255,61,127", "63,220,90"][itemGemRarity(g.k)]!;
        const h = 90 + Math.sin(this.clock * 3 + g.x) * 8;
        const gr = c.createLinearGradient(0, g.y - h, 0, g.y);
        gr.addColorStop(0, `rgba(${col},0)`);
        gr.addColorStop(1, `rgba(${col},0.5)`);
        c.fillStyle = gr;
        c.fillRect(g.x - 6, g.y - h, 12, h);
        continue;
      }
      const h = 150 + Math.sin(this.clock * 3) * 12;
      const gr = c.createLinearGradient(0, g.y - h, 0, g.y);
      gr.addColorStop(0, "rgba(190,120,255,0)");
      gr.addColorStop(1, "rgba(200,140,255,0.55)");
      c.fillStyle = gr;
      c.fillRect(g.x - 9, g.y - h, 18, h);
      c.beginPath();
      c.ellipse(g.x, g.y, 26 + Math.sin(this.clock * 5) * 3, 11, 0, 0, Math.PI * 2);
      c.fillStyle = "rgba(190,120,255,0.25)";
      c.fill();
    }

    // gems & pickups
    if (!T) for (const g of v.gems) {
      if (!onScreen(g.x, g.y, 20)) continue;
      const sp = pickupSprite(g.k);
      if (!sp) continue;
      const bob = g.k >= GK.food ? Math.sin(this.clock * 4 + g.x) * 2 : 0;
      if (g.k === GK.chest) {
        c.beginPath();
        c.arc(g.x, g.y, 22 + Math.sin(this.clock * 5) * 3, 0, Math.PI * 2);
        c.fillStyle = "rgba(255,210,80,0.18)";
        c.fill();
      }
      c.drawImage(sp, g.x - sp.width / 4, g.y - sp.height / 4 + bob, sp.width / 2, sp.height / 2);
    }

    // ── our own attacks: on a layer of their own when the player made them see-through ──
    const fa = Math.max(0, Math.min(1, o.fxAlpha ?? 1));
    if (fa < 0.999) {
      if (!this.layer) this.layer = document.createElement("canvas");
      const L = this.layer;
      if (L.width !== this.canvas.width || L.height !== this.canvas.height) {
        L.width = this.canvas.width;
        L.height = this.canvas.height;
      }
      const lc = L.getContext("2d")!;
      lc.setTransform(1, 0, 0, 1, 0, 0);
      lc.clearRect(0, 0, L.width, L.height);
      const k = this.dpr * z;
      lc.setTransform(k, 0, 0, k, -x0 * k, -y0 * k);
      c = lc;
    }

    // Стана's herb cloud + Баткан's whirlwind on the ground
    for (const p of v.players) {
      if (p.dead) continue;
      if (p.herbs) {
        const R = 230 * ((p.sv?.n ?? 0) >= 6 && p.hero === "stana" ? 2 : 1);
        const g = c.createRadialGradient(p.x, p.y, 20, p.x, p.y, R);
        g.addColorStop(0, "rgba(120,200,60,0.05)");
        g.addColorStop(0.75, "rgba(110,190,50,0.16)");
        g.addColorStop(1, "rgba(90,160,40,0)");
        c.fillStyle = g;
        c.beginPath();
        c.ellipse(p.x, p.y, R, R * 0.85, 0, 0, Math.PI * 2);
        c.fill();
        for (let i = 0; i < 9; i++) {
          const a = this.clock * 0.7 + i * 0.7;
          const rr = R * (0.35 + ((i * 37) % 10) / 16);
          c.globalAlpha = 0.5;
          c.fillStyle = i % 2 ? "#7ac04a" : "#b8e07a";
          c.save();
          c.translate(p.x + Math.cos(a) * rr, p.y + Math.sin(a) * rr * 0.8);
          c.rotate(a * 2);
          c.beginPath();
          c.ellipse(0, 0, 7, 3, 0, 0, Math.PI * 2);
          c.fill();
          c.restore();
        }
        c.globalAlpha = 1;
      }
      if ((p.sv?.n ?? 0) >= 4) this.setGround(c, p, dt);
      if (p.skillT > 0 && p.hero === "strahil") {
        // a dusty whirl + two big axes spinning round him
        const R = 175;
        for (let i = 0; i < 4; i++) {
          const a0 = -this.clock * 14 + i * 1.6;
          c.beginPath();
          c.ellipse(p.x, p.y, R - i * 22, (R - i * 22) * 0.8, 0, a0, a0 + 2.2);
          c.strokeStyle = `rgba(230,210,170,${0.5 - i * 0.1})`;
          c.lineWidth = 6 - i;
          c.stroke();
        }
        const ax = projSprite(PK.bigAxe, 0);
        if (ax) {
          for (let k = 0; k < 2; k++) {
            const a = -this.clock * 14 + k * Math.PI;
            for (let t = 3; t >= 0; t--) {
              const aa = a + t * 0.18;
              c.save();
              c.globalAlpha = t === 0 ? 1 : 0.18;
              c.translate(p.x + Math.cos(aa) * 120, p.y - 8 + Math.sin(aa) * 96);
              c.rotate(aa * 2);
              c.drawImage(ax, -ax.width * 0.4, -ax.height * 0.4, ax.width * 0.8, ax.height * 0.8);
              c.restore();
            }
          }
        }
        if (Math.random() < 0.6) this.particles.push({ x: p.x + (Math.random() - 0.5) * 300, y: p.y + (Math.random() - 0.5) * 240, vx: (Math.random() - 0.5) * 60, vy: -30, life: 0.5, max: 0.5, col: "#c8b48a", size: 3 });
      }
    }

    // auras + fire on the ground
    for (const p of v.players) {
      if (p.dead || !p.auraR) continue;
      const R = p.auraR;
      // a cached glow, gently breathing (it used to be a new gradient + a 48-point wavy path every frame)
      const br = 1 + Math.sin(this.clock * 3) * 0.03;
      c.drawImage(auraGlow(p.auraEvo), p.x - R * br, p.y - R * 0.92 * br, R * 2 * br, R * 1.84 * br);
      // a glowing edge + two stink waves rolling outwards (so you see how far it reaches)
      c.beginPath();
      c.ellipse(p.x, p.y, R * br, R * 0.92 * br, 0, 0, Math.PI * 2);
      c.strokeStyle = p.auraEvo ? `rgba(170,255,140,${0.45 + 0.2 * Math.sin(this.clock * 5)})` : `rgba(255,245,200,${0.35 + 0.15 * Math.sin(this.clock * 5)})`;
      c.lineWidth = 2.5;
      c.stroke();
      if (!this.lowFx)
        for (let k = 0; k < 2; k++) {
          const t = (this.clock * 0.7 + k * 0.5) % 1;
          c.beginPath();
          c.ellipse(p.x, p.y, R * (0.35 + 0.65 * t), R * 0.92 * (0.35 + 0.65 * t), 0, 0, Math.PI * 2);
          c.strokeStyle = p.auraEvo ? `rgba(170,255,140,${0.4 * (1 - t)})` : `rgba(240,235,190,${0.32 * (1 - t)})`;
          c.lineWidth = 6 * (1 - t) + 1;
          c.stroke();
        }
      // garlic heads circling slowly + wisps rising
      const gs = garlicSprite();
      const n = p.auraEvo ? 8 : 5;
      for (let i = 0; i < n; i++) {
        const a = this.clock * 0.9 + (i / n) * Math.PI * 2;
        const gx = p.x + Math.cos(a) * R * 0.86;
        const gy = p.y + Math.sin(a) * R * 0.8;
        const bob = Math.sin(this.clock * 4 + i) * 2;
        c.drawImage(gs, gx - gs.width / 4, gy - gs.height / 4 + bob, gs.width / 2, gs.height / 2);
      }
      for (let i = 0; i < 6; i++) {
        const k = (this.clock * 0.5 + i / 6) % 1;
        const a = i * 1.9 + Math.floor(this.clock * 0.5 + i / 6) * 2.3;
        c.globalAlpha = (1 - k) * 0.35;
        c.fillStyle = p.auraEvo ? "#d8ffc8" : "#fffbe8";
        c.beginPath();
        c.arc(p.x + Math.cos(a) * R * 0.6, p.y + Math.sin(a) * R * 0.5 - k * 30, 4 + k * 6, 0, Math.PI * 2);
        c.fill();
      }
      c.globalAlpha = 1;
    }
    for (const q of v.projs) {
      if (!onScreen(q.x, q.y, q.r + 20)) continue;
      // (plain thin rings: dashed strokes are slow to draw, and with many jacks the screen was a red net)
      if (q.kind === PK.scarecrow) {
        c.beginPath();
        c.arc(q.x, q.y + 10, q.r, 0, Math.PI * 2);
        c.fillStyle = "rgba(255,150,60,0.08)";
        c.fill();
        c.strokeStyle = "rgba(255,170,80,0.3)";
        c.lineWidth = 1.2;
        c.stroke();
      } else if (q.kind === PK.jack) {
        c.beginPath();
        c.arc(q.x, q.y, q.r, 0, Math.PI * 2);
        c.strokeStyle = "rgba(255,90,60,0.32)";
        c.lineWidth = 1.4;
        c.stroke();
      }
    }
    for (const q of v.projs) {
      if (q.kind !== PK.fire && q.kind !== PK.bigFire) continue;
      if (!onScreen(q.x, q.y, q.r)) continue;
      c.drawImage(firePuddle(), q.x - q.r, q.y - q.r * 0.75, q.r * 2, q.r * 1.5);
      for (let i = 0; i < (this.lowFx ? 2 : 6); i++) {
        const a = i * 1.7 + q.id;
        const fx = q.x + Math.cos(a) * q.r * 0.55;
        const fy = q.y + Math.sin(a) * q.r * 0.4;
        const fh = 8 + Math.sin(this.clock * 12 + i + q.id) * 4;
        c.fillStyle = i % 2 ? "rgba(255,200,60,0.8)" : "rgba(255,120,30,0.8)";
        c.beginPath();
        c.moveTo(fx - 4, fy);
        c.quadraticCurveTo(fx, fy - fh * 1.6, fx + 4, fy);
        c.fill();
      }
    }

    // our projectiles (under the enemies, so they stay visible)
    const frame = Math.floor(this.clock * 6) % 2;
    const seen = new Map<number, { x: number; y: number; a: number }>();
    // a swoosh along the circle each orbiting yoke travels
    for (const q of v.projs) {
      if (q.kind !== PK.kob) continue;
      const owner = v.players.reduce<RView["players"][number] | null>((best, p) => (!best || Math.hypot(p.x - q.x, p.y - q.y) < Math.hypot(best.x - q.x, best.y - q.y) ? p : best), null);
      if (!owner) continue;
      const R = Math.hypot(q.x - owner.x, q.y - owner.y);
      const a = Math.atan2(q.y - owner.y, q.x - owner.x);
      const g = c.createConicGradient ? c.createConicGradient(a - 1.9 * 0.6, owner.x, owner.y) : null;
      c.beginPath();
      c.arc(owner.x, owner.y, R, 0, Math.PI * 2);
      c.strokeStyle = "rgba(160,210,255,0.08)";
      c.lineWidth = q.r * 1.6;
      c.stroke();
      const L = 1.9;
      const g2 = c.createConicGradient ? c.createConicGradient(a - L, owner.x, owner.y) : null;
      c.beginPath();
      c.arc(owner.x, owner.y, R, a - L, a);
      if (g2) {
        g2.addColorStop(0, "rgba(90,170,255,0)");
        g2.addColorStop(L / (Math.PI * 2), "rgba(120,200,255,0.55)");
        g2.addColorStop(1, "rgba(90,170,255,0)");
        c.strokeStyle = g2;
      } else c.strokeStyle = "rgba(120,200,255,0.3)";
      c.lineWidth = q.r * 1.3;
      c.stroke();
      c.beginPath();
      c.arc(owner.x, owner.y, R, a - L * 0.6, a);
      if (g) {
        g.addColorStop(0, "rgba(255,250,230,0)");
        g.addColorStop((L * 0.6) / (Math.PI * 2), "rgba(255,250,230,0.7)");
        g.addColorStop(1, "rgba(255,250,230,0)");
        c.strokeStyle = g;
      } else c.strokeStyle = "rgba(255,240,200,0.35)";
      c.lineWidth = 4;
      c.stroke();
    }
    for (const q of v.projs) {
      if (q.kind === PK.fire || q.kind === PK.bigFire || FOE.has(q.kind)) continue;
      if (!onScreen(q.x, q.y, q.r + 30)) continue;
      if (q.kind === PK.slash || q.kind === PK.bigSlash) {
        // a curved blade of light
        const full = q.kind === PK.bigSlash;
        const a0 = full ? q.a - 2.2 : q.a - 1.2;
        const a1 = full ? q.a : q.a + 1.2;
        for (let i = 0; i < 3; i++) {
          c.beginPath();
          c.arc(q.x, q.y, q.r - i * 10, a0, a1);
          c.strokeStyle = full ? `rgba(255,120,80,${0.75 - i * 0.22})` : `rgba(235,245,255,${0.85 - i * 0.25})`;
          c.lineWidth = 7 - i * 2;
          c.stroke();
        }
        continue;
      }
      if (q.kind === PK.tornado) {
        for (let i = 0; i < 5; i++) {
          const rr = q.r * (1 - i * 0.16);
          c.beginPath();
          c.ellipse(q.x + Math.sin(this.clock * 6 + i) * 4, q.y - i * 9, rr, rr * 0.35, 0, q.a + i, q.a + i + 4.5);
          c.strokeStyle = `rgba(200,215,235,${0.7 - i * 0.1})`;
          c.lineWidth = 3;
          c.stroke();
        }
        continue;
      }
      if (q.kind === PK.ring || q.kind === PK.bigRing) {
        const big = q.kind === PK.bigRing;
        for (let i = 0; i < 3; i++) {
          const R = Math.max(1, q.r - i * 10);
          c.beginPath();
          for (let k = 0; k <= 64; k++) {
            const a = (k / 64) * Math.PI * 2;
            const rr = R + Math.sin(a * 14 + this.clock * 18 + i * 2) * (3 - i);
            if (k === 0) c.moveTo(q.x + Math.cos(a) * rr, q.y + Math.sin(a) * rr * 0.9);
            else c.lineTo(q.x + Math.cos(a) * rr, q.y + Math.sin(a) * rr * 0.9);
          }
          c.closePath();
          c.strokeStyle = big ? `rgba(200,150,255,${0.75 - i * 0.22})` : `rgba(255,236,160,${0.7 - i * 0.22})`;
          c.lineWidth = 3.5 - i;
          c.stroke();
        }
        const note = projSprite(PK.note, 0);
        if (note) {
          for (let i = 0; i < 6; i++) {
            const a = (i / 6) * Math.PI * 2 + q.id;
            c.globalAlpha = 0.85;
            c.drawImage(note, q.x + Math.cos(a) * q.r - 5, q.y + Math.sin(a) * q.r * 0.9 - 6, 10, 11);
          }
          c.globalAlpha = 1;
        }
        continue;
      }
      if ((q.kind === PK.bigBanitsa || q.kind === PK.barbell) && !this.lowFx && Math.random() < 0.5) {
        // crumbs / dust behind what rolls
        this.particles.push({ x: q.x + (Math.random() - 0.5) * q.r, y: q.y + q.r * 0.4, vx: (Math.random() - 0.5) * 60, vy: -20 - Math.random() * 40, life: 0.5, max: 0.5, col: q.kind === PK.bigBanitsa ? "#e8b04a" : "#b5a58a", size: 3 });
      }
      if (q.kind === PK.kob) {
        // drops of water flying off the buckets
        if (Math.random() < (this.lowFx ? 0.2 : 0.6)) this.particles.push({ x: q.x + (Math.random() - 0.5) * q.r, y: q.y + 6, vx: (Math.random() - 0.5) * 120, vy: -50 - Math.random() * 80, life: 0.55, max: 0.55, col: Math.random() < 0.3 ? "#ffffff" : "#7cc8ff", size: 2.6 });
      }
      if (q.kind === PK.bee && !this.lowFx) {
        const tl = 10 + q.r * 2;
        const gx = c.createLinearGradient(q.x, q.y, q.x - Math.cos(q.a) * tl, q.y - Math.sin(q.a) * tl);
        gx.addColorStop(0, "rgba(255,210,60,0.7)");
        gx.addColorStop(1, "rgba(255,210,60,0)");
        c.beginPath();
        c.moveTo(q.x, q.y);
        c.lineTo(q.x - Math.cos(q.a) * tl, q.y - Math.sin(q.a) * tl);
        c.strokeStyle = gx;
        c.lineWidth = q.r * 0.9;
        c.stroke();
      }
      if (q.kind === PK.note) {
        const hue = (this.clock * 120 + q.id * 37) % 360;
        c.save();
        c.globalCompositeOperation = "lighter";
        c.fillStyle = `hsla(${hue},90%,65%,0.35)`;
        c.beginPath();
        c.arc(q.x, q.y, q.r * 1.6, 0, Math.PI * 2);
        c.fill();
        c.restore();
        if (!this.lowFx && Math.random() < 0.15) this.particles.push({ x: q.x, y: q.y, vx: (Math.random() - 0.5) * 30, vy: -30, life: 0.4, max: 0.4, col: `hsl(${hue},90%,75%)`, size: 2 });
      }
      const sp = projSprite(q.kind, SIDEWAYS.has(q.kind) ? frame : q.kind === PK.bee ? Math.floor(this.clock * 30 + q.id) % 2 : q.kind === PK.ghostDog ? Math.floor(this.clock * 12 + q.id) % 4 : 0);
      if (!sp) continue;
      const base = PROJ_BASE[q.kind];
      // drawn at most twice its size (a huge area made pigs fill the screen and cost a lot to draw; the hit stays as big)
      const scale = base ? Math.min(2, Math.max(0.6, q.r / base)) : 1;
      const w = (sp.width / 2) * scale;
      const h = (sp.height / 2) * scale;
      // motion trail for spinning things: earlier positions + angles, fading
      if (SPIN_TRAIL.has(q.kind)) {
        const last = this.lowFx || v.projs.length > 160 ? undefined : this.lastPos.get(q.id);
        if (last) {
          for (let k = 3; k >= 1; k--) {
            const t = k / 4;
            c.save();
            c.globalAlpha = 0.22 * (1 - t);
            c.translate(q.x + (last.x - q.x) * t * 2.2, q.y + (last.y - q.y) * t * 2.2);
            c.rotate(q.a - (q.a - last.a) * t * 2.2);
            c.drawImage(sp, -w / 2, -h / 2, w, h);
            c.restore();
          }
        }
        seen.set(q.id, { x: q.x, y: q.y, a: q.a });
      }
      c.save();
      c.translate(q.x, q.y);
      if (SIDEWAYS.has(q.kind) || RUNNERS.has(q.kind)) {
        if (Math.cos(q.a) < 0) c.scale(-1, 1);
      } else if (!UPRIGHT.has(q.kind)) c.rotate(q.a);
      if (q.kind === PK.note) {
        // notes dance: a little swing and a beat
        c.rotate(Math.sin(this.clock * 9 + q.id) * 0.35);
        const b = 1 + Math.sin(this.clock * 14 + q.id) * 0.12;
        c.scale(b, b);
      }
      if (q.kind === PK.eball || q.kind === PK.ebolt) c.globalCompositeOperation = "lighter";
      c.drawImage(sp, -w / 2, -h / 2, w, h);
      c.restore();
    }
    this.lastPos = seen;

    if (c !== main) {
      c = main;
      if (fa > 0.01) {
        c.save();
        c.setTransform(1, 0, 0, 1, 0, 0);
        c.globalAlpha = fa;
        c.drawImage(this.layer!, 0, 0);
        c.restore();
      }
    }

    // ── the enemies' things: always fully visible ──
    if (v.fog) {
      c.fillStyle = `rgba(170,230,30,${0.14 + 0.3 * v.fog})`;
      c.fillRect(x0 - 50, y0 - 50, x1 - x0 + 100, y1 - y0 + 100);
    }
    for (const m of v.marks) if (m.kind !== MK.shrine && m.kind !== MK.portal && m.kind !== MK.deal && m.kind !== MK.fire && m.kind !== MK.merchant) drawMark(m);
    for (const q of v.projs) {
      if (q.kind !== PK.poison || !onScreen(q.x, q.y, q.r + 20)) continue;
      // still arming (q.a < 1): a faint growing spot + a bright ring closing in = "move away", no harm yet
      if (q.a < 0.999) {
        const k = Math.max(0, q.a);
        c.save();
        c.globalAlpha = 0.25 + k * 0.35;
        c.fillStyle = "rgba(150,230,70,0.5)";
        c.beginPath();
        c.ellipse(q.x, q.y, q.r * (0.25 + k * 0.75), q.r * 0.75 * (0.25 + k * 0.75), 0, 0, Math.PI * 2);
        c.fill();
        c.globalAlpha = 1;
        c.beginPath();
        c.ellipse(q.x, q.y, q.r, q.r * 0.75, 0, 0, Math.PI * 2);
        c.strokeStyle = "rgba(220,255,90,0.95)";
        c.lineWidth = 3;
        c.stroke();
        c.restore();
        continue;
      }
        const g = c.createRadialGradient(q.x, q.y, 4, q.x, q.y, q.r);
        g.addColorStop(0, "rgba(150,230,70,0.45)");
        g.addColorStop(1, "rgba(90,160,40,0)");
        c.fillStyle = g;
        c.beginPath();
        c.ellipse(q.x, q.y, q.r, q.r * 0.75, 0, 0, Math.PI * 2);
        c.fill();
        for (let i = 0; i < 5; i++) {
          const a = this.clock * 0.8 + i * 1.3 + q.id;
          c.fillStyle = "rgba(170,240,90,0.35)";
          c.beginPath();
          c.arc(q.x + Math.cos(a) * q.r * 0.5, q.y + Math.sin(a) * q.r * 0.35, 8 + (i % 3) * 3, 0, Math.PI * 2);
          c.fill();
        }
      c.beginPath();
      c.ellipse(q.x, q.y, q.r * 0.92, q.r * 0.7, 0, 0, Math.PI * 2);
      c.setLineDash([6, 5]);
      c.strokeStyle = `rgba(200,255,80,${0.55 + Math.sin(this.clock * 6 + q.id) * 0.2})`;
      c.lineWidth = 2;
      c.stroke();
      c.setLineDash([]);
    }

    // sorted actors: enemies + players
    type Actor = { y: number; draw: () => void };
    const actors: Actor[] = [];
    for (const e of v.enemies) {
      if (!onScreen(e.x, e.y, 80)) continue;
      const d = enemySize(e.type);
      const boss = !!ENEMIES[e.type].boss;
      const scale = e.elite ? 1.6 : 1;
      actors.push({
        y: e.y,
        draw: () => {
          if (!T) {
            c.fillStyle = "rgba(0,0,0,0.25)";
            c.beginPath();
            c.ellipse(e.x, e.y + (d.h / 2 - 4) * scale * (boss ? 0.8 : 0.85), (d.w / 3) * scale, 4 * scale * (boss ? 2 : 1), 0, 0, Math.PI * 2);
            c.fill();
          }
          if (e.elite) {
            const af = e.affix >= 0 ? AFFIX_TEXT[AFFIXES[e.affix]!] : null;
            c.beginPath();
            c.arc(e.x, e.y, (d.w / 2) * scale * 0.8, 0, Math.PI * 2);
            c.fillStyle = af ? `${af.color}33` : "rgba(255,200,60,0.18)";
            c.fill();
            c.strokeStyle = af ? af.color : "rgba(255,200,60,0.7)";
            c.lineWidth = 2;
            c.stroke();
          }
          const still = e.frozenT > 0 || e.type === "pot";
          const sp = enemySprite(e.type, still ? 0 : frame, e.flash > 0 ? 1 : e.frozenT > 0 ? 2 : 0, e.face < 0);
          // a little bounce and squash with every step
          const ph = this.clock * (boss ? 5 : 9) + e.id * 1.7;
          const sq = still ? 0 : Math.sin(ph) * 0.045;
          const hop = still ? 0 : Math.abs(Math.sin(ph)) * (boss ? 2 : 2.5);
          const w = (sp.width / 2) * scale * (1 + sq);
          const h = (sp.height / 2) * scale * (1 - sq);
          // 🦶 up in a jump / 🧹 flying on the broom
          const lift = hop + (e.z ?? 0) + (e.ride ? 26 + Math.sin(this.clock * 9) * 3 : 0);
          if (e.ride && !T) {
            // the broom under her: a long handle, the straw tied at the back
            const fl = e.face < 0 ? -1 : 1;
            const by = e.y + h * 0.32 - lift + 10;
            c.save();
            c.translate(e.x, by);
            c.scale(fl, 1);
            c.strokeStyle = "#6b4423";
            c.lineWidth = 5;
            c.beginPath();
            c.moveTo(62, -6);
            c.lineTo(-40, 4);
            c.stroke();
            c.fillStyle = "#d8b45a";
            c.strokeStyle = "rgba(60,40,10,0.8)";
            c.lineWidth = 1.5;
            c.beginPath();
            c.moveTo(-36, -2);
            c.lineTo(-78, -12 + Math.sin(this.clock * 20) * 3);
            c.lineTo(-82, 16 + Math.sin(this.clock * 20 + 1) * 3);
            c.lineTo(-36, 10);
            c.closePath();
            c.fill();
            c.stroke();
            c.fillStyle = "#b3262b";
            c.fillRect(-40, -3, 6, 15);
            c.restore();
          }
          if (!T) c.drawImage(sp, e.x - w / 2, e.y - h / 2 - lift + ((sp.height / 2) * scale - h) / 2, w, h);
          if (e.rage && !T) {
            c.save();
            c.globalCompositeOperation = "lighter";
            c.globalAlpha = 0.25 + Math.sin(this.clock * 10) * 0.1;
            c.drawImage(sp, e.x - w / 2, e.y - h / 2 - lift + ((sp.height / 2) * scale - h) / 2, w, h);
            c.restore();
          }
          if (e.shield) {
            c.beginPath();
            c.arc(e.x, e.y, Math.max(w, h) * 0.55, 0, Math.PI * 2);
            c.fillStyle = "rgba(120,200,255,0.18)";
            c.fill();
            c.strokeStyle = `rgba(160,220,255,${0.6 + Math.sin(this.clock * 8) * 0.25})`;
            c.lineWidth = 3;
            c.stroke();
          }
          if (e.elite && e.affix >= 0) {
            const af = AFFIX_TEXT[AFFIXES[e.affix]!];
            c.font = "bold 11px system-ui, sans-serif";
            c.textAlign = "center";
            c.fillStyle = "rgba(0,0,0,0.65)";
            c.fillText(`★ ${af.name}`, e.x + 1, e.y - h / 2 - 3);
            c.fillStyle = af.color;
            c.fillText(`★ ${af.name}`, e.x, e.y - h / 2 - 4);
          }
        },
      });
    }
    for (const p of v.players) {
      if ((p as { gone?: boolean }).gone) continue;
      // dash after-images
      let tr = this.trails.get(p.uid);
      if (!tr) this.trails.set(p.uid, (tr = []));
      if (p.dashT > 0) tr.push({ x: p.x, y: p.y, t: 0.25 });
      for (const s of tr) s.t -= dt;
      while (tr.length && tr[0]!.t <= 0) tr.shift();
      const trail = tr;
      actors.push({
        y: p.y,
        draw: () => {
          if (!T) for (const s of trail) {
            c.globalAlpha = Math.max(0, s.t) * 1.6;
            const sp = heroSprite(p.hero, 3, 2, p.face < 0, p.skin, p.look);
            c.drawImage(sp, s.x - sp.width / 4, s.y - sp.height / 4 - 14, sp.width / 2, sp.height / 2);
          }
          c.globalAlpha = 1;
          if (!T) {
            c.fillStyle = "rgba(0,0,0,0.28)";
            c.beginPath();
            c.ellipse(p.x, p.y + 18, 11, 4, 0, 0, Math.PI * 2);
            c.fill();
          }
          if (p.uid === o.me) {
            c.beginPath();
            c.ellipse(p.x, p.y + 18, 15, 5.5, 0, 0, Math.PI * 2);
            c.strokeStyle = "rgba(255,230,120,0.55)";
            c.lineWidth = 1.5;
            c.stroke();
          }
          if (p.dead && T) {
            if (p.reviveP > 0) {
              c.beginPath();
              c.arc(p.x, p.y, 26, -Math.PI / 2, -Math.PI / 2 + p.reviveP * Math.PI * 2);
              c.strokeStyle = "#9cff9c";
              c.lineWidth = 4;
              c.stroke();
            }
          } else if (p.dead) {
            // a little grave mound with a candle while waiting for a teammate
            c.fillStyle = "#5a4636";
            c.beginPath();
            c.ellipse(p.x, p.y + 10, 16, 8, 0, Math.PI, 0);
            c.fill();
            c.fillStyle = "#8a8378";
            c.fillRect(p.x - 3, p.y - 12, 6, 20);
            c.fillRect(p.x - 8, p.y - 7, 16, 5);
            c.fillStyle = "#ffcf4a";
            c.beginPath();
            c.arc(p.x + 12, p.y + 2 + Math.sin(this.clock * 8) * 0.5, 2.2, 0, Math.PI * 2);
            c.fill();
            if (p.reviveP > 0) {
              c.beginPath();
              c.arc(p.x, p.y, 26, -Math.PI / 2, -Math.PI / 2 + p.reviveP * Math.PI * 2);
              c.strokeStyle = "#9cff9c";
              c.lineWidth = 4;
              c.stroke();
            }
          } else if (((p as { bagT?: number }).bagT ?? 0) > 0) {
            // 🎒 in Торбалан's sack: only a wriggling sack and the name
            c.save();
            c.translate(p.x, p.y - 4);
            c.rotate(Math.sin(this.clock * 18) * 0.18);
            c.font = "34px sans-serif";
            c.textAlign = "center";
            c.fillText("🎒", 0, 10);
            c.restore();
          } else {
            const f = p.moving ? Math.floor(this.clock * 13) % 8 : 8 + (Math.floor(this.clock * 1.4) % 2);
            const blink = p.invulnT > 0 && p.dashT <= 0 && Math.floor(this.clock * 20) % 2 === 0;
            const sp = heroSprite(p.hero, f, p.hurtT > 0 ? 1 : 0, p.face < 0, p.skin, p.look);
            if (p.skin === "fire" && Math.random() < 0.5) this.particles.push({ x: p.x + (Math.random() - 0.5) * 22, y: p.y + 10 - Math.random() * 30, vx: (Math.random() - 0.5) * 20, vy: -60 - Math.random() * 60, life: 0.5, max: 0.5, col: Math.random() < 0.5 ? "#ffb21a" : "#ff5a2a", size: 2.5 });
            if (p.skin === "ghost" && !T) c.globalAlpha = 0.72;
            if (p.skin === "gold" && Math.random() < 0.15) this.particles.push({ x: p.x + (Math.random() - 0.5) * 26, y: p.y - Math.random() * 36, vx: 0, vy: -20, life: 0.6, max: 0.6, col: "#fff6b0", size: 2 });
            const spin = p.skillT > 0 && p.hero === "tseko";
            if (spin) {
              // Брейк на главата: upside down, spinning, with swirl lines
              if (!T) {
                c.save();
                c.translate(p.x, p.y - 6);
                c.rotate(Math.PI);
                c.scale(Math.cos(this.clock * 22), 1);
                c.drawImage(sp, -sp.width / 4, -sp.height / 4 + 4, sp.width / 2, sp.height / 2);
                c.restore();
              }
              for (let i = 0; i < 3; i++) {
                c.beginPath();
                c.ellipse(p.x, p.y + 14 - i * 12, 26 - i * 4, 7 - i, 0, this.clock * 14 + i, this.clock * 14 + i + 3.6);
                c.strokeStyle = `rgba(255,200,120,${0.7 - i * 0.18})`;
                c.lineWidth = 2;
                c.stroke();
              }
            } else if (!T && (!blink || p.hurtT > 0)) {
              // 💪 Митьо pumped up: twice as big, feet on the same spot
              const k = p.skillT > 0 && p.hero === "mitko" ? 2 : p.hero === "mitko" && p.sv ? 1 + 0.05 * Math.min(10, p.sv.stacks) : 1;
              const w = (sp.width / 2) * k;
              const h = (sp.height / 2) * k;
              c.drawImage(sp, p.x - w / 2, p.y - 14 + sp.height / 4 - h, w, h);
            }
            c.globalAlpha = 1;
            if (p.veil) {
              // 🧶 Мокош's veil: a golden thread around you
              c.beginPath();
              for (let i = 0; i <= 40; i++) {
                const a = (i / 40) * Math.PI * 2;
                const rr = 27 + Math.sin(a * 5 + this.clock * 4) * 2;
                if (i === 0) c.moveTo(p.x + Math.cos(a) * rr, p.y - 6 + Math.sin(a) * rr * 0.85);
                else c.lineTo(p.x + Math.cos(a) * rr, p.y - 6 + Math.sin(a) * rr * 0.85);
              }
              c.strokeStyle = `rgba(242,200,106,${0.6 + Math.sin(this.clock * 5) * 0.2})`;
              c.lineWidth = 2;
              c.stroke();
            }
            if ((p as { shield?: boolean }).shield || p.skillT > 0) {
              c.beginPath();
              c.arc(p.x, p.y - 2, p.skillT > 0 && p.hero === "tseko" ? 130 : p.skillT > 0 && p.hero === "strahil" ? 175 : p.skillT > 0 && p.hero === "mitko" ? 48 : 30, 0, Math.PI * 2);
              c.strokeStyle = p.skillT > 0 ? "rgba(255,120,60,0.5)" : "rgba(170,230,255,0.7)";
              c.lineWidth = 2.5;
              c.stroke();
            }
          }
          // name + health bar
          c.font = "bold 11px system-ui, sans-serif";
          c.textAlign = "center";
          if (v.players.length > 1) {
            c.fillStyle = "rgba(0,0,0,0.6)";
            const ny = T ? p.y - 52 : p.y - 44;
            c.fillText(p.name, p.x + 1, ny + 1);
            c.fillStyle = p.uid === o.me ? "#ffe27a" : "#ffffff";
            c.fillText(p.name, p.x, ny);
          }
          if (!p.dead) {
            c.fillStyle = "rgba(0,0,0,0.6)";
            c.fillRect(p.x - 16, p.y + 24, 32, 5);
            c.fillStyle = p.hp / p.maxHp > 0.35 ? "#e8323c" : "#ff8a1a";
            c.fillRect(p.x - 15, p.y + 25, 30 * Math.max(0, p.hp / p.maxHp), 3);
          }
        },
      });
    }
    actors.sort((a, b) => a.y - b.y);
    for (const a of actors) a.draw();
    // 🟢 sets: emblem, particles, rage / protein bars, the 10-piece signatures
    for (const p of v.players) if ((p.sv?.n ?? 0) >= 4 && !p.dead && !(p as { gone?: boolean }).gone && onScreen(p.x, p.y, 200)) this.setOver(c, p, dt);

    this.drawBubbles(c, v.players, dt, !!T);

    // 🐾 pets (over the actors, in 2D and over the 3D layer)
    for (const p of v.players) {
      const pet = p.pet;
      if (!pet || (p as { gone?: boolean }).gone || !onScreen(pet.x, pet.y, 30)) continue;
      // 🌪️ Вихър beats its wings in 4 frames, the others step / flap in 2
      const fr = pet.k === "zmeyche" ? Math.floor(this.clock * 11) % 4 : Math.floor(this.clock * (pet.k === "svraka" ? 8 : 6)) % 2;
      const sp = petSprite(pet.k, fr, pet.face < 0);
      if (!sp) continue;
      const fly = pet.k === "svraka" || pet.k === "zmeyche";
      c.beginPath();
      c.ellipse(pet.x, pet.y + (fly ? 18 : 6), 8, 3, 0, 0, Math.PI * 2);
      c.fillStyle = "rgba(0,0,0,0.22)";
      c.fill();
      c.drawImage(sp, pet.x - sp.width / 4, pet.y - sp.height / 4 - (fly ? 4 : 0), sp.width / 2, sp.height / 2);
    }

    if (v.dark) {
      const R = 210;
      const lit = v.players.filter((p) => !p.dead && !(p as { gone?: boolean }).gone);
      c.beginPath();
      c.rect(x0 - 100, y0 - 100, x1 - x0 + 200, y1 - y0 + 200);
      for (const p of lit) {
        c.moveTo(p.x + R, p.y);
        c.arc(p.x, p.y, R, 0, Math.PI * 2, true);
      }
      c.fillStyle = `rgba(4,6,16,${0.92 * v.dark})`;
      c.fill();
      for (const p of lit) {
        const g = c.createRadialGradient(p.x, p.y, R - 80, p.x, p.y, R);
        g.addColorStop(0, "rgba(4,6,16,0)");
        g.addColorStop(1, `rgba(4,6,16,${0.92 * v.dark})`);
        c.fillStyle = g;
        c.beginPath();
        c.arc(p.x, p.y, R, 0, Math.PI * 2);
        c.fill();
      }
    }

    // the enemies' shots: on top of everything, a dark halo + a pulsing red edge
    for (const q of v.projs) {
      if (!FOE.has(q.kind) || q.kind === PK.poison) continue;
      if (!onScreen(q.x, q.y, q.r + 30)) continue;
      const pulse = 0.5 + 0.5 * Math.sin(this.clock * 12 + q.id);
      if (q.kind === PK.mustache) {
        // a swoosh behind the spinning half, then the half itself (no dark halo: it's big enough)
        const sp = projSprite(q.kind, 0);
        c.save();
        c.translate(q.x, q.y);
        c.rotate(q.a);
        // speed lines along the circle it sweeps (the boss is ~125 px behind, along -x)
        for (let i = 0; i < 4; i++) {
          c.beginPath();
          c.arc(-125, 0, 85 + i * 28, -0.5 + i * 0.04, -0.04);
          c.strokeStyle = i % 2 ? `rgba(255,255,255,${0.22 + 0.1 * pulse})` : `rgba(255,70,80,${0.4 + 0.2 * pulse})`;
          c.lineWidth = 3;
          c.stroke();
        }
        if (sp) {
          const k = (q.r / 44) * 1.35;
          c.drawImage(sp, (-sp.width / 4) * k, (-sp.height / 4) * k, (sp.width / 2) * k, (sp.height / 2) * k);
        }
        c.restore();
        continue;
      }
      if (q.kind === PK.tornado) {
        c.beginPath();
        c.ellipse(q.x, q.y + 4, q.r * 1.2, q.r * 0.5, 0, 0, Math.PI * 2);
        c.fillStyle = "rgba(20,0,10,0.35)";
        c.fill();
        c.strokeStyle = `rgba(255,70,90,${0.6 + 0.3 * pulse})`;
        c.lineWidth = 2;
        c.stroke();
        for (let i = 0; i < 5; i++) {
          const rr = q.r * (1 - i * 0.16);
          c.beginPath();
          c.ellipse(q.x + Math.sin(this.clock * 6 + i) * 4, q.y - i * 9, rr, rr * 0.35, 0, q.a + i, q.a + i + 4.5);
          c.strokeStyle = `rgba(220,225,245,${0.85 - i * 0.1})`;
          c.lineWidth = 3;
          c.stroke();
        }
        continue;
      }
      const R = q.r * 1.45 + 5;
      c.beginPath();
      c.arc(q.x, q.y, R, 0, Math.PI * 2);
      c.fillStyle = "rgba(25,0,12,0.6)";
      c.fill();
      c.lineWidth = 2.5;
      c.strokeStyle = `rgba(255,${(40 + pulse * 70) | 0},90,${0.75 + 0.25 * pulse})`;
      c.stroke();
      const sp = projSprite(q.kind, 0);
      if (sp) {
        const base = PROJ_BASE[q.kind];
        const scale = (base ? Math.max(0.6, q.r / base) : 1) * 1.15;
        const w = (sp.width / 2) * scale;
        const h = (sp.height / 2) * scale;
        c.save();
        c.translate(q.x, q.y);
        if (!UPRIGHT.has(q.kind)) c.rotate(q.a);
        c.drawImage(sp, -w / 2, -h / 2, w, h);
        c.restore();
      }
      c.beginPath();
      c.arc(q.x, q.y, Math.max(2, q.r * 0.3), 0, Math.PI * 2);
      c.fillStyle = "rgba(255,240,240,0.9)";
      c.fill();
    }

    for (const k of v.casts ?? []) {
      if (!onScreen(k.x, k.y, 100)) continue;
      const W = 130;
      c.fillStyle = "rgba(0,0,0,0.7)";
      c.fillRect(k.x - W / 2 - 2, k.y - 2, W + 4, 18);
      c.fillStyle = "#c070ff";
      c.fillRect(k.x - W / 2, k.y, W * k.p, 8);
      c.fillStyle = "#ffd36b";
      c.fillRect(k.x - W / 2, k.y + 9, W * k.i, 5);
      c.font = "bold 12px sans-serif";
      c.textAlign = "center";
      c.fillStyle = "#fff";
      c.fillText("🔮 Удряй го — прекъсни!", k.x, k.y - 6);
    }

    // particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i]!;
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 1 - dt * 3;
      p.vy = p.vy * (1 - dt * 3) + 200 * dt;
      // (the ✨ slider fades our own effects too: sparks, blasts, rings, lightning — the enemies' stay)
      c.globalAlpha = (p.life / p.max) * fa;
      c.fillStyle = p.col;
      c.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    c.globalAlpha = 1;

    // blasts
    for (let i = this.booms.length - 1; i >= 0; i--) {
      const b = this.booms[i]!;
      b.life -= dt;
      if (b.life <= 0) {
        this.booms.splice(i, 1);
        continue;
      }
      const k = 1 - b.life / b.max;
      c.globalAlpha = b.kind === 7 ? 1 : fa;
      c.beginPath();
      c.arc(b.x, b.y, b.r * (0.3 + 0.7 * k), 0, Math.PI * 2);
      c.fillStyle = `rgba(${BOOM_FILL[b.kind] ?? "255,210,80"},${0.45 * (1 - k)})`;
      c.fill();
      c.strokeStyle = `rgba(255,255,255,${0.7 * (1 - k)})`;
      c.lineWidth = 2;
      c.stroke();
    }

    c.globalAlpha = fa;
    // skill rings
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i]!;
      r.life -= dt;
      if (r.life <= 0) {
        this.rings.splice(i, 1);
        continue;
      }
      const k = 1 - r.life / r.max;
      const e = 1 - (1 - k) * (1 - k);
      c.beginPath();
      c.arc(r.x, r.y, r.r0 + (r.r1 - r.r0) * e, 0, Math.PI * 2);
      c.strokeStyle = `rgba(${r.col},${0.85 * (1 - k)})`;
      c.lineWidth = r.w * (1 - k * 0.5);
      c.stroke();
      c.fillStyle = `rgba(${r.col},${0.12 * (1 - k)})`;
      c.fill();
    }

    // lightning
    c.globalCompositeOperation = "lighter";
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i]!;
      b.life -= dt;
      if (b.life <= 0) {
        this.bolts.splice(i, 1);
        continue;
      }
      for (const [col, lw] of [
        ["rgba(120,190,255,0.5)", 7],
        ["rgba(230,245,255,0.95)", 2.2],
      ] as [string, number][]) {
        c.beginPath();
        c.moveTo(b.pts[0]!, b.pts[1]!);
        for (let j = 2; j + 1 < b.pts.length; j += 2) {
          const px = b.pts[j - 2]!;
          const py = b.pts[j - 1]!;
          const nx = b.pts[j]!;
          const ny = b.pts[j + 1]!;
          for (let s = 1; s <= 4; s++) {
            const t = s / 4;
            const jit = s < 4 ? 9 : 0;
            c.lineTo(px + (nx - px) * t + (Math.random() - 0.5) * jit, py + (ny - py) * t + (Math.random() - 0.5) * jit);
          }
        }
        c.strokeStyle = col;
        c.lineWidth = lw;
        c.stroke();
      }
    }
    c.globalCompositeOperation = "source-over";
    c.globalAlpha = 1;

    // floating numbers / texts
    c.textAlign = "center";
    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i]!;
      t.life -= dt;
      if (t.life <= 0) {
        this.texts.splice(i, 1);
        continue;
      }
      t.y -= dt * (t.big ? 30 : 40);
      c.globalAlpha = Math.min(1, t.life * 3);
      c.font = t.big ? "bold 15px system-ui, sans-serif" : "bold 11px system-ui, sans-serif";
      c.fillStyle = "rgba(0,0,0,0.7)";
      c.fillText(t.text, t.x + 1, t.y + 1);
      c.fillStyle = t.col;
      c.fillText(t.text, t.x, t.y);
    }
    c.globalAlpha = 1;
    c.restore();

    // a skill's flash over the whole screen
    if (this.flash) {
      this.flash.t -= dt;
      if (this.flash.t <= 0) this.flash = null;
      else {
        c.fillStyle = `rgba(${this.flash.col},${0.38 * (this.flash.t / this.flash.max) * fa})`;
        c.fillRect(0, 0, this.w, this.h);
      }
    }

    // 🌗 the time of day: warm light at dawn / dusk, then the dark with a lantern's circle round every hero
    // (the Rhodope caves are always half dark)
    const map2 = o.map ?? "polyana";
    const dk = Math.max(o.day?.k ?? 0, map2 === "rodopi" ? 0.55 : 0);
    this.ambient(c, map2, x0, y0, x1, y1, z, dk);
    if (o.day && o.day.dusk > 0.01) {
      c.fillStyle = `rgba(255,120,40,${0.13 * o.day.dusk})`;
      c.fillRect(0, 0, this.w, this.h);
    }
    if (dk > 0.01 && !o.night) {
      if (!this.nightLayer) this.nightLayer = document.createElement("canvas");
      const N = this.nightLayer;
      const s = 0.5; // half resolution: it is all soft gradients
      const nw = Math.max(1, Math.round(this.w * s));
      const nh = Math.max(1, Math.round(this.h * s));
      if (N.width !== nw || N.height !== nh) {
        N.width = nw;
        N.height = nh;
      }
      const nc = N.getContext("2d")!;
      nc.globalCompositeOperation = "source-over";
      nc.clearRect(0, 0, nw, nh);
      nc.fillStyle = `rgba(6,10,30,${0.7 * dk})`;
      nc.fillRect(0, 0, nw, nh);
      nc.globalCompositeOperation = "destination-out";
      const hole = (x: number, y: number, r0: number, r1: number, a = 1) => {
        const sx = (x - x0) * z * s;
        const sy = (y - y0) * z * s;
        const R = r1 * z * s;
        if (sx < -R || sy < -R || sx > nw + R || sy > nh + R) return;
        const g = nc.createRadialGradient(sx, sy, r0 * z * s, sx, sy, R);
        g.addColorStop(0, `rgba(0,0,0,${a})`);
        g.addColorStop(1, "rgba(0,0,0,0)");
        nc.fillStyle = g;
        nc.fillRect(sx - R, sy - R, R * 2, R * 2);
      };
      for (const p of v.players) if (!(p as { gone?: boolean }).gone) hole(p.x, p.y, 90, 360, p.dead ? 0.5 : 1);
      for (const m of v.marks) {
        if (m.kind === MK.fire && m.p >= 1) hole(m.x, m.y, 30, 260, 0.9);
        else if (m.kind === MK.merchant) hole(m.x, m.y - 60, 20, 220, 0.8);
        else if (m.kind === MK.wisp) hole(m.x, m.y - 26, 10, 170, 0.8);
        else if (m.kind === MK.shrine || m.kind === MK.portal) hole(m.x, m.y, 20, 200, 0.7);
      }
      for (const q of v.projs) if (FOE.has(q.kind) && q.kind !== PK.poison) hole(q.x, q.y, 0, 40, 0.6);
      const L = this.decorLights;
      for (let i = 0; i + 2 < L.length; i += 3) hole(L[i]!, L[i + 1]!, 10, L[i + 2]!, 0.85);
      nc.globalCompositeOperation = "source-over";
      c.drawImage(N, 0, 0, this.w, this.h);
      // the moon's cold light on top (🩸 a red one under the blood moon)
      c.fillStyle = o.day?.blood ? `rgba(170,20,30,${0.1 + 0.12 * dk})` : `rgba(60,90,160,${0.08 * dk})`;
      c.fillRect(0, 0, this.w, this.h);
    }

    // the night: only a circle around you
    if (o.night) {
      const me = v.players.find((p) => p.uid === o.me);
      const sx = me ? (me.x - x0) * z : this.w / 2;
      const sy = me ? (me.y - y0) * z : this.h / 2;
      const g = c.createRadialGradient(sx, sy, 120 * z, sx, sy, 330 * z);
      g.addColorStop(0, "rgba(5,8,20,0)");
      g.addColorStop(1, "rgba(5,8,20,0.93)");
      c.fillStyle = g;
      c.fillRect(0, 0, this.w, this.h);
    }

    // where a ray from the screen centre at angle a leaves the box inset by m (and by the goals panel on the right)
    const insetR = Math.min(this.w * 0.4, o.insetR ?? 0);
    const ui = o.ui ?? 1;
    const edge = (a: number, m: number): [number, number] => {
      const cx = this.w / 2;
      const cy = this.h / 2;
      const dx = Math.cos(a) || 1e-6;
      const dy = Math.sin(a) || 1e-6;
      const tx = dx > 0 ? (this.w - m - insetR - cx) / dx : (m - cx) / dx;
      const ty = dy > 0 ? (this.h - m - cy) / dy : (m - cy) / dy;
      const t = Math.max(0, Math.min(tx, ty));
      const ex = cx + dx * t;
      const ey = cy + dy * t;
      const av = o.avoidBR;
      if (av && ex > this.w - av.w - insetR && ey > this.h - av.h) {
        // on the bottom edge → slide left of the box; on the right edge → slide above it
        return ey >= this.h - m - 1 ? [this.w - av.w - insetR, ey] : [ex, this.h - av.h];
      }
      return [ex, ey];
    };
    // arrows to things off screen: chests, the shrine, the boss, teammates
    const arrow = (x: number, y: number, col: string, label: string) => {
      if (onScreen(x, y, -30)) return;
      const sx = (x - x0) * z;
      const sy = (y - y0) * z;
      const a = Math.atan2(sy - this.h / 2, sx - this.w / 2);
      const [ax, ay] = edge(a, 28 * ui);
      c.save();
      c.translate(ax, ay);
      c.scale(ui, ui);
      c.save();
      c.rotate(a);
      c.beginPath();
      c.moveTo(12, 0);
      c.lineTo(-6, -8);
      c.lineTo(-6, 8);
      c.closePath();
      c.fillStyle = col;
      c.fill();
      c.strokeStyle = "rgba(0,0,0,0.6)";
      c.lineWidth = 1.5;
      c.stroke();
      c.restore();
      c.font = "14px system-ui, sans-serif";
      c.textAlign = "center";
      c.fillText(label, -Math.cos(a) * 18, -Math.sin(a) * 18 + 5);
      c.restore();
    };
    // 🎯 the goals (2026-12-04): bigger, pulsing arrows with the distance; on screen a bouncing pointer + a word
    const goalAt = new Set<string>();
    for (const gl of o.goals ?? []) {
      goalAt.add(`${Math.round(gl.x)},${Math.round(gl.y)}`);
      const sx = (gl.x - x0) * z;
      const sy = (gl.y - y0) * z;
      const pulse = 0.5 + 0.5 * Math.sin(this.clock * 6);
      if (onScreen(gl.x, gl.y, -30)) {
        const bob = Math.sin(this.clock * 5) * 5;
        const ty = sy - 46 * z - 18 + bob;
        c.save();
        c.globalAlpha = 0.5 + 0.35 * pulse;
        c.strokeStyle = gl.col;
        c.lineWidth = 2.5;
        c.beginPath();
        c.ellipse(sx, sy + 6 * z, (30 + 8 * pulse) * z, (14 + 4 * pulse) * z, 0, 0, Math.PI * 2);
        c.stroke();
        c.globalAlpha = 1;
        c.beginPath();
        c.moveTo(sx, ty + 14);
        c.lineTo(sx - 10, ty);
        c.lineTo(sx - 4, ty);
        c.lineTo(sx - 4, ty - 10);
        c.lineTo(sx + 4, ty - 10);
        c.lineTo(sx + 4, ty);
        c.lineTo(sx + 10, ty);
        c.closePath();
        c.fillStyle = gl.col;
        c.fill();
        c.strokeStyle = "rgba(0,0,0,0.7)";
        c.lineWidth = 1.5;
        c.stroke();
        if (gl.label) {
          c.font = "bold 13px system-ui, sans-serif";
          c.textAlign = "center";
          c.lineWidth = 3.5;
          c.strokeStyle = "rgba(0,0,0,0.8)";
          c.strokeText(gl.label, sx, ty - 16);
          c.fillStyle = "#fff";
          c.fillText(gl.label, sx, ty - 16);
        }
        c.restore();
        continue;
      }
      const cy = this.h / 2;
      const a = Math.atan2(sy - cy, sx - this.w / 2);
      const [ax, ay] = edge(a, 40 * ui);
      const s = 1.5 + 0.25 * pulse;
      c.save();
      c.translate(ax, ay);
      c.scale(ui, ui);
      c.beginPath();
      c.arc(0, 0, 21, 0, Math.PI * 2);
      c.fillStyle = "rgba(0,0,0,0.62)";
      c.fill();
      c.strokeStyle = gl.col;
      c.lineWidth = 2;
      c.stroke();
      c.font = "16px system-ui, sans-serif";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(gl.icon, 0, 1);
      c.rotate(a);
      c.translate(27, 0);
      c.scale(s, s);
      c.beginPath();
      c.moveTo(9, 0);
      c.lineTo(-5, -7);
      c.lineTo(-2, 0);
      c.lineTo(-5, 7);
      c.closePath();
      c.fillStyle = gl.col;
      c.shadowColor = gl.col;
      c.shadowBlur = 10 * pulse;
      c.fill();
      c.restore();
      // the distance, in "metres" like the panel
      const meters = Math.max(1, Math.round(Math.hypot(gl.x - (x0 + this.w / 2 / z), gl.y - (y0 + this.h / 2 / z)) / 22));
      c.save();
      c.font = "bold 11px system-ui, sans-serif";
      c.textAlign = "center";
      c.lineWidth = 3;
      c.strokeStyle = "rgba(0,0,0,0.85)";
      if (ui < 1) c.font = `bold ${Math.round(11 * Math.max(0.85, ui))}px system-ui, sans-serif`;
      const ly = ay + (ay > cy ? -30 : 34) * ui;
      c.strokeText(`${meters} м`, ax, ly);
      c.fillStyle = "#fff";
      c.fillText(`${meters} м`, ax, ly);
      c.restore();
    }
    const plain = (x: number, y: number, col: string, label: string) => {
      if (!goalAt.has(`${Math.round(x)},${Math.round(y)}`)) arrow(x, y, col, label);
    };
    for (const e of v.enemies) if (e.type === "runchest") plain(e.x, e.y, "#ffd34d", "📦");
    for (const g of v.gems) if (g.k === GK.chest) arrow(g.x, g.y, "#ffd34d", "📦");
    for (const g of v.gems) if (g.k === GK.relic) arrow(g.x, g.y, "#c890ff", "💎");
    for (const g of v.gems) if (isItemGem(g.k)) arrow(g.x, g.y, RARITY[itemGemRarity(g.k)]!.color, "🎒");
    // 🏷️ loot labels over items on the ground (a dark box, the rarity's colour)
    c.save();
    c.font = "bold 11px Georgia, 'Times New Roman', serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    for (const g of v.gems) {
      if (!isItemGem(g.k)) continue;
      const r = itemGemRarity(g.k);
      const sx = (g.x - x0) * z;
      const sy = (g.y - 20 - y0) * z;
      if (sx < -80 || sy < -20 || sx > this.w + 80 || sy > this.h + 20) continue;
      const txt = r === 5 ? "🟢 Сет предмет" : `${RARITY[r]!.name} предмет`;
      const w = c.measureText(txt).width + 12;
      c.fillStyle = r === 5 ? "rgba(4,30,10,0.9)" : r === 4 ? "rgba(40,4,16,0.9)" : r === 3 ? "rgba(30,14,4,0.88)" : "rgba(0,0,0,0.78)";
      c.fillRect(sx - w / 2, sy - 8, w, 16);
      c.strokeStyle = RARITY[r]!.color;
      c.lineWidth = r >= 3 ? 2 : 1;
      c.strokeRect(sx - w / 2 + 0.5, sy - 7.5, w - 1, 15);
      c.fillStyle = RARITY[r]!.color;
      c.fillText(txt, sx, sy + 0.5);
    }
    c.restore();
    for (const m of v.marks) if (m.kind === MK.shrine) plain(m.x, m.y, "#ffe27a", "🕯️");
    for (const m of v.marks) if (m.kind === MK.wisp) plain(m.x, m.y, "#9fd8ff", "✨");
    for (const m of v.marks) if (m.kind === MK.deal) arrow(m.x, m.y, "#ff4d6a", "⚖️");
    for (const m of v.marks) if (m.kind === MK.merchant) arrow(m.x, m.y, "#ffd34d", "🛒");
    for (const m of v.marks) if (m.kind === MK.fire && m.p < 1) plain(m.x, m.y, "#ffb02e", "🔥");
    for (const m of v.marks) if (m.kind === MK.portal) plain(m.x, m.y, "#c890ff", "🌀");
    for (const e of v.enemies) if (e.type === "altar") plain(e.x, e.y, "#ffb02a", "🗿");
    for (const e of v.enemies) if (ENEMIES[e.type].boss) plain(e.x, e.y, "#ff4a3a", "💀");
    for (const p of v.players) if (p.uid !== o.me && !(p as { gone?: boolean }).gone) arrow(p.x, p.y, p.dead ? "#9cff9c" : "#8ac8ff", p.dead ? "🪦" : "🙂");
  }
}
