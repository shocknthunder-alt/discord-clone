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

export function drawFlyer(c: CanvasRenderingContext2D, x: number, y: number, tilt: number, flapT: number, now: number, dead: boolean, spin: number, scale = 1, skin: BatSkinId = "bat") {
  const squash = Math.max(0, 1 - flapT / 0.14);
  c.save();
  c.translate(x, y);
  c.rotate(dead ? tilt + Math.sin(spin) * 0.3 : tilt * 0.55);
  c.scale(scale * (1 + squash * 0.1), scale * (1 - squash * 0.09));
  const a = wingAngle(flapT, now, dead);
  if (skin === "squirrel") squirrel(c, a, flapT, now, dead);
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

/* ───────────── the little dragon ───────────── */

const DR: BatColors = {
  ear: "#3fae5a", earIn: "#f4e2a6", body: ["#b8f59a", "#4fc06a", "#1f7a3e"], belly: "#ffe7a0", bellyLine: "rgba(200,140,40,0.6)",
  wing: ["#5fd07a", "#c0661f"], line: "#123d1f", halo: "190,255,150", feet: "#174d28", eyeGlow: "255,190,60", hi: "rgba(230,255,200,0.45)",
};

function dragon(c: CanvasRenderingContext2D, a: number, flapT: number, now: number, dead: boolean) {
  halo(c, DR.halo);
  // the tail with a spade tip, curling below
  const sway = dead ? 0 : Math.sin(now * 3) * 0.15;
  c.save();
  c.translate(-6, 12);
  c.rotate(0.25 + sway);
  c.strokeStyle = DR.line;
  c.lineWidth = 7.5;
  c.lineCap = "round";
  c.beginPath();
  c.moveTo(0, 0);
  c.bezierCurveTo(-14, 10, -26, 4, -30, -6);
  c.stroke();
  c.strokeStyle = DR.body[1];
  c.lineWidth = 5;
  c.stroke();
  c.fillStyle = "#c0661f";
  c.strokeStyle = DR.line;
  c.lineWidth = 1.4;
  c.beginPath();
  c.moveTo(-30, -4);
  c.lineTo(-38, -10);
  c.lineTo(-31, -16);
  c.lineTo(-27, -9);
  c.closePath();
  c.fill();
  c.stroke();
  c.restore();
  wing(c, a, 1, DR, true);
  wing(c, a, -1, DR, true);
  // horns + a crest of little spikes
  for (const d of [-1, 1]) {
    c.fillStyle = "#f4e2a6";
    c.strokeStyle = DR.line;
    c.lineWidth = 1.4;
    c.beginPath();
    c.moveTo(d * 6, -14);
    c.quadraticCurveTo(d * 10, -26, d * 17, -28);
    c.quadraticCurveTo(d * 13, -22, d * 12, -12);
    c.closePath();
    c.fill();
    c.stroke();
  }
  c.fillStyle = "#c0661f";
  for (const [sx, sy, h] of [
    [-3.5, -16, 5],
    [0, -18, 6.5],
    [3.5, -16, 5],
  ] as const) {
    c.beginPath();
    c.moveTo(sx - 2.4, sy + 2);
    c.lineTo(sx, sy - h);
    c.lineTo(sx + 2.4, sy + 2);
    c.fill();
  }
  fuzzyBody(c, DR.body, DR.line, 17);
  // a scaly belly
  c.fillStyle = DR.belly;
  c.beginPath();
  c.ellipse(0, 9, 9, 7.5, 0, 0, TAU);
  c.fill();
  c.strokeStyle = DR.bellyLine;
  c.lineWidth = 1;
  for (const yy of [6, 9.5, 13]) {
    c.beginPath();
    c.moveTo(-7 + Math.abs(yy - 9) * 0.5, yy);
    c.quadraticCurveTo(0, yy + 1.6, 7 - Math.abs(yy - 9) * 0.5, yy);
    c.stroke();
  }
  // freckle scales on the head
  c.fillStyle = "rgba(20,90,40,0.35)";
  for (const [fx, fy] of [
    [-11, -9],
    [-8, -12],
    [10, -10],
    [12, -6],
  ] as const) {
    c.beginPath();
    c.arc(fx, fy, 1.3, 0, TAU);
    c.fill();
  }
  rimLight(c);
  face(c, now, dead, DR.eyeGlow, "dragon", "#10240f");
  // nostrils + a puff of sparks on a wing beat
  c.fillStyle = "rgba(16,36,15,0.7)";
  c.beginPath();
  c.arc(-1.6, 1.6, 0.7, 0, TAU);
  c.arc(1.6, 1.6, 0.7, 0, TAU);
  c.fill();
  if (!dead && flapT < 0.35) {
    const k = flapT / 0.35;
    for (let i = 0; i < 4; i++) {
      const px = (i - 1.5) * 3 + Math.sin(i * 7 + now * 9) * 1.5;
      const py = -2 - k * (8 + i * 3);
      c.fillStyle = `rgba(255,${150 + i * 25},60,${0.85 * (1 - k)})`;
      c.beginPath();
      c.arc(px + 14 + k * 6, py, 1.6 + (1 - k) * 1.2, 0, TAU);
      c.fill();
    }
  }
  c.fillStyle = DR.feet;
  for (const d of [-1, 1]) {
    c.beginPath();
    c.ellipse(d * 5, 17, 2.8, 1.9, 0, 0, TAU);
    c.fill();
  }
}
