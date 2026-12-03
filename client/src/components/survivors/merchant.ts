/**
 * 🛒 Дядо Добри and his cart (2026-12-03): drawn with canvas paths, animated (wheels roll, the horse trots,
 * the grandpa waves when he stops). Origin = the middle of the cart on the ground, facing +x when dir = 1.
 */

const OUT = "#1a120c";

function ell(c: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, fill: string, stroke?: string, lw = 1.5, rot = 0) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
  c.fillStyle = fill;
  c.fill();
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = lw;
    c.stroke();
  }
}

function poly(c: CanvasRenderingContext2D, pts: number[], fill: string, stroke?: string, lw = 1.5) {
  c.beginPath();
  c.moveTo(pts[0]!, pts[1]!);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i]!, pts[i + 1]!);
  c.closePath();
  c.fillStyle = fill;
  c.fill();
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = lw;
    c.stroke();
  }
}

function line(c: CanvasRenderingContext2D, pts: number[], col: string, lw: number) {
  c.beginPath();
  c.moveTo(pts[0]!, pts[1]!);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i]!, pts[i + 1]!);
  c.strokeStyle = col;
  c.lineWidth = lw;
  c.stroke();
}

function wheel(c: CanvasRenderingContext2D, x: number, y: number, r: number, turn: number) {
  ell(c, x, y, r, r, "#5a3a1e", OUT, 2);
  ell(c, x, y, r - 4, r - 4, "#7a5230");
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    line(c, [0, 0, Math.cos(a) * (r - 4), Math.sin(a) * (r - 4)], "#3a2412", 2.2);
  }
  c.restore();
  c.beginPath();
  c.arc(x, y, r - 1.5, 0, Math.PI * 2);
  c.strokeStyle = "#8a8a90"; // iron rim
  c.lineWidth = 2.5;
  c.stroke();
  ell(c, x, y, 4.5, 4.5, "#3a2412", OUT, 1);
}

/** standing = he stopped (the shop is open), t = the renderer's clock */
export function drawMerchant(c: CanvasRenderingContext2D, x: number, y: number, dir: number, standing: boolean, t: number) {
  c.save();
  c.translate(x, y);
  // ground glow + shadow
  if (standing) {
    const g = c.createRadialGradient(0, 0, 10, 0, 0, 170);
    g.addColorStop(0, `rgba(255,210,90,${0.22 + 0.08 * Math.sin(t * 3)})`);
    g.addColorStop(1, "rgba(255,210,90,0)");
    c.fillStyle = g;
    c.beginPath();
    c.ellipse(0, 0, 190, 70, 0, 0, Math.PI * 2);
    c.fill();
  }
  ell(c, 20, 4, 150, 18, "rgba(0,0,0,0.32)");
  c.scale(dir, 1);
  const run = standing ? 0 : 1;
  const bob = run * Math.sin(t * 14) * 1.6;
  const turn = (x * dir) / 24;

  // ── the horse (in front, +x) ──
  const hx = 118;
  const gait = t * 11;
  const leg = (bx: number, ph: number, far: boolean) => {
    const sw = run ? Math.sin(gait + ph) * 9 : 0;
    const lift = run ? Math.max(0, Math.cos(gait + ph)) * 5 : 0;
    const col = far ? "#5a3418" : "#7a4a24";
    line(c, [bx, -34 + bob, bx + sw * 0.5, -16 - lift, bx + sw, -2 - lift], col, 6);
    ell(c, bx + sw, -1 - lift, 4, 2.5, "#2a1a10");
  };
  leg(hx - 26, 0, true);
  leg(hx + 22, Math.PI, true);
  // tail
  line(c, [hx - 36, -48 + bob, hx - 48, -36 + Math.sin(t * 5) * 3, hx - 50, -20], "#2a1810", 5);
  ell(c, hx, -46 + bob, 40, 17, "#7a4a24", OUT, 2); // body
  ell(c, hx - 4, -52 + bob, 30, 7, "rgba(255,255,255,0.08)");
  // neck + head
  poly(c, [hx + 24, -56 + bob, hx + 40, -88 + bob, hx + 52, -84 + bob, hx + 40, -46 + bob], "#7a4a24", OUT, 2);
  const nod = run ? Math.sin(gait) * 2 : Math.sin(t * 2) * 1.5;
  ell(c, hx + 56, -84 + bob + nod, 16, 9, "#7a4a24", OUT, 2, 0.45);
  ell(c, hx + 66, -78 + bob + nod, 6, 5, "#6a3e1e"); // muzzle
  ell(c, hx + 52, -88 + bob + nod, 2, 2, "#111");
  poly(c, [hx + 44, -94 + bob + nod, hx + 47, -104 + bob + nod, hx + 51, -93 + bob + nod], "#6a3e1e", OUT, 1.2); // ear
  // mane
  for (let i = 0; i < 5; i++) line(c, [hx + 28 + i * 3.5, -60 - i * 6 + bob, hx + 22 + i * 3.5, -56 - i * 6 + bob], "#2a1810", 4);
  // harness + red tassels (folk)
  line(c, [hx + 28, -60 + bob, hx + 36, -36 + bob], "#3a2412", 3);
  ell(c, hx + 34, -40 + bob, 3, 3, "#d8262e");
  ell(c, hx + 50, -76 + bob + nod, 2.5, 2.5, "#d8262e");
  leg(hx - 20, Math.PI * 0.5, false);
  leg(hx + 28, Math.PI * 1.5, false);
  // shafts
  line(c, [40, -40 + bob, hx + 26, -48 + bob], "#5a3a1e", 4);

  // ── the cart ──
  wheel(c, -52, -22, 24, turn);
  // box
  poly(c, [-92, -70 + bob, 44, -70 + bob, 40, -30 + bob, -88, -30 + bob], "#8a5a30", OUT, 2);
  for (let yy = -60; yy < -30; yy += 10) line(c, [-90, yy + bob, 42, yy + bob], "rgba(40,24,10,0.45)", 1);
  line(c, [-92, -70 + bob, 44, -70 + bob], "#5a3a1e", 3);
  // painted folk flowers on the side
  for (const fx of [-60, -20]) {
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      ell(c, fx + Math.cos(a) * 4, -48 + bob + Math.sin(a) * 4, 3, 3, k % 2 ? "#d8262e" : "#f2c230");
    }
    ell(c, fx, -48 + bob, 2.2, 2.2, "#1e5aa8");
  }
  // goods: jars, sacks, a barrel, a striped rug
  ell(c, -10, -80 + bob, 14, 12, "#c8a870", OUT, 1.5); // sack
  line(c, [-14, -91 + bob, -6, -91 + bob], "#7a5a30", 2);
  poly(c, [6, -70 + bob, 8, -96 + bob, 26, -96 + bob, 28, -70 + bob], "#6a4020", OUT, 1.5); // barrel
  line(c, [7, -88 + bob, 27, -88 + bob], "#8a8a90", 2);
  line(c, [7, -77 + bob, 27, -77 + bob], "#8a8a90", 2);
  for (const [jx, col] of [
    [-34, "rgba(140,200,90,0.85)"],
    [-26, "rgba(230,120,40,0.85)"],
  ] as const) {
    poly(c, [jx - 5, -70 + bob, jx - 5, -86 + bob, jx + 5, -86 + bob, jx + 5, -70 + bob], col, OUT, 1.2);
    poly(c, [jx - 6, -86 + bob, jx - 6, -90 + bob, jx + 6, -90 + bob, jx + 6, -86 + bob], "#c83a2a", OUT, 1);
  }
  // the arched canvas cover over the back half, red and white stripes
  c.save();
  c.beginPath();
  c.moveTo(-94, -70 + bob);
  c.bezierCurveTo(-94, -128 + bob, -46, -128 + bob, -46, -70 + bob);
  c.closePath();
  c.fillStyle = "#efe4cc";
  c.fill();
  c.clip();
  for (let sx = -94; sx < -46; sx += 12) {
    c.fillStyle = "#c8323a";
    c.fillRect(sx, -130 + bob, 6, 62);
  }
  c.restore();
  c.beginPath();
  c.moveTo(-94, -70 + bob);
  c.bezierCurveTo(-94, -128 + bob, -46, -128 + bob, -46, -70 + bob);
  c.strokeStyle = OUT;
  c.lineWidth = 2;
  c.stroke();
  // lantern on a pole
  line(c, [-46, -70 + bob, -40, -118 + bob, -30, -118 + bob], "#3a2412", 2.5);
  line(c, [-30, -118 + bob, -30, -110 + bob], "#3a2412", 1.2);
  const flick = 0.75 + 0.25 * Math.sin(t * 13) * Math.sin(t * 7.3);
  const lg = c.createRadialGradient(-30, -102 + bob, 1, -30, -102 + bob, 26);
  lg.addColorStop(0, `rgba(255,200,90,${0.55 * flick})`);
  lg.addColorStop(1, "rgba(255,200,90,0)");
  c.fillStyle = lg;
  c.fillRect(-60, -132 + bob, 60, 60);
  poly(c, [-35, -110 + bob, -25, -110 + bob, -27, -95 + bob, -33, -95 + bob], `rgba(255,214,120,${0.8 + 0.2 * flick})`, OUT, 1.2);

  // ── Дядо Добри on the front of the cart ──
  const gx = 30;
  const gy = -72 + bob;
  // legs dangling
  line(c, [gx - 4, gy - 2, gx + 10, gy + 6, gx + 12, gy + 22], "#3a3a44", 6);
  ell(c, gx + 14, gy + 24, 6, 3.5, "#2a1a10");
  // body: white shirt, brown vest, red sash
  poly(c, [gx - 14, gy, gx - 12, gy - 32, gx + 8, gy - 32, gx + 10, gy], "#f2ece0", OUT, 1.8);
  poly(c, [gx - 13, gy - 2, gx - 12, gy - 30, gx - 5, gy - 30, gx - 4, gy - 2], "#6a4424");
  poly(c, [gx + 1, gy - 2, gx + 1, gy - 30, gx + 8, gy - 30, gx + 9, gy - 2], "#6a4424");
  c.fillStyle = "#c8262e";
  c.fillRect(gx - 14, gy - 10, 24, 6);
  // arms: reins (front), and a wave when he has stopped
  if (standing) {
    const wv = Math.sin(t * 7) * 0.5;
    const ax = gx + 4 + Math.cos(-1.9 + wv) * 20;
    const ay = gy - 28 + Math.sin(-1.9 + wv) * 20;
    line(c, [gx + 4, gy - 26, ax, ay], "#f2ece0", 5);
    ell(c, ax, ay, 3.6, 3.6, "#e8b48a", OUT, 1);
  } else {
    line(c, [gx + 4, gy - 24, gx + 16, gy - 14], "#f2ece0", 5);
    ell(c, gx + 17, gy - 13, 3.4, 3.4, "#e8b48a", OUT, 1);
    // the reins to the horse
    c.beginPath();
    c.moveTo(gx + 17, gy - 13);
    c.quadraticCurveTo(80, gy - 2 + Math.sin(t * 14) * 2, hx + 50, -80 + bob);
    c.strokeStyle = "#2a1a10";
    c.lineWidth = 1.2;
    c.stroke();
  }
  // head: round face, rosy cheeks, a big white beard and moustache, a black fur калпак
  const hy = gy - 44;
  ell(c, gx - 2, hy, 11, 12, "#e8b48a", OUT, 1.8);
  ell(c, gx + 5, hy + 2, 3, 2, "rgba(220,90,80,0.5)");
  poly(c, [gx - 12, hy + 2, gx + 10, hy + 2, gx + 6, hy + 18, gx - 2, hy + 22, gx - 10, hy + 16], "#f4f4f0", OUT, 1.4);
  ell(c, gx + 3, hy + 3, 7, 3, "#ffffff", OUT, 1);
  ell(c, gx + 4, hy - 3, 1.6, 1.6, "#111");
  line(c, [gx + 1, hy - 7, gx + 7, hy - 7], "#f4f4f0", 2); // bushy eyebrow
  ell(c, gx + 10, hy, 2.6, 3, "#e0a07a", OUT, 1); // nose
  poly(c, [gx - 13, hy - 6, gx - 11, hy - 24, gx + 9, hy - 25, gx + 11, hy - 6], "#1e1a1a", OUT, 1.6);
  for (let k = -10; k <= 8; k += 4) line(c, [k + gx, hy - 23, k + gx + 1, hy - 8], "rgba(255,255,255,0.08)", 1.2);
  c.restore();

  // a sign above him (not mirrored)
  if (standing) {
    const sy = y - 150 + Math.sin(t * 2.5) * 4;
    c.save();
    c.font = "bold 15px system-ui, sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    const txt = "🛒 Търговия";
    const w = c.measureText(txt).width + 18;
    c.fillStyle = "rgba(30,20,10,0.85)";
    c.strokeStyle = "#ffd34d";
    c.lineWidth = 1.5;
    c.beginPath();
    c.roundRect(x - w / 2, sy - 12, w, 24, 8);
    c.fill();
    c.stroke();
    c.fillStyle = "#ffe9a8";
    c.fillText(txt, x, sy + 1);
    c.restore();
  }
}
