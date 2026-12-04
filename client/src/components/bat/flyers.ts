/**
 * 🦇 The flyers of Шмирколет (2026-12-03): the bat in five colourings (Шмирко, two single colours, two two-colour
 * ones) and two creatures bought with fireflies — a flying squirrel and a little dragon. All canvas paths, drawn
 * round (0, 0) at about the same size, so the hit circle (engine BAT_R) fits every one of them.
 */
import type { BatSkinId } from "@discord-clone/shared";

const TAU = Math.PI * 2;

interface BatColors {
  ear: string;
  earIn: string;
  body: [string, string, string];
  belly: string;
  bellyLine: string;
  wing: [string, string];
  line: string;
  /** "r,g,b" */
  halo: string;
  feet: string;
  /** "r,g,b" */
  eyeGlow: string;
  hi: string;
  /** a soft light round the wings */
  wingGlow?: string;
}

const BAT_COLORS: Record<string, BatColors> = {
  bat: {
    ear: "#8d6fd0", earIn: "#f3a6cf", body: ["#c9b2ff", "#9a7ce0", "#6d50b0"], belly: "rgba(240,228,255,0.75)", bellyLine: "rgba(160,130,210,0.6)",
    wing: ["#7a5bc4", "#4d3590"], line: "#2b1b4d", halo: "200,170,255", feet: "#3a2768", eyeGlow: "140,90,255", hi: "rgba(220,200,255,0.35)",
  },
  // Кюмюр: black as coal, ember-orange inside the ears and in the eyes
  coal: {
    ear: "#2a2a30", earIn: "#ff7a2a", body: ["#5d5d68", "#2b2b33", "#101014"], belly: "rgba(90,90,104,0.8)", bellyLine: "rgba(255,140,60,0.45)",
    wing: ["#33333c", "#0d0d11"], line: "#000000", halo: "255,140,70", feet: "#0a0a0d", eyeGlow: "255,120,40", hi: "rgba(255,170,110,0.3)",
  },
  emerald: {
    ear: "#2fae6c", earIn: "#c6ffd9", body: ["#b6ffd2", "#3ccb7f", "#177a49"], belly: "rgba(226,255,236,0.78)", bellyLine: "rgba(60,160,100,0.6)",
    wing: ["#22a565", "#0d5e38"], line: "#06301c", halo: "140,255,190", feet: "#0b4229", eyeGlow: "60,255,150", hi: "rgba(200,255,220,0.4)",
  },
  sunset: {
    ear: "#ffb347", earIn: "#ff8fb8", body: ["#fff0b0", "#ffc04d", "#e0762a"], belly: "rgba(255,246,220,0.8)", bellyLine: "rgba(220,140,60,0.6)",
    wing: ["#ff7eb3", "#6c3cc4"], line: "#4a1d3a", halo: "255,180,140", feet: "#7a3a1e", eyeGlow: "255,120,80", hi: "rgba(255,220,240,0.45)",
  },
  aurora: {
    ear: "#2e3f9e", earIn: "#5ff0d6", body: ["#7f9cff", "#3549b8", "#1b2366"], belly: "rgba(200,230,255,0.7)", bellyLine: "rgba(110,160,240,0.6)",
    wing: ["#38e6c8", "#8a4dff"], line: "#0d1240", halo: "90,240,220", feet: "#141a52", eyeGlow: "80,255,220", hi: "rgba(200,255,250,0.5)",
    wingGlow: "rgba(90,240,220,0.55)",
  },
};

/** Wing angle (radians, + = up) from the time since the last beat: a quick downstroke, a slower lift. */
export function wingAngle(flapT: number, now: number, dead: boolean) {
  if (dead) return 0.9 + Math.sin(now * 20) * 0.1;
  if (flapT < 0.09) return 0.95 - (flapT / 0.09) * 1.75; // down
  if (flapT < 0.32) return -0.8 + ((flapT - 0.09) / 0.23) * 1.25; // back up
  return 0.45 + Math.sin(now * 7) * 0.12; // gliding, wings a bit up
}

export function drawFlyer(c: CanvasRenderingContext2D, x: number, y: number, tilt: number, flapT: number, now: number, dead: boolean, spin: number, scale = 1, skin: BatSkinId = "rooster") {
  const squash = Math.max(0, 1 - flapT / 0.14);
  c.save();
  c.translate(x, y);
  c.rotate(dead ? tilt + Math.sin(spin) * 0.3 : tilt * 0.55);
  c.scale(scale * (1 + squash * 0.1), scale * (1 - squash * 0.09));
  const a = wingAngle(flapT, now, dead);
  if (skin === "rooster") rooster(c, a, flapT, now, dead);
  else if (skin === "squirrel") squirrel(c, a, flapT, now, dead);
  else if (skin === "dragon") dragon(c, a, flapT, now, dead);
  else bat(c, a, now, dead, BAT_COLORS[skin] ?? BAT_COLORS.bat!);
  c.restore();
}

function halo(c: CanvasRenderingContext2D, rgb: string) {
  const h = c.createRadialGradient(0, 0, 8, 0, 0, 46);
  h.addColorStop(0, `rgba(${rgb},0.28)`);
  h.addColorStop(1, `rgba(${rgb},0)`);
  c.fillStyle = h;
  c.fillRect(-46, -46, 92, 92);
}

function fuzzyBody(c: CanvasRenderingContext2D, cols: [string, string, string], line: string, r = 17.5) {
  const bg = c.createRadialGradient(-6, -8, 2, 0, 0, r + 4.5);
  bg.addColorStop(0, cols[0]);
  bg.addColorStop(0.6, cols[1]);
  bg.addColorStop(1, cols[2]);
  c.fillStyle = bg;
  c.strokeStyle = line;
  c.lineWidth = 1.8;
  c.beginPath();
  const n = 16;
  for (let i = 0; i <= n; i++) {
    const ang = (i / n) * TAU;
    const rr = r + (i % 2 ? 1.2 : -0.4);
    const px = Math.cos(ang) * rr;
    const py = Math.sin(ang) * rr * 0.96;
    if (i === 0) c.moveTo(px, py);
    else c.lineTo(px, py);
  }
  c.closePath();
  c.fill();
  c.stroke();
}

function rimLight(c: CanvasRenderingContext2D) {
  c.strokeStyle = "rgba(255,248,230,0.55)";
  c.lineWidth = 1.6;
  c.beginPath();
  c.arc(0, 0, 16, -1.3, 0.2);
  c.stroke();
}

/** eyes, cheeks and a mouth; `mouth` picks fangs (bat), buck teeth (squirrel) or a toothy grin (dragon) */
function face(c: CanvasRenderingContext2D, now: number, dead: boolean, eyeGlow: string, mouth: "fangs" | "teeth" | "dragon", ink = "#1a1030") {
  if (dead) {
    c.strokeStyle = ink;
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
    c.fillStyle = ink;
    c.beginPath();
    c.ellipse(0, 6, 2.6, 3, 0, 0, TAU);
    c.fill();
    return;
  }
  const blink = now % 3.7 < 0.12;
  for (const d of [-1, 1]) {
    if (blink) {
      c.strokeStyle = ink;
      c.lineWidth = 2;
      c.beginPath();
      c.arc(d * 6.5, -3, 4.5, 0.2, Math.PI - 0.2);
      c.stroke();
      continue;
    }
    c.fillStyle = ink;
    c.beginPath();
    c.ellipse(d * 6.5, -3, 5, 5.6, 0, 0, TAU);
    c.fill();
    const eg = c.createRadialGradient(d * 6.5, 0, 0, d * 6.5, -1, 5);
    eg.addColorStop(0, `rgba(${eyeGlow},0.65)`);
    eg.addColorStop(1, `rgba(${eyeGlow},0)`);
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
  c.fillStyle = "rgba(255,130,180,0.55)";
  for (const d of [-1, 1]) {
    c.beginPath();
    c.ellipse(d * 11.5, 3.5, 3.2, 2, 0, 0, TAU);
    c.fill();
  }
  c.strokeStyle = ink;
  c.lineWidth = 1.4;
  c.lineCap = "round";
  if (mouth === "teeth") {
    // a pink nose, a "w" mouth and two big front teeth
    c.fillStyle = "#e86a8a";
    c.beginPath();
    c.ellipse(0, 2.4, 2.4, 1.7, 0, 0, TAU);
    c.fill();
    c.beginPath();
    c.moveTo(-3.4, 4.6);
    c.quadraticCurveTo(-1.7, 6.6, 0, 4.4);
    c.quadraticCurveTo(1.7, 6.6, 3.4, 4.6);
    c.stroke();
    c.fillStyle = "#fffdf4";
    c.strokeStyle = "rgba(26,16,48,0.7)";
    c.lineWidth = 0.8;
    c.beginPath();
    c.roundRect(-2.2, 5, 2.1, 3.4, 0.6);
    c.roundRect(0.1, 5, 2.1, 3.4, 0.6);
    c.fill();
    c.stroke();
    // whiskers
    c.strokeStyle = "rgba(60,35,20,0.55)";
    c.lineWidth = 0.8;
    for (const d of [-1, 1]) {
      for (const k of [-1, 0, 1]) {
        c.beginPath();
        c.moveTo(d * 4, 3.5);
        c.lineTo(d * 14, 2 + k * 2.6);
        c.stroke();
      }
    }
    return;
  }
  c.beginPath();
  c.moveTo(-3.6, 3.2);
  c.quadraticCurveTo(-1.8, 5.2, 0, 3.6);
  c.quadraticCurveTo(1.8, 5.2, 3.6, 3.2);
  c.stroke();
  c.fillStyle = "#fff";
  c.beginPath();
  if (mouth === "dragon") {
    for (const tx of [-2.8, -0.6, 1.6]) {
      c.moveTo(tx, 4.1);
      c.lineTo(tx + 0.6, 5.8);
      c.lineTo(tx + 1.2, 4.1);
    }
  } else {
    c.moveTo(-2.6, 4.2);
    c.lineTo(-1.9, 6.4);
    c.lineTo(-1.2, 4.4);
    c.moveTo(1.2, 4.4);
    c.lineTo(1.9, 6.4);
    c.lineTo(2.6, 4.2);
  }
  c.fill();
}

/* ───────────── the bat ───────────── */

function bat(c: CanvasRenderingContext2D, a: number, now: number, dead: boolean, k: BatColors) {
  halo(c, k.halo);
  wing(c, a, 1, k);
  wing(c, a, -1, k);
  for (const d of [-1, 1]) {
    c.fillStyle = k.ear;
    c.strokeStyle = k.line;
    c.lineWidth = 1.6;
    c.beginPath();
    c.moveTo(d * 4, -13);
    c.quadraticCurveTo(d * 9, -34, d * 15, -30);
    c.quadraticCurveTo(d * 16, -18, d * 13, -9);
    c.closePath();
    c.fill();
    c.stroke();
    c.fillStyle = k.earIn;
    c.beginPath();
    c.moveTo(d * 7, -14);
    c.quadraticCurveTo(d * 10, -27, d * 13.5, -26);
    c.quadraticCurveTo(d * 13.5, -18, d * 11.5, -12);
    c.closePath();
    c.fill();
  }
  fuzzyBody(c, k.body, k.line);
  c.fillStyle = k.belly;
  c.beginPath();
  c.ellipse(0, 7.5, 9.5, 7.5, 0, 0, TAU);
  c.fill();
  c.strokeStyle = k.bellyLine;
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
  rimLight(c);
  face(c, now, dead, k.eyeGlow, "fangs");
  c.fillStyle = k.feet;
  for (const d of [-1, 1]) {
    c.beginPath();
    c.ellipse(d * 5, 17, 2.6, 1.8, 0, 0, TAU);
    c.fill();
  }
}

function wing(c: CanvasRenderingContext2D, angle: number, d: number, k: BatColors, spikes = false) {
  c.save();
  c.translate(d * 12, -1);
  c.scale(d, 1);
  c.rotate(-angle);
  const g = c.createLinearGradient(0, 0, 40, 0);
  g.addColorStop(0, k.wing[0]);
  g.addColorStop(1, k.wing[1]);
  if (k.wingGlow) {
    c.shadowColor = k.wingGlow;
    c.shadowBlur = 10;
  }
  c.fillStyle = g;
  c.strokeStyle = k.line;
  c.lineWidth = 1.6;
  c.lineJoin = "round";
  c.beginPath();
  c.moveTo(0, -4);
  c.quadraticCurveTo(16, -16, 36, -12);
  c.quadraticCurveTo(30, -3, 33, 4);
  c.quadraticCurveTo(24, 3, 24, 12);
  c.quadraticCurveTo(15, 7, 10, 14);
  c.quadraticCurveTo(5, 6, 0, 8);
  c.closePath();
  c.fill();
  c.shadowBlur = 0;
  c.stroke();
  c.strokeStyle = k.line;
  c.globalAlpha = 0.8;
  c.lineWidth = 1.2;
  c.beginPath();
  c.moveTo(2, -2);
  c.lineTo(33, 4);
  c.moveTo(2, -1);
  c.lineTo(24, 12);
  c.moveTo(2, 0);
  c.lineTo(10, 14);
  c.stroke();
  c.globalAlpha = 1;
  c.fillStyle = k.line;
  c.beginPath();
  c.moveTo(36, -12);
  c.lineTo(40, -15);
  c.lineTo(37, -10);
  c.fill();
  if (spikes) {
    // little spines along the top edge (the dragon)
    c.fillStyle = "#f4e2a6";
    for (const t of [0.3, 0.55, 0.8]) {
      const px = 36 * t;
      const py = -4 - 12 * Math.sin(t * Math.PI * 0.9);
      c.beginPath();
      c.moveTo(px - 2.4, py + 1);
      c.lineTo(px, py - 4.5);
      c.lineTo(px + 2.4, py + 1);
      c.fill();
    }
  }
  c.strokeStyle = k.hi;
  c.lineWidth = 1.2;
  c.beginPath();
  c.moveTo(4, -6);
  c.quadraticCurveTo(16, -14, 32, -11);
  c.stroke();
  c.restore();
}

/* ───────────── the flying squirrel ───────────── */

const SQ = { fur: ["#f2c08a", "#c9793e", "#8a4a22"] as [string, string, string], line: "#3d2010", belly: "#fff1dc", skin: "#d9925a", edge: "#f7d3a8" };

function squirrel(c: CanvasRenderingContext2D, a: number, flapT: number, now: number, dead: boolean) {
  halo(c, "255,200,140");
  // the big bushy tail behind, swaying, curling up at the end
  const sway = dead ? 0 : Math.sin(now * 3.2) * 0.12 + (flapT < 0.2 ? 0.15 * (1 - flapT / 0.2) : 0);
  c.save();
  c.translate(-8, 10);
  c.rotate(-0.35 + sway);
  const tg = c.createLinearGradient(-40, -10, 0, 10);
  tg.addColorStop(0, "#f6cf9c");
  tg.addColorStop(0.5, "#c9793e");
  tg.addColorStop(1, "#8a4a22");
  c.fillStyle = tg;
  c.strokeStyle = SQ.line;
  c.lineWidth = 1.6;
  c.beginPath();
  c.moveTo(4, 2);
  c.bezierCurveTo(-16, 14, -38, 10, -44, -6);
  c.bezierCurveTo(-48, -20, -38, -32, -28, -28);
  c.bezierCurveTo(-20, -25, -22, -14, -28, -14);
  c.bezierCurveTo(-24, -6, -12, -4, 0, -8);
  c.closePath();
  c.fill();
  c.stroke();
  // fur strokes on the tail
  c.strokeStyle = "rgba(255,236,200,0.55)";
  c.lineWidth = 1.1;
  for (let i = 0; i < 6; i++) {
    const t = i / 6;
    c.beginPath();
    c.moveTo(-6 - t * 34, 2 - t * 6);
    c.quadraticCurveTo(-10 - t * 34, -4 - t * 8, -4 - t * 36, -8 - t * 10);
    c.stroke();
  }
  c.restore();
  // the gliding skin between front and hind paws, both sides
  for (const d of [-1, 1]) membrane(c, a, d);
  // ears with tufts
  for (const d of [-1, 1]) {
    c.fillStyle = SQ.fur[1];
    c.strokeStyle = SQ.line;
    c.lineWidth = 1.6;
    c.beginPath();
    c.moveTo(d * 5, -13);
    c.quadraticCurveTo(d * 8, -28, d * 13, -27);
    c.quadraticCurveTo(d * 16, -19, d * 13, -10);
    c.closePath();
    c.fill();
    c.stroke();
    c.fillStyle = "#f7b7a0";
    c.beginPath();
    c.moveTo(d * 7.5, -14);
    c.quadraticCurveTo(d * 9.5, -23, d * 12, -22.5);
    c.quadraticCurveTo(d * 13.5, -17, d * 11.5, -12);
    c.closePath();
    c.fill();
    c.strokeStyle = SQ.fur[2];
    c.lineWidth = 1.4;
    c.beginPath();
    c.moveTo(d * 13, -27);
    c.lineTo(d * 14.5, -32);
    c.moveTo(d * 12.5, -27);
    c.lineTo(d * 11.5, -32.5);
    c.stroke();
  }
  fuzzyBody(c, SQ.fur, SQ.line);
  // a cream belly + face mask
  c.fillStyle = SQ.belly;
  c.beginPath();
  c.ellipse(0, 8.5, 10, 8, 0, 0, TAU);
  c.fill();
  c.fillStyle = "rgba(255,241,220,0.75)";
  c.beginPath();
  c.ellipse(0, 2, 7.5, 5, 0, 0, TAU);
  c.fill();
  rimLight(c);
  face(c, now, dead, "255,170,90", "teeth", "#24120a");
}

function membrane(c: CanvasRenderingContext2D, angle: number, d: number) {
  c.save();
  c.translate(d * 11, 2);
  c.scale(d, 1);
  // a squirrel spreads its limbs rather than beating: half the bat's swing
  c.rotate(-angle * 0.45);
  const g = c.createLinearGradient(0, 0, 32, 0);
  g.addColorStop(0, SQ.skin);
  g.addColorStop(1, "#a85f30");
  c.fillStyle = g;
  c.strokeStyle = SQ.line;
  c.lineWidth = 1.5;
  c.lineJoin = "round";
  c.beginPath();
  c.moveTo(0, -8);
  c.quadraticCurveTo(14, -15, 30, -12); // arm to the front paw
  c.quadraticCurveTo(25, 2, 26, 14); // the loose edge, sagging
  c.quadraticCurveTo(16, 16, 6, 18); // to the hind paw
  c.quadraticCurveTo(2, 8, 0, 6);
  c.closePath();
  c.fill();
  c.stroke();
  // a pale furry edge
  c.strokeStyle = SQ.edge;
  c.lineWidth = 2.2;
  c.beginPath();
  c.moveTo(29, -10);
  c.quadraticCurveTo(24.5, 2, 25, 13);
  c.stroke();
  // paws
  c.fillStyle = "#5a2f16";
  c.beginPath();
  c.ellipse(31, -12, 3, 2.2, -0.4, 0, TAU);
  c.ellipse(26, 15.5, 3, 2.2, 0.4, 0, TAU);
  c.fill();
  c.restore();
}

/* ───────────── shared bits for the side-view creatures ───────────── */

/** Wing direction for a creature seen from the side: up-back when lifted, down-back on the downstroke. */
const sideWing = (a: number) => Math.PI + a * 1.3;

function xEye(c: CanvasRenderingContext2D, x: number, y: number, r: number, ink: string) {
  c.strokeStyle = ink;
  c.lineWidth = 1.8;
  c.lineCap = "round";
  c.beginPath();
  c.moveTo(x - r, y - r);
  c.lineTo(x + r, y + r);
  c.moveTo(x + r, y - r);
  c.lineTo(x - r, y + r);
  c.stroke();
}

/* ───────────── Петльо, the goofy rooster (the default since 2026-12-04) ───────────── */

const RO = {
  line: "#2a140c",
  gold: "#f4b63a",
  orange: "#de6a1e",
  rust: "#a8401f",
  rustDark: "#6e2412",
  chest: ["#33404a", "#1a2228"] as [string, string],
  tail: "#123230",
  tailHi: ["#2f8a6c", "#3a5fb0"] as [string, string],
  red: "#d9282f",
  redDark: "#9c1720",
  beak: "#f5c33b",
  beakDark: "#c98a14",
  leg: "#d1a246",
};

function rooster(c: CanvasRenderingContext2D, a: number, flapT: number, now: number, dead: boolean) {
  halo(c, "255,190,110");
  const squawk = !dead && flapT < 0.28 ? 1 - flapT / 0.28 : 0;
  const wob = dead ? 0 : Math.sin(now * 9) * 0.06 + squawk * 0.18;

  // a loose feather drifting off after each beat
  if (!dead && flapT < 0.7) {
    const k = flapT / 0.7;
    c.save();
    c.translate(-10 - k * 46, 8 + k * 26 + Math.sin(k * 9) * 4);
    c.rotate(k * 5);
    c.globalAlpha = 1 - k;
    c.fillStyle = RO.rust;
    c.beginPath();
    c.ellipse(0, 0, 4.5, 1.7, 0, 0, TAU);
    c.fill();
    c.strokeStyle = RO.rustDark;
    c.lineWidth = 0.6;
    c.beginPath();
    c.moveTo(-4.5, 0);
    c.lineTo(4.5, 0);
    c.stroke();
    c.restore();
  }

  // TAIL: long dark sickle feathers, green / blue sheen, swaying
  const sway = dead ? 0.3 : Math.sin(now * 3.4) * 0.08 + (flapT < 0.25 ? 0.12 : 0);
  c.save();
  c.translate(-15, 0);
  c.rotate(sway);
  for (let k = 0; k < 5; k++) {
    const ex = -26 + k * 2.5;
    const ey = -24 + k * 6;
    c.lineCap = "round";
    c.strokeStyle = RO.line;
    c.lineWidth = 6.2 - k * 0.5;
    c.beginPath();
    c.moveTo(0, 2);
    c.bezierCurveTo(-8, -10 - k * 2, ex - 6, ey - 12, ex, ey);
    c.stroke();
    c.strokeStyle = RO.tail;
    c.lineWidth = 4 - k * 0.4;
    c.stroke();
    c.strokeStyle = RO.tailHi[k % 2];
    c.lineWidth = 1.1;
    c.beginPath();
    c.moveTo(-2, -1);
    c.bezierCurveTo(-8, -11 - k * 2, ex - 5, ey - 10, ex + 0.5, ey - 1);
    c.stroke();
  }
  // rust coverts at the base of the tail
  c.fillStyle = RO.rust;
  c.strokeStyle = RO.line;
  c.lineWidth = 1.2;
  for (const [x, y, r] of [
    [-4, -2, 0.6],
    [-6, 3, 0.2],
  ] as const) {
    c.beginPath();
    c.ellipse(x, y, 8, 3, r, 0, TAU);
    c.fill();
    c.stroke();
  }
  c.restore();

  // the far wing, darker, behind the body
  roosterWing(c, a, true);

  // LEGS dangling (kicking back on a beat)
  const kick = dead ? -0.6 : squawk * 0.5 + Math.sin(now * 6) * 0.06;
  for (const [lx, d] of [
    [-5, 0],
    [1, 1],
  ] as const) {
    c.save();
    c.translate(lx, 13);
    c.rotate(0.35 + kick + d * 0.15);
    c.strokeStyle = RO.line;
    c.lineCap = "round";
    c.lineWidth = 3.4;
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(0, 13);
    c.stroke();
    c.strokeStyle = RO.leg;
    c.lineWidth = 2;
    c.stroke();
    // toes
    c.strokeStyle = RO.leg;
    c.lineWidth = 1.5;
    c.beginPath();
    for (const t of [-0.7, 0, 0.7]) {
      c.moveTo(0, 13);
      c.lineTo(Math.sin(t) * 5, 13 + Math.cos(t) * 4);
    }
    c.stroke();
    c.restore();
  }

  // BODY: a dark chest, a rust back and saddle
  c.save();
  c.rotate(-0.12);
  const bg = c.createLinearGradient(0, -12, 0, 16);
  bg.addColorStop(0, RO.chest[0]);
  bg.addColorStop(1, RO.chest[1]);
  c.fillStyle = bg;
  c.strokeStyle = RO.line;
  c.lineWidth = 1.8;
  c.beginPath();
  c.ellipse(-3, 4, 16.5, 12.5, 0, 0, TAU);
  c.fill();
  c.stroke();
  c.save();
  c.clip();
  const sg = c.createLinearGradient(0, -10, 0, 6);
  sg.addColorStop(0, RO.orange);
  sg.addColorStop(1, RO.rust);
  c.fillStyle = sg;
  c.beginPath();
  c.ellipse(-8, -6, 15, 9, -0.1, 0, TAU);
  c.fill();
  // feather scallops on the chest
  c.strokeStyle = "rgba(90,140,150,0.35)";
  c.lineWidth = 1;
  for (let i = 0; i < 9; i++) {
    const fx = 2 + (i % 3) * 4.5 + (Math.floor(i / 3) % 2) * 2;
    const fy = 3 + Math.floor(i / 3) * 4;
    c.beginPath();
    c.arc(fx, fy, 2.6, 0.2, Math.PI - 0.2);
    c.stroke();
  }
  c.restore();
  c.restore();

  // NECK HACKLES: long golden-orange pointed feathers from the head down over the shoulders
  c.save();
  const hg = c.createLinearGradient(0, -22, 0, 4);
  hg.addColorStop(0, RO.gold);
  hg.addColorStop(1, RO.orange);
  c.fillStyle = hg;
  c.strokeStyle = RO.line;
  c.lineWidth = 1.5;
  c.lineJoin = "round";
  c.beginPath();
  c.moveTo(16, -18);
  c.quadraticCurveTo(18, -6, 14, 2);
  // a jagged lower edge of pointed feathers, right → left
  const pts: [number, number][] = [
    [11, 6],
    [8, 1],
    [4, 6],
    [1, 0],
    [-3, 4],
    [-5, -2],
    [-10, 0],
    [-7, -7],
  ];
  for (const [px, py] of pts) c.lineTo(px, py);
  c.quadraticCurveTo(-2, -16, 6, -21);
  c.closePath();
  c.fill();
  c.stroke();
  c.strokeStyle = "rgba(255,230,150,0.6)";
  c.lineWidth = 0.9;
  for (let i = 0; i < 5; i++) {
    c.beginPath();
    c.moveTo(9 - i * 3.2, -15 + i);
    c.quadraticCurveTo(8 - i * 3.6, -7 + i, 9 - i * 3.8, 1 + (i % 2) * 3);
    c.stroke();
  }
  c.restore();

  // HEAD
  const hx = 12;
  const hy = -16;
  // the comb: big, serrated, wobbling; the front lobe flops forward
  c.save();
  c.translate(hx - 1, hy - 8);
  c.rotate(dead ? 0.7 : wob);
  c.fillStyle = RO.red;
  c.strokeStyle = RO.line;
  c.lineWidth = 1.5;
  c.beginPath();
  c.moveTo(-8, 3);
  c.quadraticCurveTo(-12, -6, -8, -9);
  c.quadraticCurveTo(-6, -4, -4, -5);
  c.quadraticCurveTo(-5, -14, 0, -15);
  c.quadraticCurveTo(1, -8, 2, -8);
  c.quadraticCurveTo(3, -16, 8, -14);
  c.quadraticCurveTo(7, -9, 7, -6);
  c.quadraticCurveTo(12, -11, 15, -7); // the floppy front lobe
  c.quadraticCurveTo(17, -2, 13, 1);
  c.quadraticCurveTo(10, 0, 8, 3);
  c.closePath();
  c.fill();
  c.stroke();
  c.fillStyle = "rgba(255,140,140,0.5)";
  c.beginPath();
  c.ellipse(-1, -9, 1.6, 3.5, -0.2, 0, TAU);
  c.ellipse(5, -10, 1.5, 3, 0.2, 0, TAU);
  c.fill();
  c.restore();

  // HEAD turned to the viewer (2026-12-04, owner: look at me, both eyes the same, tongue out)
  const headG = c.createRadialGradient(hx - 3, hy - 4, 1, hx, hy, 11);
  headG.addColorStop(0, "#ffcf6a");
  headG.addColorStop(1, RO.orange);
  c.fillStyle = headG;
  c.strokeStyle = RO.line;
  c.lineWidth = 1.6;
  c.beginPath();
  c.ellipse(hx, hy, 10, 9.5, 0, 0, TAU);
  c.fill();
  c.stroke();
  // the red bare skin round both eyes
  c.fillStyle = RO.red;
  for (const d of [-1, 1]) {
    c.beginPath();
    c.ellipse(hx + d * 4.2, hy - 1.5, 4.6, 5.2, 0, 0, TAU);
    c.fill();
  }

  // the wattle, two lobes under the beak, jiggling
  const jig = dead ? 0 : Math.sin(now * 11) * 0.8 + squawk * 1.5;
  c.fillStyle = RO.red;
  c.strokeStyle = RO.line;
  c.lineWidth = 1.3;
  for (const d of [-1, 1]) {
    c.beginPath();
    c.ellipse(hx + d * 2.4 + jig * 0.3 * d, hy + 10, 2.6, 4.4, d * 0.15, 0, TAU);
    c.fill();
    c.stroke();
  }

  // the BEAK seen from the front: wide open, the tongue hanging out (always — he's goofy)
  const open = dead ? 4.5 : 2.2 + squawk * 3 + Math.max(0, Math.sin(now * 2.3)) * 0.6;
  const by = hy + 2;
  // mouth inside
  c.fillStyle = "#5a1418";
  c.beginPath();
  c.ellipse(hx, by + 2.4 + open * 0.5, 3.4, 1.4 + open * 0.5, 0, 0, TAU);
  c.fill();
  // lower beak
  c.fillStyle = RO.beakDark;
  c.strokeStyle = RO.line;
  c.lineWidth = 1.3;
  c.beginPath();
  c.moveTo(hx - 3.6, by + 2.5 + open * 0.6);
  c.quadraticCurveTo(hx, by + 4 + open * 1.2, hx + 3.6, by + 2.5 + open * 0.6);
  c.lineTo(hx, by + 6.5 + open);
  c.closePath();
  c.fill();
  c.stroke();
  // the tongue: long, pink, lolling out to one side, wiggling
  const wig = dead ? 1.5 : Math.sin(now * 5) * 1.2 + squawk * 1.5;
  const tl = dead ? 13 : 9 + squawk * 2;
  c.fillStyle = "#f07b8c";
  c.strokeStyle = RO.line;
  c.lineWidth = 1.2;
  c.beginPath();
  c.moveTo(hx - 1.8, by + 3 + open * 0.5);
  c.quadraticCurveTo(hx - 1 + wig, by + 4 + open + tl * 0.5, hx + 1.6 + wig, by + 4 + open + tl);
  c.quadraticCurveTo(hx + 4.6 + wig, by + 4.4 + open + tl, hx + 4 + wig * 0.8, by + 2 + open + tl * 0.6);
  c.quadraticCurveTo(hx + 3, by + 3 + open * 0.8, hx + 1.8, by + 3 + open * 0.5);
  c.closePath();
  c.fill();
  c.stroke();
  c.strokeStyle = "rgba(160,40,60,0.6)";
  c.lineWidth = 0.8;
  c.beginPath();
  c.moveTo(hx + 0.2, by + 4 + open * 0.6);
  c.quadraticCurveTo(hx + 1 + wig * 0.6, by + 4 + open + tl * 0.5, hx + 2.6 + wig * 0.9, by + 3 + open + tl * 0.8);
  c.stroke();
  // upper beak: a short wide wedge pointing down at you, with nostrils
  c.fillStyle = RO.beak;
  c.strokeStyle = RO.line;
  c.lineWidth = 1.3;
  c.beginPath();
  c.moveTo(hx - 4.4, by - 1.5);
  c.quadraticCurveTo(hx, by - 3.5, hx + 4.4, by - 1.5);
  c.quadraticCurveTo(hx + 3.8, by + 2.5, hx, by + 3.6 + open * 0.3);
  c.quadraticCurveTo(hx - 3.8, by + 2.5, hx - 4.4, by - 1.5);
  c.closePath();
  c.fill();
  c.stroke();
  c.fillStyle = "rgba(255,250,210,0.6)";
  c.beginPath();
  c.ellipse(hx - 1.2, by - 0.6, 1.6, 0.8, -0.3, 0, TAU);
  c.fill();
  c.fillStyle = RO.line;
  for (const d of [-1, 1]) {
    c.beginPath();
    c.ellipse(hx + d * 1.6, by - 1.2, 0.6, 0.4, 0, 0, TAU);
    c.fill();
  }

  // EYES: two big equal goofy eyes looking straight at you, heavy sleepy lids
  if (dead) {
    xEye(c, hx - 4.2, hy - 2.5, 2.6, RO.line);
    xEye(c, hx + 4.2, hy - 2.5, 2.6, RO.line);
  } else {
    const blink = now % 4.3 < 0.14;
    const lid = squawk > 0.3 ? 0.15 : 0.45 + Math.sin(now * 0.7) * 0.07; // eyes pop open when he squawks
    const lx = Math.sin(now * 1.3) * 0.4;
    for (const d of [-1, 1]) {
      const ex = hx + d * 4.2;
      const ey = hy - 2.8;
      const rx = 3.9;
      const ry = 4.7;
      c.fillStyle = "#fffdf2";
      c.strokeStyle = RO.line;
      c.lineWidth = 1.3;
      c.beginPath();
      c.ellipse(ex, ey, rx, ry, 0, 0, TAU);
      c.fill();
      c.stroke();
      if (!blink) {
        const px = ex - d * 0.5 + lx;
        const py = ey + 1.3;
        c.fillStyle = "#3a7bc8";
        c.beginPath();
        c.arc(px, py, 2, 0, TAU);
        c.fill();
        c.fillStyle = "#111";
        c.beginPath();
        c.arc(px, py, 1.05, 0, TAU);
        c.fill();
        c.fillStyle = "#fff";
        c.beginPath();
        c.arc(px + 0.7, py - 0.7, 0.55, 0, TAU);
        c.fill();
      }
      const lk = blink ? 1 : lid;
      c.save();
      c.beginPath();
      c.ellipse(ex, ey, rx, ry, 0, 0, TAU);
      c.clip();
      c.fillStyle = RO.red;
      c.fillRect(ex - rx - 1, ey - ry - 1, rx * 2 + 2, ry * 2 * lk + 1);
      c.restore();
      c.strokeStyle = RO.redDark;
      c.lineWidth = 1.4;
      c.beginPath();
      c.moveTo(ex - rx, ey - ry + ry * 2 * lk);
      c.lineTo(ex + rx, ey - ry + ry * 2 * lk);
      c.stroke();
    }
  }

  // the near wing on top
  roosterWing(c, a, false);
}

function roosterWing(c: CanvasRenderingContext2D, a: number, far: boolean) {
  c.save();
  c.translate(far ? 0 : -3, far ? -3 : -1);
  c.rotate(sideWing(a));
  if (far) c.globalAlpha = 0.85;
  // long dark primaries, fanned at the end
  for (let k = 4; k >= 0; k--) {
    c.save();
    c.translate(14 - k * 1.2, -1 - k * 2.6);
    c.rotate(-0.12 - k * 0.16);
    c.fillStyle = far ? "#0e1c1c" : k % 2 ? "#1c3a36" : "#24324f";
    c.strokeStyle = RO.line;
    c.lineWidth = 1.2;
    c.beginPath();
    c.ellipse(9, 0, 12, 3, 0, 0, TAU);
    c.fill();
    c.stroke();
    c.strokeStyle = "rgba(90,180,150,0.45)";
    c.lineWidth = 0.8;
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(19, 0);
    c.stroke();
    c.restore();
  }
  // rust coverts near the shoulder, in rows
  c.fillStyle = far ? RO.rustDark : RO.rust;
  c.strokeStyle = RO.line;
  c.lineWidth = 1.4;
  c.beginPath();
  c.ellipse(8, -3, 11, 6.5, -0.1, 0, TAU);
  c.fill();
  c.stroke();
  c.strokeStyle = "rgba(255,190,120,0.4)";
  c.lineWidth = 0.9;
  for (let i = 0; i < 3; i++) {
    c.beginPath();
    c.arc(4 + i * 5, -3, 3, -0.3, Math.PI * 0.8, true);
    c.stroke();
  }
  c.restore();
}

/* ───────────── Спаска, the little dragon (side view, redrawn 2026-12-04: "more like a dragon") ───────────── */

const DRG = {
  line: "#0f2a16",
  body: ["#9be07a", "#3fa85a", "#1d6a36"] as [string, string, string],
  belly: "#f3d98a",
  bellyLine: "rgba(170,110,30,0.6)",
  horn: "#f1e2b4",
  spike: "#e0782c",
  wing: ["#f0a048", "#b8521c"] as [string, string],
  bone: "#2f7a44",
};

function dragon(c: CanvasRenderingContext2D, a: number, flapT: number, now: number, dead: boolean) {
  halo(c, "190,255,150");
  const sway = dead ? 0.2 : Math.sin(now * 3) * 0.12;

  // TAIL: long, tapering, spiked, with a spade at the end
  c.save();
  c.translate(-14, 8);
  c.rotate(sway);
  const tailPath = () => {
    c.beginPath();
    c.moveTo(0, 0);
    c.bezierCurveTo(-10, 10, -24, 8, -36, -4);
  };
  c.lineCap = "round";
  tailPath();
  c.strokeStyle = DRG.line;
  c.lineWidth = 9;
  c.stroke();
  tailPath();
  const tg = c.createLinearGradient(0, 0, -36, 0);
  tg.addColorStop(0, DRG.body[1]);
  tg.addColorStop(1, DRG.body[2]);
  c.strokeStyle = tg;
  c.lineWidth = 6;
  c.stroke();
  // spikes along the top of the tail
  c.fillStyle = DRG.spike;
  for (const t of [0.2, 0.45, 0.7]) {
    const mt = 1 - t;
    const px = 3 * mt * mt * t * -10 + 3 * mt * t * t * -24 + t * t * t * -36;
    const py = 3 * mt * mt * t * 10 + 3 * mt * t * t * 8 + t * t * t * -4;
    c.beginPath();
    c.moveTo(px - 2.6, py - 2);
    c.lineTo(px - 1, py - 7);
    c.lineTo(px + 2.2, py - 2.5);
    c.closePath();
    c.fill();
  }
  // the spade
  c.translate(-36, -4);
  c.rotate(-0.7);
  c.fillStyle = DRG.spike;
  c.strokeStyle = DRG.line;
  c.lineWidth = 1.4;
  c.beginPath();
  c.moveTo(0, 0);
  c.quadraticCurveTo(-4, -6, -10, -2);
  c.lineTo(-6, 0);
  c.lineTo(-10, 3);
  c.quadraticCurveTo(-4, 6, 0, 0);
  c.closePath();
  c.fill();
  c.stroke();
  c.restore();

  // far wing + far legs behind the body
  dragonWing(c, a, true);
  dragonLeg(c, -6, 11, true, dead);

  // BODY
  const bg = c.createRadialGradient(-6, -2, 2, -3, 4, 18);
  bg.addColorStop(0, DRG.body[0]);
  bg.addColorStop(0.55, DRG.body[1]);
  bg.addColorStop(1, DRG.body[2]);
  c.fillStyle = bg;
  c.strokeStyle = DRG.line;
  c.lineWidth = 1.8;
  c.beginPath();
  c.ellipse(-4, 5, 15, 10.5, -0.12, 0, TAU);
  c.fill();
  c.stroke();
  // belly plates
  c.save();
  c.beginPath();
  c.ellipse(-4, 5, 15, 10.5, -0.12, 0, TAU);
  c.clip();
  c.fillStyle = DRG.belly;
  c.beginPath();
  c.ellipse(-1, 14, 14, 6.5, -0.12, 0, TAU);
  c.fill();
  c.strokeStyle = DRG.bellyLine;
  c.lineWidth = 1;
  for (let i = -3; i <= 3; i++) {
    c.beginPath();
    c.moveTo(-1 + i * 4, 8.5 - i * 0.5);
    c.quadraticCurveTo(-1 + i * 4 + 1.6, 12, -1 + i * 4 + 0.6, 16);
    c.stroke();
  }
  // scales
  c.fillStyle = "rgba(15,60,30,0.25)";
  for (const [sx, sy] of [
    [-12, -1],
    [-8, -3],
    [-4, -4],
    [-10, 3],
    [-6, 1],
    [-14, 4],
  ] as const) {
    c.beginPath();
    c.arc(sx, sy, 1.6, Math.PI, 0);
    c.fill();
  }
  c.restore();

  // back spikes from the neck to the tail
  c.fillStyle = DRG.spike;
  c.strokeStyle = DRG.line;
  c.lineWidth = 1;
  for (const [sx, sy, h, r] of [
    [8, -13, 5, 0.5],
    [4, -8, 5.5, 0.3],
    [-2, -5, 6, 0.1],
    [-8, -5, 5.5, -0.1],
    [-14, -2, 4.5, -0.3],
  ] as const) {
    c.save();
    c.translate(sx, sy);
    c.rotate(r - 0.4);
    c.beginPath();
    c.moveTo(-2.6, 0.5);
    c.lineTo(0, -h);
    c.lineTo(2.6, 0.5);
    c.closePath();
    c.fill();
    c.stroke();
    c.restore();
  }

  // NECK: a thick S rising to the head, plated in front
  c.fillStyle = DRG.body[1];
  c.strokeStyle = DRG.line;
  c.lineWidth = 1.8;
  c.beginPath();
  c.moveTo(0, -6);
  c.quadraticCurveTo(6, -10, 9, -19);
  c.lineTo(19, -15);
  c.quadraticCurveTo(14, -6, 11, 7);
  c.closePath();
  c.fill();
  c.stroke();
  c.fillStyle = DRG.belly;
  c.beginPath();
  c.moveTo(11, 6);
  c.quadraticCurveTo(13.5, -5, 18, -14);
  c.lineTo(19, -13);
  c.quadraticCurveTo(16, -4, 13.5, 6);
  c.closePath();
  c.fill();

  // HEAD: a skull with a long snout, a jaw, horns and a cheek frill
  const hx = 16;
  const hy = -19;
  // horns sweeping back
  c.fillStyle = DRG.horn;
  c.strokeStyle = DRG.line;
  c.lineWidth = 1.3;
  for (const [ox, len, lift] of [
    [0, 13, 7],
    [3, 11, 4],
  ] as const) {
    c.beginPath();
    c.moveTo(hx - 2 + ox, hy - 4);
    c.quadraticCurveTo(hx - 6 + ox, hy - 6 - lift, hx - len + ox, hy - 4 - lift);
    c.quadraticCurveTo(hx - 5 + ox, hy - 3 - lift * 0.3, hx + 1 + ox, hy - 1);
    c.closePath();
    c.fill();
    c.stroke();
  }
  // cheek frill
  c.fillStyle = DRG.wing[1];
  c.beginPath();
  c.moveTo(hx - 3, hy + 1);
  c.lineTo(hx - 10, hy + 3);
  c.lineTo(hx - 6, hy + 5);
  c.lineTo(hx - 9, hy + 8);
  c.lineTo(hx - 2, hy + 6);
  c.closePath();
  c.fill();
  c.stroke();
  // jaw (opens a little on a beat)
  const jaw = dead ? 3.5 : flapT < 0.3 ? (1 - flapT / 0.3) * 2.5 : 0;
  c.fillStyle = DRG.body[1];
  c.beginPath();
  c.moveTo(hx, hy + 3);
  c.quadraticCurveTo(hx + 8, hy + 5 + jaw, hx + 14, hy + 3 + jaw);
  c.quadraticCurveTo(hx + 8, hy + 8 + jaw, hx - 1, hy + 7);
  c.closePath();
  c.fill();
  c.stroke();
  // skull + snout
  const sg = c.createLinearGradient(hx, hy - 8, hx, hy + 5);
  sg.addColorStop(0, DRG.body[0]);
  sg.addColorStop(1, DRG.body[1]);
  c.fillStyle = sg;
  c.beginPath();
  c.moveTo(hx - 6, hy + 2);
  c.quadraticCurveTo(hx - 7, hy - 7, hx, hy - 7);
  c.quadraticCurveTo(hx + 5, hy - 7, hx + 8, hy - 3.5);
  c.quadraticCurveTo(hx + 13, hy - 3.5, hx + 15.5, hy - 1);
  c.quadraticCurveTo(hx + 16.5, hy + 2.5, hx + 14, hy + 3);
  c.quadraticCurveTo(hx + 6, hy + 4, hx - 1, hy + 5);
  c.quadraticCurveTo(hx - 5, hy + 5, hx - 6, hy + 2);
  c.closePath();
  c.fill();
  c.stroke();
  // teeth peeking down
  c.fillStyle = "#fff";
  for (const tx of [hx + 5, hx + 8.5, hx + 12]) {
    c.beginPath();
    c.moveTo(tx - 1, hy + 3.6);
    c.lineTo(tx, hy + 6);
    c.lineTo(tx + 1, hy + 3.4);
    c.closePath();
    c.fill();
  }
  // nostril + a brow ridge
  c.fillStyle = DRG.line;
  c.beginPath();
  c.ellipse(hx + 13.5, hy - 1.2, 1.2, 0.8, 0.4, 0, TAU);
  c.fill();
  c.strokeStyle = DRG.line;
  c.lineWidth = 1.6;
  c.beginPath();
  c.moveTo(hx - 2, hy - 5.5);
  c.quadraticCurveTo(hx + 2, hy - 7.5, hx + 6, hy - 4.5);
  c.stroke();
  // the eye: big and bright, a slit pupil
  if (dead) xEye(c, hx + 1.5, hy - 2, 2.4, DRG.line);
  else {
    const blink = now % 3.9 < 0.12;
    if (blink) {
      c.beginPath();
      c.moveTo(hx - 2, hy - 2);
      c.quadraticCurveTo(hx + 1.5, hy, hx + 5, hy - 2);
      c.stroke();
    } else {
      c.fillStyle = "#ffd34a";
      c.strokeStyle = DRG.line;
      c.lineWidth = 1.2;
      c.beginPath();
      c.ellipse(hx + 1.5, hy - 2, 3.6, 3.2, 0, 0, TAU);
      c.fill();
      c.stroke();
      c.fillStyle = "#1a1208";
      c.beginPath();
      c.ellipse(hx + 2.3, hy - 2, 1, 2.6, 0, 0, TAU);
      c.fill();
      c.fillStyle = "#fff";
      c.beginPath();
      c.arc(hx + 3, hy - 3.2, 0.8, 0, TAU);
      c.fill();
    }
  }
  // smoke + sparks from the nostril on a beat
  if (!dead && flapT < 0.45) {
    const k = flapT / 0.45;
    for (let i = 0; i < 5; i++) {
      const px = hx + 16 + k * (10 + i * 3) + Math.sin(i * 5 + now * 8) * 1.5;
      const py = hy - 2 - k * (4 + i * 2.5);
      c.fillStyle = i < 2 ? `rgba(150,150,150,${0.4 * (1 - k)})` : `rgba(255,${130 + i * 25},50,${0.9 * (1 - k)})`;
      c.beginPath();
      c.arc(px, py, (i < 2 ? 2.6 : 1.4) + (1 - k) * 1.1, 0, TAU);
      c.fill();
    }
  }

  // near legs, a little arm, then the near wing on top
  dragonLeg(c, -2, 12, false, dead);
  c.fillStyle = DRG.body[1];
  c.strokeStyle = DRG.line;
  c.lineWidth = 1.3;
  c.beginPath();
  c.ellipse(10, 6, 2.4, 4.5, -0.5, 0, TAU);
  c.fill();
  c.stroke();
  c.fillStyle = DRG.horn;
  for (const k of [0, 1, 2]) {
    c.beginPath();
    c.arc(12 + k * 1.4, 9.5 - k * 0.3, 0.9, 0, TAU);
    c.fill();
  }
  dragonWing(c, a, false);
}

function dragonLeg(c: CanvasRenderingContext2D, x: number, y: number, far: boolean, dead: boolean) {
  c.save();
  c.translate(x, y);
  c.rotate(dead ? -0.5 : 0.5);
  c.fillStyle = far ? DRG.body[2] : DRG.body[1];
  c.strokeStyle = DRG.line;
  c.lineWidth = 1.4;
  c.beginPath();
  c.ellipse(0, 3, 4, 6, 0, 0, TAU);
  c.fill();
  c.stroke();
  c.beginPath();
  c.ellipse(1, 9, 4.2, 2, 0, 0, TAU);
  c.fill();
  c.stroke();
  c.fillStyle = DRG.horn;
  for (const k of [0, 1, 2]) {
    c.beginPath();
    c.moveTo(3 + k * 1.6 - 0.8, 9.5);
    c.lineTo(4 + k * 1.6, 12);
    c.lineTo(4 + k * 1.6 + 0.6, 9.5);
    c.fill();
  }
  c.restore();
}

/** A leathery wing: an arm bone, three fingers, a scalloped membrane between them; side view. */
function dragonWing(c: CanvasRenderingContext2D, a: number, far: boolean) {
  c.save();
  c.translate(far ? 2 : -1, far ? -9 : -6);
  c.rotate(sideWing(a));
  if (far) c.globalAlpha = 0.8;
  const wrist: [number, number] = [15, 3];
  const tips: [number, number][] = [
    [38, 2],
    [33, -12],
    [22, -20],
  ];
  // the membrane: from the shoulder along the arm to the first tip, scallops between the tips, back to the body
  const g = c.createLinearGradient(0, 0, 36, -10);
  g.addColorStop(0, far ? "#a0581f" : DRG.wing[0]);
  g.addColorStop(1, far ? "#6e3110" : DRG.wing[1]);
  c.fillStyle = g;
  c.strokeStyle = DRG.line;
  c.lineWidth = 1.5;
  c.lineJoin = "round";
  c.beginPath();
  c.moveTo(0, 0);
  c.lineTo(wrist[0], wrist[1]);
  c.lineTo(tips[0]![0], tips[0]![1]);
  c.quadraticCurveTo(30, -3, tips[1]![0], tips[1]![1]);
  c.quadraticCurveTo(24, -10, tips[2]![0], tips[2]![1]);
  c.quadraticCurveTo(12, -12, 2, -9);
  c.closePath();
  c.fill();
  c.stroke();
  // veins
  c.strokeStyle = "rgba(120,50,10,0.35)";
  c.lineWidth = 0.8;
  for (const [tx, ty] of tips) {
    c.beginPath();
    c.moveTo(wrist[0] + 2, wrist[1] - 2);
    c.quadraticCurveTo((wrist[0] + tx) / 2, (wrist[1] + ty) / 2 - 4, tx - 3, ty - 2);
    c.stroke();
  }
  // bones: the arm and the fingers
  c.strokeStyle = far ? DRG.body[2] : DRG.bone;
  c.lineCap = "round";
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(0, 0);
  c.lineTo(wrist[0], wrist[1]);
  for (const [tx, ty] of tips) {
    c.moveTo(wrist[0], wrist[1]);
    c.lineTo(tx, ty);
  }
  c.stroke();
  c.strokeStyle = DRG.line;
  c.lineWidth = 0.8;
  c.stroke();
  // a claw at the wrist + at the tips
  c.fillStyle = DRG.horn;
  c.beginPath();
  c.moveTo(wrist[0] - 1, wrist[1] + 1);
  c.lineTo(wrist[0] + 3, wrist[1] + 5);
  c.lineTo(wrist[0] + 2, wrist[1]);
  c.fill();
  for (const [tx, ty] of tips) {
    c.beginPath();
    c.arc(tx, ty, 1.2, 0, TAU);
    c.fill();
  }
  c.restore();
}
