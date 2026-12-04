/**
 * 🦇 Шмирколет — the game itself, DOM-free. A little bat flies through the night; one button = a wing
 * beat. Fixed time step (STEP), so it feels the same at 60 / 144 / 240 Hz and the physics is exact.
 *
 * World units: the screen is H = 600 tall; x grows with the distance flown. The bat's world x is `x`,
 * gates sit ahead of it. The renderer puts the bat at ~30% of the visible width.
 */

export const H = 600;
export const GROUND = 556; // top of the ground strip (touching it = the end)
export const STEP = 1 / 120;
export const BAT_R = 12.5; // hit circle — smaller than the drawing on purpose (fair, forgiving)
export const GATE_W = 74;

const GRAVITY = 1550;
const FLAP_VY = -440;
const MAX_FALL = 640;
const CEILING = 16;

/** 🛡️ (2026-12-04) every this many fireflies in one flight = a shield that takes one hit (one at a time) */
export const SHIELD_EVERY = 20;
/** ✨ the golden firefly: worth this many, and slows the world for GOLD_SLOW_S seconds */
export const GOLD_VALUE = 10;
export const GOLD_SLOW_S = 5;
const GOLD_SLOW_K = 0.6;
/** after the shield pops you fly through things for a moment */
const SAFE_S = 1.1;

/** Where we are: 0 село, 1 Мъртвата гора, 2 Пирин, 3 Звездното небе (then they take turns). */
export function biomeOf(score: number): number {
  if (score < 15) return 0;
  if (score < 35) return 1;
  if (score < 60) return 2;
  if (score < 90) return 3;
  return Math.floor((score - 90) / 25) % 4;
}

export const BIOME_NAMES = ["Нощното село", "Мъртвата гора", "Коледен Пирин", "Звездното небе"];
export const BIOME_NAMES_EN = ["The night village", "The dead forest", "Christmas in Pirin", "The starry sky"];

export interface Gate {
  i: number; // 0-based: passing it makes the score i + 1
  x: number; // left edge (world)
  gapY: number; // centre of the gap (before moving)
  gap: number;
  move: number; // amplitude of the up/down sway (0 = still)
  period: number;
  phase: number;
  passed: boolean;
  biome: number;
  seed: number; // for its looks (which bricks, lantern colour…)
  marker?: { label: string; mine: boolean };
}

export interface Firefly {
  x: number;
  y: number;
  phase: number;
  taken: boolean;
  takenT: number;
  /** ✨ golden: sits close to the edge of a gate's gap (follows a swaying gate) */
  gold?: { gate: Gate; off: number };
}

export type BatEvent =
  | { type: "flap" }
  | { type: "point"; score: number }
  | { type: "firefly"; x: number; y: number; count: number; gold?: boolean }
  | { type: "shield" }
  | { type: "shieldPop" }
  | { type: "hit"; ground: boolean }
  | { type: "land" }
  | { type: "biome"; biome: number }
  | { type: "record"; score: number };

/** Small fast seeded random (mulberry32). */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class BatGame {
  state: "ready" | "play" | "dead" = "ready";
  t = 0; // seconds since this game began
  playT = 0; // seconds of real flying
  x = 0;
  y = H * 0.44;
  vy = 0;
  speed = 120;
  tilt = 0;
  // previous step, for drawing between steps
  px = 0;
  py = H * 0.44;
  ptilt = 0;
  score = 0;
  fireflies = 0;
  flapT = 9; // seconds since the last wing beat (animation)
  deadT = 0;
  landed = false;
  spin = 0;
  best: number;
  recordShown = false;
  frozen = false; // after a pause: everything waits for the next wing beat
  /** 🛡️ holding a shield right now */
  shield = false;
  shieldsGot = 0;
  /** fireflies needed for the next shield */
  nextShieldAt = SHIELD_EVERY;
  /** seconds left flying through things after the shield popped */
  safeT = 0;
  /** ✨ seconds of slow motion left (golden firefly) */
  slowT = 0;
  golds = 0;
  private lastGold = -99;
  gates: Gate[] = [];
  flies: Firefly[] = [];
  events: BatEvent[] = [];
  private rand: () => number;
  private nextGateX = 0;
  private nextIndex = 0;
  private markers = new Map<number, { label: string; mine: boolean }>();

  constructor(seed = (Math.random() * 2 ** 31) | 0, best = 0) {
    this.rand = rng(seed);
    this.best = best;
  }

  /** Names on the gates where friends (and you) ended their best flights. */
  setMarkers(list: { score: number; label: string; mine: boolean }[]) {
    this.markers.clear();
    for (const m of list) {
      if (m.score <= 0) continue;
      const prev = this.markers.get(m.score);
      // two people on the same gate: show both names
      this.markers.set(m.score, prev ? { label: `${prev.label} · ${m.label}`, mine: prev.mine || m.mine } : { label: m.label, mine: m.mine });
    }
    for (const g of this.gates) g.marker = this.markers.get(g.i + 1);
  }

  get biome() {
    return biomeOf(this.score);
  }

  flap() {
    if (this.state === "dead") return;
    this.frozen = false;
    if (this.state === "ready") {
      this.state = "play";
      this.nextGateX = this.x + 560;
    }
    this.vy = FLAP_VY;
    this.flapT = 0;
    this.events.push({ type: "flap" });
  }

  /** Gap centre of a gate right now (it may sway). */
  gapCenter(g: Gate, t = this.t) {
    return g.move ? g.gapY + Math.sin((t / g.period) * Math.PI * 2 + g.phase) * g.move : g.gapY;
  }

  private spawnGate() {
    const s = this.nextIndex; // score once it is passed - 1
    const r = this.rand;
    const gap = Math.max(136, 198 - s * 1.5) + (r() - 0.5) * 10;
    const prev = this.gates[this.gates.length - 1];
    const minY = 86 + gap / 2;
    const maxY = GROUND - 64 - gap / 2;
    // reachable from the previous gap: at most this far up/down
    const reach = Math.min(170, 120 + s * 1.5);
    let y = minY + r() * (maxY - minY);
    if (prev) y = Math.max(prev.gapY - reach, Math.min(prev.gapY + reach, y));
    let move = 0;
    if (s >= 12 && r() < Math.min(0.6, 0.22 + (s - 12) * 0.012)) {
      move = 26 + r() * Math.min(44, 14 + s * 0.6);
      y = Math.max(minY + move, Math.min(maxY - move, y));
    }
    const g: Gate = {
      i: s,
      x: this.nextGateX,
      gapY: y,
      gap,
      move,
      period: 2.4 + r() * 1.4,
      phase: r() * Math.PI * 2,
      passed: false,
      biome: biomeOf(s),
      seed: (r() * 1e9) | 0,
      marker: this.markers.get(s + 1),
    };
    this.gates.push(g);
    // ✨ a golden firefly now and then (about one in 10 gates, never two close together), near the edge of the gap
    if (s >= 5 && s - this.lastGold >= 6 && r() < 0.13) {
      this.lastGold = s;
      const side = r() < 0.5 ? -1 : 1;
      this.flies.push({ x: g.x + GATE_W / 2, y: y, phase: r() * 6, taken: false, takenT: 0, gold: { gate: g, off: side * (gap / 2 - 24) } });
    }
    const spacing = Math.max(226, 300 - s * 2) + r() * 44;
    // fireflies: a gentle arc to the next gap, or one in this gap
    if (s > 0 && r() < 0.5) {
      const n = r() < 0.5 ? 1 : 3;
      for (let k = 0; k < n; k++) {
        const fx = n === 1 ? g.x + GATE_W / 2 : g.x + GATE_W + 40 + k * ((spacing - GATE_W - 80) / 2);
        const fy = n === 1 ? y : y - Math.sin(((k + 0.5) / n) * Math.PI) * 40 + (r() - 0.5) * 20;
        this.flies.push({ x: fx, y: Math.max(60, Math.min(GROUND - 40, fy)), phase: r() * 6, taken: false, takenT: 0 });
      }
    }
    this.nextGateX += spacing;
    this.nextIndex++;
  }

  /** where a firefly is now (golden ones follow their gate) */
  flyY(f: Firefly, t = this.t) {
    return f.gold ? this.gapCenter(f.gold.gate, t) + f.gold.off + Math.sin(t * 4 + f.phase) * 3 : f.y + Math.sin(t * 3 + f.phase) * 6;
  }

  step(dt = STEP) {
    // ✨ slow motion: the whole world (and the bird) moves slower
    if (this.state === "play" && !this.frozen && this.slowT > 0) {
      this.slowT = Math.max(0, this.slowT - dt);
      dt *= GOLD_SLOW_K;
    }
    this.px = this.x;
    this.py = this.y;
    this.ptilt = this.tilt;
    this.t += dt;
    this.flapT += dt;

    if (this.state === "ready") {
      // hover and bob, the world drifts by slowly
      this.x += this.speed * dt;
      this.y = H * 0.44 + Math.sin(this.t * 2.6) * 9;
      if (Math.sin(this.t * 2.6 + 0.6) > 0.96 && this.flapT > 0.3) this.flapT = 0; // idle wing beats
      this.tilt += (Math.cos(this.t * 2.6) * -0.08 - this.tilt) * Math.min(1, dt * 8);
      return;
    }

    if (this.state === "dead") {
      this.deadT += dt;
      this.speed = Math.max(0, this.speed - 420 * dt);
      this.x += this.speed * dt;
      if (!this.landed) {
        this.vy = Math.min(MAX_FALL * 1.2, this.vy + GRAVITY * dt);
        this.y += this.vy * dt;
        this.spin += dt * 9;
        if (this.y >= GROUND - BAT_R) {
          this.y = GROUND - BAT_R;
          this.landed = true;
          this.events.push({ type: "land" });
        }
      }
      this.tilt += (1.2 - this.tilt) * Math.min(1, dt * 6);
      return;
    }

    if (this.frozen) return;

    this.playT += dt;
    const targetSpeed = 176 + Math.min(86, this.score * 2.1);
    this.speed += (targetSpeed - this.speed) * Math.min(1, dt * 1.5);
    this.x += this.speed * dt;
    this.vy = Math.min(MAX_FALL, this.vy + GRAVITY * dt);
    this.y += this.vy * dt;
    if (this.y < CEILING) {
      this.y = CEILING;
      this.vy = Math.max(0, this.vy);
    }
    // nose follows the motion: up after a beat, down when falling
    const want = Math.max(-0.42, Math.min(1.05, this.vy / 620));
    this.tilt += (want - this.tilt) * Math.min(1, dt * (want > this.tilt ? 5 : 12));

    while (this.nextGateX < this.x + 1400) this.spawnGate();

    // scoring + collisions
    for (const g of this.gates) {
      if (!g.passed && this.x > g.x + GATE_W) {
        g.passed = true;
        this.score = g.i + 1;
        this.events.push({ type: "point", score: this.score });
        if (biomeOf(this.score) !== biomeOf(this.score - 1)) this.events.push({ type: "biome", biome: biomeOf(this.score) });
        if (this.best > 0 && this.score > this.best && !this.recordShown) {
          this.recordShown = true;
          this.events.push({ type: "record", score: this.score });
        }
      }
      if (this.safeT > 0) continue;
      if (this.x + BAT_R < g.x || this.x - BAT_R > g.x + GATE_W) continue;
      const c = this.gapCenter(g);
      const top = c - g.gap / 2;
      const bot = c + g.gap / 2;
      if (hitRect(this.x, this.y, BAT_R, g.x, -100, GATE_W, top + 100) || hitRect(this.x, this.y, BAT_R, g.x, bot, GATE_W, GROUND - bot)) {
        if (this.shield) {
          this.popShield();
          continue;
        }
        this.die(false);
        return;
      }
    }
    if (this.safeT > 0) this.safeT = Math.max(0, this.safeT - dt);
    for (const f of this.flies) {
      if (f.taken) {
        f.takenT += dt;
        continue;
      }
      const fy = this.flyY(f);
      if ((f.x - this.x) ** 2 + (fy - this.y) ** 2 < (BAT_R + (f.gold ? 14 : 16)) ** 2) {
        f.taken = true;
        this.fireflies += f.gold ? GOLD_VALUE : 1;
        if (f.gold) {
          this.golds++;
          this.slowT = GOLD_SLOW_S;
        }
        this.events.push({ type: "firefly", x: f.x, y: fy, count: this.fireflies, gold: !!f.gold });
        // 🛡️ every SHIELD_EVERY fireflies: a shield (they don't stack; one missed while holding one is just gone)
        while (this.fireflies >= this.nextShieldAt) {
          this.nextShieldAt += SHIELD_EVERY;
          if (!this.shield) {
            this.shield = true;
            this.shieldsGot++;
            this.events.push({ type: "shield" });
          }
        }
      }
    }
    if (this.y + BAT_R >= GROUND) {
      this.y = GROUND - BAT_R;
      if (this.shield || this.safeT > 0) {
        if (this.shield) this.popShield();
        this.vy = FLAP_VY * 1.05; // bounced off the ground
        this.flapT = 0;
      } else {
        this.die(true);
        return;
      }
    }

    // forget what is far behind
    while (this.gates.length && this.gates[0]!.x < this.x - 900) this.gates.shift();
    while (this.flies.length && this.flies[0]!.x < this.x - 900) this.flies.shift();
  }

  /** Tests / screenshots only: jump ahead to a score (gates ahead are made again from there). */
  debugSkip(score: number) {
    this.score = score;
    this.nextIndex = score;
    this.gates = [];
    this.flies = [];
    this.nextGateX = this.x + 300;
    while (this.nextGateX < this.x + 1400) this.spawnGate();
  }

  private popShield() {
    this.shield = false;
    this.safeT = SAFE_S;
    this.vy = Math.min(this.vy, FLAP_VY * 0.55);
    this.events.push({ type: "shieldPop" });
  }

  private die(ground: boolean) {
    this.state = "dead";
    this.deadT = 0;
    this.vy = ground ? 0 : -260;
    this.landed = ground;
    this.events.push({ type: "hit", ground });
  }
}

function hitRect(cx: number, cy: number, r: number, x: number, y: number, w: number, h: number) {
  const nx = Math.max(x, Math.min(cx, x + w));
  const ny = Math.max(y, Math.min(cy, y + h));
  return (cx - nx) ** 2 + (cy - ny) ** 2 < r * r;
}
