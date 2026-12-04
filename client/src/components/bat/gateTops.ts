/**
 * 🦇 The HANGING halves of Шмирколет's gates (2026-12-03, owner: the top obstacles looked like plain boards).
 * Each place gets its own thing coming down from the sky, with an uneven outline and texture, always ending at
 * `top` (the edge the bat actually hits): Нощното село = a carved beam of an old house with a tiled eave, iron
 * bands, a string of red peppers and a lantern; Мъртвата гора = an upside-down bark trunk breaking into tangled
 * roots with moss; Пирин = a stalactite of blue ice with cracks and icicles of different lengths; Звездното небе
 * = a column of chipped rune blocks with a glowing crystal. Static parts are seeded by the gate, so they don't flicker.
 */
import { rng } from "./engine";

const TAU = Math.PI * 2;
const SKY = -20;

/** A column outline from the sky down to `bot` whose sides wobble by `amp` (seeded). */
function raggedPath(c: CanvasRenderingContext2D, x: number, w: number, bot: number, seed: number, amp: number, step = 18) {
  const r = rng(seed);
  c.beginPath();
  c.moveTo(x, SKY);
  for (let y = SKY + step; y < bot; y += step) c.lineTo(x + (r() - 0.5) * amp * 2, y);
  c.lineTo(x, bot);
  c.lineTo(x + w, bot);
  for (let y = bot - step; y > SKY; y -= step) c.lineTo(x + w + (r() - 0.5) * amp * 2, y);
  c.lineTo(x + w, SKY);
  c.closePath();
}

function sideShade(c: CanvasRenderingContext2D, x: number, w: number, cols: [string, string, string]) {
  const g = c.createLinearGradient(x, 0, x + w, 0);
  g.addColorStop(0, cols[0]);
  g.addColorStop(0.35, cols[1]);
  g.addColorStop(1, cols[2]);
  return g;
}

function glow(c: CanvasRenderingContext2D, x: number, y: number, r: number, rgb: string, a: number) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${rgb},${a})`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  c.fillStyle = g;
  c.fillRect(x - r, y - r, r * 2, r * 2);
}

/* ───────────── Нощното село: a carved beam with a tiled eave ───────────── */

export function topVillage(c: CanvasRenderingContext2D, x: number, w: number, top: number, seed: number, now: number) {
  const r = rng(seed * 7 + 1);
  const eaveH = 18;
  const beamBot = top - eaveH + 2;
  // the beam: three planks side by side
  c.fillStyle = sideShade(c, x, w, ["#2a1b11", "#7a5434", "#2b1c12"]);
  c.fillRect(x + 4, SKY, w - 8, beamBot - SKY);
  // plank seams + wavy wood grain
  c.strokeStyle = "rgba(20,10,4,0.55)";
  c.lineWidth = 1.6;
  const pw = (w - 8) / 3;
  for (let k = 1; k < 3; k++) {
    c.beginPath();
    c.moveTo(x + 4 + k * pw, SKY);
    c.lineTo(x + 4 + k * pw, beamBot);
    c.stroke();
  }
  c.strokeStyle = "rgba(255,220,170,0.1)";
  c.lineWidth = 1;
  for (let k = 0; k < 6; k++) {
    const gx = x + 8 + k * ((w - 16) / 5);
    const ph = r() * TAU;
    c.beginPath();
    c.moveTo(gx, SKY);
    for (let y = SKY; y < beamBot; y += 10) c.lineTo(gx + Math.sin(y * 0.045 + ph) * 2.2, y);
    c.stroke();
  }
  // knots
  for (let k = 0; k < 2; k++) {
    const ky = beamBot - 60 - r() * Math.max(0, beamBot - 120);
    if (ky < SKY + 10) continue;
    const kx = x + 12 + r() * (w - 24);
    c.fillStyle = "rgba(25,12,5,0.6)";
    c.beginPath();
    c.ellipse(kx, ky, 4, 7, 0, 0, TAU);
    c.fill();
    c.strokeStyle = "rgba(255,210,160,0.15)";
    c.beginPath();
    c.ellipse(kx, ky, 6.5, 10, 0, 0, TAU);
    c.stroke();
  }
  // iron bands with rivets
  for (let y = beamBot - 46; y > SKY; y -= 110) {
    c.fillStyle = "#2c2c34";
    c.fillRect(x + 2, y, w - 4, 8);
    c.fillStyle = "rgba(255,255,255,0.18)";
    c.fillRect(x + 2, y, w - 4, 1.5);
    c.fillStyle = "#8b8b98";
    for (const rx of [x + 9, x + w / 2, x + w - 9]) {
      c.beginPath();
      c.arc(rx, y + 4, 1.8, 0, TAU);
      c.fill();
    }
  }
  // a string of red peppers down the left side, swaying a little
  const sw = Math.sin(now * 1.3 + seed) * 1.5;
  const py0 = Math.max(SKY + 10, beamBot - 150);
  c.strokeStyle = "#c9b27a";
  c.lineWidth = 1;
  c.beginPath();
  c.moveTo(x + 12, py0);
  c.lineTo(x + 12 + sw, beamBot - 10);
  c.stroke();
  for (let y = py0 + 6, k = 0; y < beamBot - 12; y += 11, k++) {
    const t = (y - py0) / Math.max(1, beamBot - py0);
    const px = x + 12 + sw * t;
    const d = k % 2 ? 1 : -1;
    c.save();
    c.translate(px, y);
    c.rotate(d * 0.5);
    const pg = c.createLinearGradient(-3, 0, 3, 0);
    pg.addColorStop(0, "#7a0f0f");
    pg.addColorStop(0.5, "#e2321f");
    pg.addColorStop(1, "#8c1410");
    c.fillStyle = pg;
    c.beginPath();
    c.moveTo(-3, 0);
    c.quadraticCurveTo(-3.5, 9, 0, 13);
    c.quadraticCurveTo(3.5, 9, 3, 0);
    c.closePath();
    c.fill();
    c.fillStyle = "#3f7a2a";
    c.fillRect(-1.5, -2, 3, 2.5);
    c.restore();
  }
  // the eave: a little roof of round clay tiles, wider than the beam, ending exactly at `top`
  const ex = x - 10;
  const ew = w + 20;
  const ey = top - eaveH;
  c.fillStyle = "#3b2416";
  c.fillRect(ex + 4, ey - 4, ew - 8, 6); // the board under the tiles
  const tg = c.createLinearGradient(0, ey, 0, top);
  tg.addColorStop(0, "#c8643c");
  tg.addColorStop(1, "#7c2f1a");
  c.fillStyle = tg;
  c.beginPath();
  c.moveTo(ex, ey);
  c.lineTo(ex + ew, ey);
  c.lineTo(ex + ew, top - 6);
  const n = 7;
  for (let k = n; k >= 0; k--) {
    const tx = ex + (k / n) * ew;
    c.quadraticCurveTo(tx + ew / n / 2, top + 2, tx, top - 6);
  }
  c.closePath();
  c.fill();
  c.strokeStyle = "rgba(50,15,5,0.55)";
  c.lineWidth = 1.2;
  for (let k = 1; k < n; k++) {
    c.beginPath();
    c.moveTo(ex + (k / n) * ew, ey + 2);
    c.lineTo(ex + (k / n) * ew, top - 5);
    c.stroke();
  }
  c.fillStyle = "rgba(255,220,180,0.22)";
  c.fillRect(ex + 2, ey + 1, ew - 4, 2);
  // a lantern on a hook at the right side, over the eave
  const lx = x + w - 13;
  const ly = ey - 26;
  const swing = Math.sin(now * 1.6 + seed) * 0.12;
  c.save();
  c.translate(lx, ly - 10);
  c.rotate(swing);
  glow(c, 0, 12, 34, "255,200,110", 0.45);
  c.fillStyle = "#2a2a30";
  c.fillRect(-1, -6, 2, 8);
  c.fillStyle = "#ffcf6b";
  c.beginPath();
  c.roundRect(-6, 2, 12, 16, 3);
  c.fill();
  c.strokeStyle = "#2a2a30";
  c.lineWidth = 1.5;
  c.stroke();
  c.beginPath();
  c.moveTo(0, 2);
  c.lineTo(0, 18);
  c.stroke();
  c.restore();
}

/* ───────────── Мъртвата гора: an upside-down trunk breaking into roots ───────────── */

export function topForest(c: CanvasRenderingContext2D, x: number, w: number, top: number, seed: number, now: number) {
  const r = rng(seed * 13 + 5);
  const rootLen = 34;
  const trunkBot = top - rootLen + 8;
  // the trunk, uneven sides
  c.fillStyle = sideShade(c, x, w, ["#16120d", "#463b2e", "#15110c"]);
  raggedPath(c, x + 3, w - 6, trunkBot, seed, 3.5);
  c.fill();
  // bark ridges
  c.strokeStyle = "rgba(0,0,0,0.45)";
  c.lineWidth = 2;
  for (let k = 0; k < 5; k++) {
    const bx = x + 10 + k * ((w - 20) / 4) + (r() - 0.5) * 4;
    const ph = r() * TAU;
    c.beginPath();
    c.moveTo(bx, SKY);
    for (let y = SKY; y < trunkBot; y += 14) c.lineTo(bx + Math.sin(y * 0.04 + ph) * 3, y);
    c.stroke();
  }
  c.strokeStyle = "rgba(200,190,160,0.08)";
  c.lineWidth = 1;
  for (let k = 0; k < 4; k++) {
    const bx = x + 15 + k * ((w - 30) / 3);
    c.beginPath();
    c.moveTo(bx, SKY);
    for (let y = SKY; y < trunkBot; y += 14) c.lineTo(bx + Math.sin(y * 0.05 + k) * 2.5, y);
    c.stroke();
  }
  // tangled roots: tapering curves that spread out and end at `top`
  const roots = 7;
  for (let k = 0; k < roots; k++) {
    const sx = x + 6 + (k / (roots - 1)) * (w - 12);
    const spread = (k / (roots - 1) - 0.5) * 34;
    const ex = sx + spread + (r() - 0.5) * 8;
    const ey = top - r() * 8;
    const thick = 7 - Math.abs(k - (roots - 1) / 2) * 1.1;
    c.fillStyle = k % 2 ? "#2e271e" : "#3a3126";
    c.beginPath();
    c.moveTo(sx - thick, trunkBot - 6);
    c.quadraticCurveTo(sx - thick + spread * 0.3, trunkBot + 10, ex, ey);
    c.quadraticCurveTo(sx + thick + spread * 0.3, trunkBot + 8, sx + thick, trunkBot - 6);
    c.closePath();
    c.fill();
  }
  // a ring of moss where the roots start
  c.fillStyle = "rgba(90,150,75,0.75)";
  for (let k = 0; k < 6; k++) {
    c.beginPath();
    c.ellipse(x + 6 + k * ((w - 12) / 5), trunkBot - 4 + (r() - 0.5) * 4, 8, 4.5, 0, 0, TAU);
    c.fill();
  }
  c.fillStyle = "rgba(150,210,120,0.35)";
  for (let k = 0; k < 4; k++) {
    c.beginPath();
    c.ellipse(x + 10 + k * ((w - 20) / 3), trunkBot - 6, 4, 2, 0, 0, TAU);
    c.fill();
  }
  // hanging moss strands, short, swaying
  c.strokeStyle = "rgba(120,180,100,0.6)";
  c.lineWidth = 1.2;
  for (let k = 0; k < 4; k++) {
    const mx = x + 8 + r() * (w - 16);
    const len = 10 + r() * 14;
    const sw = Math.sin(now * 1.2 + k + seed) * 2;
    c.beginPath();
    c.moveTo(mx, trunkBot - 4);
    c.quadraticCurveTo(mx + sw, trunkBot - 4 + len * 0.6, mx + sw * 1.5, Math.min(top, trunkBot - 4 + len));
    c.stroke();
  }
  // a cobweb in the corner + a glowing mushroom shelf on the side
  const cx = x + w - 4;
  const cy = trunkBot - 30;
  c.strokeStyle = "rgba(220,230,240,0.28)";
  c.lineWidth = 0.8;
  for (let k = 0; k < 5; k++) {
    const a = Math.PI / 2 + (k / 4) * (Math.PI / 2);
    c.beginPath();
    c.moveTo(cx, cy);
    c.lineTo(cx + Math.cos(a) * 18, cy + Math.sin(a) * 18);
    c.stroke();
  }
  for (const rr of [6, 11, 16]) {
    c.beginPath();
    c.arc(cx, cy, rr, Math.PI / 2, Math.PI);
    c.stroke();
  }
  const pulse = 0.7 + Math.sin(now * 2 + seed) * 0.3;
  const my = trunkBot - 70 - r() * 40;
  if (my > SKY + 20) {
    glow(c, x, my, 20, "125,255,212", 0.4 * pulse);
    c.fillStyle = "#9dffe0";
    c.beginPath();
    c.ellipse(x - 2, my, 9, 4, 0, Math.PI, 0);
    c.fill();
    c.beginPath();
    c.ellipse(x - 1, my + 9, 6, 3, 0, Math.PI, 0);
    c.fill();
  }
}

/* ───────────── Пирин: a stalactite of blue ice ───────────── */

export function topIce(c: CanvasRenderingContext2D, x: number, w: number, top: number, seed: number, now: number) {
  const r = rng(seed * 17 + 3);
  const iceBot = top - 16;
  // 2026-12-04: deep, calm ice (the old near-white centre was hard on the eyes)
  c.fillStyle = sideShade(c, x, w, ["rgba(22,44,74,0.97)", "rgba(92,124,160,0.97)", "rgba(20,40,68,0.97)"]);
  raggedPath(c, x, w, iceBot, seed + 9, 4, 24);
  c.fill();
  // a deeper blue core, frozen bubbles and cracks
  const core = c.createLinearGradient(0, SKY, 0, iceBot);
  core.addColorStop(0, "rgba(40,100,170,0)");
  core.addColorStop(1, "rgba(10,25,50,0.35)");
  c.fillStyle = core;
  c.fillRect(x + w * 0.3, SKY, w * 0.35, iceBot - SKY);
  c.fillStyle = "rgba(200,220,245,0.3)";
  for (let k = 0; k < 7; k++) {
    const by = iceBot - 20 - r() * Math.max(10, iceBot - SKY - 40);
    c.beginPath();
    c.arc(x + 10 + r() * (w - 20), by, 1 + r() * 2, 0, TAU);
    c.fill();
  }
  c.strokeStyle = "rgba(190,210,235,0.3)";
  c.lineWidth = 1.3;
  for (let k = 0; k < 3; k++) {
    let cx = x + 10 + r() * (w - 20);
    let cy = iceBot - 30 - k * 90 - r() * 30;
    if (cy < SKY) break;
    c.beginPath();
    c.moveTo(cx, cy);
    for (let s = 0; s < 4; s++) {
      cx += (r() - 0.5) * 18;
      cy -= 8 + r() * 12;
      c.lineTo(cx, cy);
    }
    c.stroke();
  }
  // a shine down the light side
  c.fillStyle = "rgba(200,220,245,0.16)";
  c.fillRect(x + w * 0.22, SKY, 3, iceBot - SKY);
  // the bottom: a frosty rim and icicles of different lengths, the longest reaching `top`
  c.fillStyle = "#8a9bb3";
  c.beginPath();
  c.roundRect(x - 4, iceBot - 6, w + 8, 10, 5);
  c.fill();
  const n = 9;
  c.fillStyle = "rgba(120,148,182,0.95)";
  for (let k = 0; k < n; k++) {
    const ix = x - 2 + (k / (n - 1)) * (w + 4);
    const len = k % 3 === 1 ? 16 : 6 + r() * 8;
    const iw = 3 + r() * 3;
    c.beginPath();
    c.moveTo(ix - iw, iceBot + 2);
    c.quadraticCurveTo(ix - iw * 0.3, iceBot + len * 0.6, ix, Math.min(top, iceBot + 2 + len));
    c.quadraticCurveTo(ix + iw * 0.3, iceBot + len * 0.6, ix + iw, iceBot + 2);
    c.closePath();
    c.fill();
  }
  // a drip that falls now and then from the longest icicle
  const ph = (now * 0.5 + (seed % 100) / 100) % 1;
  if (ph < 0.25) {
    c.fillStyle = `rgba(160,185,215,${0.9 - ph * 3})`;
    c.beginPath();
    c.ellipse(x - 2 + (1 / (n - 1)) * (w + 4), top + 4 + ph * 120, 1.4, 2.4, 0, 0, TAU);
    c.fill();
  }
  c.save();
  c.globalCompositeOperation = "lighter";
  glow(c, x + w / 2, iceBot, 42, "255,200,120", 0.06);
  c.restore();
  // Christmas lights under the frosty rim + a sprig of holly
  garland(c, x, w, iceBot - 2, 5, seed % 4, now);
  holly(c, x + w * 0.78, iceBot - 4);
}

function holly(c: CanvasRenderingContext2D, x: number, y: number) {
  c.fillStyle = "#2c5e3a";
  for (const s of [-1, 1]) {
    c.beginPath();
    c.ellipse(x + s * 5, y - 1, 6, 2.6, s * 0.4, 0, TAU);
    c.fill();
  }
  c.fillStyle = "#b8343a";
  c.beginPath();
  c.arc(x - 1.4, y - 2, 2, 0, TAU);
  c.arc(x + 1.6, y - 2.6, 2, 0, TAU);
  c.fill();
}


/** Коледен Пирин: a string of twinkling bulbs draped across a gate (y = where it hangs). */
export function garland(c: CanvasRenderingContext2D, x: number, w: number, y: number, sag: number, seed: number, now: number) {
  const cols = ["255,90,90", "255,200,90", "110,220,140", "120,170,255"];
  c.strokeStyle = "rgba(20,40,30,0.9)";
  c.lineWidth = 1.2;
  c.beginPath();
  c.moveTo(x - 3, y);
  c.quadraticCurveTo(x + w / 2, y + sag * 2, x + w + 3, y);
  c.stroke();
  const n = 6;
  for (let k = 0; k < n; k++) {
    const t = (k + 0.5) / n;
    const bx = x - 3 + t * (w + 6);
    const by = y + 4 * sag * t * (1 - t) * 2 * 0.5 + 2.5;
    const col = cols[(k + seed) % cols.length]!;
    const tw = 0.55 + 0.45 * Math.sin(now * 2.2 + k * 1.9 + seed);
    const g = c.createRadialGradient(bx, by, 0, bx, by, 7);
    g.addColorStop(0, `rgba(${col},${0.45 * tw})`);
    g.addColorStop(1, `rgba(${col},0)`);
    c.fillStyle = g;
    c.fillRect(bx - 7, by - 7, 14, 14);
    c.fillStyle = `rgba(${col},${0.6 + 0.4 * tw})`;
    c.beginPath();
    c.ellipse(bx, by, 1.8, 2.6, 0, 0, TAU);
    c.fill();
  }
}

/* ───────────── Звездното небе: chipped rune blocks with a crystal ───────────── */

export function topStone(c: CanvasRenderingContext2D, x: number, w: number, top: number, seed: number, now: number) {
  const r = rng(seed * 23 + 11);
  const capH = 18;
  const colBot = top - capH;
  // stacked blocks, each a bit off and chipped at the corners
  const bh = 44;
  for (let y = colBot, k = 0; y > SKY - bh; y -= bh, k++) {
    const off = (r() - 0.5) * 5;
    const y0 = Math.max(SKY, y - bh + 2);
    const bx = x + 2 + off;
    const bw = w - 4;
    c.fillStyle = sideShade(c, bx, bw, ["#251f33", "#665a82", "#231d30"]);
    const ch = 4 + r() * 3;
    c.beginPath();
    c.moveTo(bx + ch, y0);
    c.lineTo(bx + bw - ch * r(), y0);
    c.lineTo(bx + bw, y0 + ch);
    c.lineTo(bx + bw, y - ch * r());
    c.lineTo(bx + bw - ch, y);
    c.lineTo(bx + ch * r(), y);
    c.lineTo(bx, y - ch);
    c.lineTo(bx, y0 + ch * r());
    c.closePath();
    c.fill();
    c.fillStyle = "rgba(255,255,255,0.07)";
    c.fillRect(bx + 3, y0 + 2, bw - 6, 2);
    // a crack in some blocks
    if (r() < 0.45) {
      c.strokeStyle = "rgba(10,5,20,0.55)";
      c.lineWidth = 1.2;
      let cx = bx + 8 + r() * (bw - 16);
      let cy = y0 + 4;
      c.beginPath();
      c.moveTo(cx, cy);
      for (let s = 0; s < 3; s++) {
        cx += (r() - 0.5) * 12;
        cy += 8 + r() * 6;
        c.lineTo(cx, Math.min(y - 2, cy));
      }
      c.stroke();
    }
  }
  // the capital: a wider stone with a carved band, a crystal set in its middle
  const g = c.createLinearGradient(0, colBot, 0, top);
  g.addColorStop(0, "#2a2238");
  g.addColorStop(1, "#4b4063");
  c.fillStyle = g;
  c.beginPath();
  c.moveTo(x - 4, colBot);
  c.lineTo(x + w + 4, colBot);
  c.lineTo(x + w + 9, top - 4);
  c.quadraticCurveTo(x + w + 9, top, x + w + 4, top);
  c.lineTo(x - 4, top);
  c.quadraticCurveTo(x - 9, top, x - 9, top - 4);
  c.closePath();
  c.fill();
  c.strokeStyle = "rgba(220,170,255,0.25)";
  c.lineWidth = 1;
  c.beginPath();
  c.moveTo(x - 6, top - 6);
  c.lineTo(x + w + 6, top - 6);
  c.stroke();
  const pulse = 0.6 + Math.sin(now * 1.5 + seed) * 0.4;
  const crx = x + w / 2;
  const cry = colBot + capH / 2 - 1;
  c.save();
  c.globalCompositeOperation = "lighter";
  glow(c, crx, cry, 30, "200,140,255", 0.45 * pulse);
  c.restore();
  const cg = c.createLinearGradient(crx - 6, cry - 8, crx + 6, cry + 8);
  cg.addColorStop(0, "#f4dcff");
  cg.addColorStop(1, "#9b5cff");
  c.fillStyle = cg;
  c.beginPath();
  c.moveTo(crx, cry - 8);
  c.lineTo(crx + 6, cry);
  c.lineTo(crx, cry + 8);
  c.lineTo(crx - 6, cry);
  c.closePath();
  c.fill();
  // one glowing rune on the column
  const ry = colBot - 34;
  if (ry > SKY + 14) {
    c.strokeStyle = `rgba(220,170,255,${0.5 + pulse * 0.5})`;
    c.lineWidth = 2.2;
    c.lineCap = "round";
    c.beginPath();
    c.moveTo(crx, ry - 12);
    c.lineTo(crx, ry + 12);
    c.moveTo(crx, ry - 4);
    c.lineTo(crx + 8, ry - 12);
    c.moveTo(crx, ry + 2);
    c.lineTo(crx - 8, ry - 6);
    c.stroke();
  }
}
