/**
 * 🦇 The STANDING halves of Шмирколет's gates (2026-12-03, owner: "make the obstacles and the details round them
 * much more original and detailed"). Every piece rises from the ground and ends exactly at `bot` (the edge the bat
 * hits): Нощното село = a village chimney of uneven old bricks, whitewash coming off, soot, ivy and a tiled hood with
 * smoke; Мъртвата гора = a broken stump with splinters, bracket fungi, a hollow where an owl blinks, roots in the
 * grass; Пирин = an ice crag with a snow overhang that drips, frozen bubbles and crystals at its foot; Звездното
 * небе = chipped rune blocks with a crystal capital and violet bells climbing up. Static parts are seeded by the gate.
 */
import { GROUND, rng } from "./engine";
import { garland } from "./gateTops";

const TAU = Math.PI * 2;
const FLOOR = GROUND + 8;

function glow(c: CanvasRenderingContext2D, x: number, y: number, r: number, rgb: string, a: number) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${rgb},${a})`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  c.fillStyle = g;
  c.fillRect(x - r, y - r, r * 2, r * 2);
}

/** darker left, moonlit right edge, over whatever was drawn in [x, x+w] */
function volume(c: CanvasRenderingContext2D, x: number, w: number, y0: number, y1: number, dark = 0.4) {
  const g = c.createLinearGradient(x, 0, x + w, 0);
  g.addColorStop(0, `rgba(0,0,0,${dark})`);
  g.addColorStop(0.35, "rgba(0,0,0,0)");
  g.addColorStop(0.85, "rgba(0,0,0,0.1)");
  g.addColorStop(1, "rgba(255,255,255,0.1)");
  c.fillStyle = g;
  c.fillRect(x, y0, w, y1 - y0);
}

function raggedUp(c: CanvasRenderingContext2D, x: number, w: number, top: number, seed: number, amp: number, step = 18) {
  const r = rng(seed);
  c.beginPath();
  c.moveTo(x, FLOOR);
  for (let y = FLOOR - step; y > top; y -= step) c.lineTo(x + (r() - 0.5) * amp * 2, y);
  c.lineTo(x, top);
  c.lineTo(x + w, top);
  for (let y = top + step; y < FLOOR; y += step) c.lineTo(x + w + (r() - 0.5) * amp * 2, y);
  c.lineTo(x + w, FLOOR);
  c.closePath();
}

function leaf(c: CanvasRenderingContext2D, x: number, y: number, s: number, a: number, col: string) {
  c.save();
  c.translate(x, y);
  c.rotate(a);
  c.fillStyle = col;
  c.beginPath();
  c.moveTo(0, 0);
  c.quadraticCurveTo(-s, -s * 0.6, -s * 0.2, -s * 1.4);
  c.quadraticCurveTo(0, -s, s * 0.2, -s * 1.4);
  c.quadraticCurveTo(s, -s * 0.6, 0, 0);
  c.fill();
  c.restore();
}

/* ───────────── Нощното село: an old chimney ───────────── */

export function botVillage(c: CanvasRenderingContext2D, x: number, w: number, bot: number, seed: number, now: number) {
  const r = rng(seed * 31 + 7);
  const hoodH = 24;
  const top = bot + hoodH;
  // mortar, then every brick in its own shade
  c.fillStyle = "#4a2219";
  c.fillRect(x, top, w, FLOOR - top);
  const BR = ["#8a3a26", "#a5503a", "#b9654c", "#7a2f20", "#9b4632", "#c06d50"];
  const bh = 11;
  for (let y = top + 1, row = 0; y < FLOOR; y += bh, row++) {
    const off = row % 2 ? -11 : 0;
    for (let bx = x + off; bx < x + w; bx += 22) {
      const x0 = Math.max(x, bx + 1);
      const x1 = Math.min(x + w, bx + 21);
      if (x1 <= x0) continue;
      c.fillStyle = BR[Math.floor(r() * BR.length)]!;
      c.fillRect(x0, y, x1 - x0, bh - 2);
      c.fillStyle = "rgba(255,230,200,0.08)";
      c.fillRect(x0, y, x1 - x0, 1.5);
      if (r() < 0.12) {
        // a chipped brick
        c.fillStyle = "rgba(40,15,8,0.55)";
        c.beginPath();
        c.moveTo(x1, y);
        c.lineTo(x1 - 5, y);
        c.lineTo(x1, y + 5);
        c.fill();
      }
    }
  }
  // whitewash plaster coming off in patches
  c.save();
  c.beginPath();
  c.rect(x, top, w, FLOOR - top);
  c.clip();
  for (let k = 0; k < 2; k++) {
    const px = x + r() * w;
    const py = top + 40 + r() * Math.max(10, FLOOR - top - 80);
    c.fillStyle = "rgba(214,196,172,0.5)";
    c.beginPath();
    const n = 9;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * TAU;
      const rr = 8 + r() * 8;
      c.lineTo(px + Math.cos(a) * rr * 1.3, py + Math.sin(a) * rr);
    }
    c.closePath();
    c.fill();
    c.strokeStyle = "rgba(90,60,45,0.35)";
    c.lineWidth = 1;
    c.stroke();
  }
  // soot under the hood
  const sg = c.createLinearGradient(0, top, 0, top + 50);
  sg.addColorStop(0, "rgba(15,8,6,0.75)");
  sg.addColorStop(1, "rgba(15,8,6,0)");
  c.fillStyle = sg;
  c.fillRect(x, top, w, 50);
  c.restore();
  volume(c, x, w, top, FLOOR);
  // ivy climbing from the ground up one side
  const side = r() < 0.5 ? x + 6 : x + w - 6;
  const ivyTop = Math.max(top + 30, FLOOR - 90 - r() * 160);
  c.strokeStyle = "#2c4a22";
  c.lineWidth = 1.6;
  c.beginPath();
  c.moveTo(side, FLOOR);
  for (let y = FLOOR; y > ivyTop; y -= 8) c.lineTo(side + Math.sin(y * 0.08 + seed) * 5, y);
  c.stroke();
  for (let y = FLOOR - 6; y > ivyTop; y -= 9) {
    const lx = side + Math.sin(y * 0.08 + seed) * 5;
    const d = (y / 9) % 2 < 1 ? -1 : 1;
    leaf(c, lx, y, 4.5 + r() * 2, d * (0.9 + r() * 0.4), r() < 0.5 ? "#3f6b2e" : "#4f8238");
  }
  // the hood: two posts and a small tiled roof whose ridge is exactly at `bot`
  c.fillStyle = "#3a1d14";
  c.fillRect(x + 6, bot + 12, 7, hoodH - 10);
  c.fillRect(x + w - 13, bot + 12, 7, hoodH - 10);
  c.fillStyle = "rgba(10,5,4,0.85)";
  c.fillRect(x + 13, bot + 14, w - 26, hoodH - 12); // the dark opening
  // a warm flicker inside
  const fl = 0.5 + Math.sin(now * 9 + seed) * 0.2 + Math.sin(now * 23) * 0.1;
  glow(c, x + w / 2, top - 4, 16, "255,140,60", 0.35 * fl);
  const rg = c.createLinearGradient(0, bot, 0, bot + 14);
  rg.addColorStop(0, "#c8643c");
  rg.addColorStop(1, "#7c2f1a");
  c.fillStyle = rg;
  c.beginPath();
  c.moveTo(x + w / 2, bot);
  c.lineTo(x + w + 9, bot + 12);
  c.lineTo(x + w + 9, bot + 15);
  c.lineTo(x - 9, bot + 15);
  c.lineTo(x - 9, bot + 12);
  c.closePath();
  c.fill();
  c.strokeStyle = "rgba(60,18,8,0.6)";
  c.lineWidth = 1;
  for (let k = 1; k < 8; k++) {
    const tx = x - 9 + (k / 8) * (w + 18);
    c.beginPath();
    c.moveTo(tx, bot + 15);
    c.lineTo(x + w / 2 + (tx - x - w / 2) * 0.15, bot + 2);
    c.stroke();
  }
  c.fillStyle = "rgba(255,220,180,0.25)";
  c.beginPath();
  c.moveTo(x + w / 2, bot);
  c.lineTo(x + w + 9, bot + 12);
  c.lineTo(x + w + 4, bot + 12);
  c.lineTo(x + w / 2, bot + 3);
  c.closePath();
  c.fill();
  // smoke curling up from under the hood (behind nothing — it is only air)
  for (let k = 0; k < 4; k++) {
    const ph = (now * 0.32 + k / 4 + (seed % 7) / 7) % 1;
    const sx = x + (k % 2 ? -6 : w + 6) * 1 + Math.sin(ph * 5 + k) * 6;
    c.fillStyle = `rgba(215,210,232,${0.14 * (1 - ph)})`;
    c.beginPath();
    c.arc(sx, bot + 8 - ph * 46, 5 + ph * 12, 0, TAU);
    c.fill();
  }
}

/* ───────────── Мъртвата гора: a broken stump ───────────── */

export function botForest(c: CanvasRenderingContext2D, x: number, w: number, bot: number, seed: number, now: number) {
  const r = rng(seed * 37 + 3);
  const top = bot + 14;
  // flaring roots into the grass
  c.fillStyle = "#2a241c";
  for (const d of [-1, 1]) {
    for (let k = 0; k < 2; k++) {
      const bx = d < 0 ? x + 4 : x + w - 4;
      const reach = 16 + k * 10 + r() * 6;
      c.beginPath();
      c.moveTo(bx, FLOOR - 40 - k * 12);
      c.quadraticCurveTo(bx + d * reach * 0.4, FLOOR - 14, bx + d * reach, FLOOR);
      c.lineTo(bx - d * 6, FLOOR);
      c.closePath();
      c.fill();
    }
  }
  // the trunk
  const tg = c.createLinearGradient(x, 0, x + w, 0);
  tg.addColorStop(0, "#1c1812");
  tg.addColorStop(0.35, "#4e4335");
  tg.addColorStop(1, "#1b1610");
  c.fillStyle = tg;
  raggedUp(c, x + 2, w - 4, top, seed + 4, 3);
  c.fill();
  // bark: deep wavy ridges + lighter bark plates
  c.strokeStyle = "rgba(0,0,0,0.5)";
  c.lineWidth = 2;
  for (let k = 0; k < 5; k++) {
    const bx = x + 9 + k * ((w - 18) / 4) + (r() - 0.5) * 4;
    const ph = r() * TAU;
    c.beginPath();
    c.moveTo(bx, top + 6);
    for (let y = top + 6; y < FLOOR; y += 12) c.lineTo(bx + Math.sin(y * 0.045 + ph) * 3, y);
    c.stroke();
  }
  c.fillStyle = "rgba(190,175,140,0.07)";
  for (let k = 0; k < 10; k++) {
    c.beginPath();
    c.ellipse(x + 10 + r() * (w - 20), top + 20 + r() * (FLOOR - top - 30), 3, 9, 0, 0, TAU);
    c.fill();
  }
  // the broken top: pale inner wood, jagged splinters, growth rings
  c.fillStyle = "#8f7d5c";
  c.beginPath();
  c.moveTo(x + 2, top + 2);
  const n = 7;
  for (let k = 0; k <= n; k++) {
    const sx = x + 2 + (k / n) * (w - 4);
    const sy = k % 2 ? bot + r() * 4 : top - 2 + r() * 4;
    c.lineTo(sx, sy);
  }
  c.lineTo(x + w - 2, top + 6);
  c.lineTo(x + 2, top + 6);
  c.closePath();
  c.fill();
  c.strokeStyle = "rgba(60,45,25,0.6)";
  c.lineWidth = 1;
  c.beginPath();
  c.ellipse(x + w / 2, top + 4, w * 0.32, 2.2, 0, 0, TAU);
  c.stroke();
  c.fillStyle = "#3a3126";
  c.fillRect(x + 2, top + 5, w - 4, 4);
  // a hollow; in some trunks an owl blinks
  const hy = top + 70 + r() * Math.max(10, FLOOR - top - 160);
  const hx = x + w / 2 + (r() - 0.5) * 16;
  c.fillStyle = "#0a0806";
  c.beginPath();
  c.ellipse(hx, hy, 10, 14, 0, 0, TAU);
  c.fill();
  c.strokeStyle = "#5a4c3a";
  c.lineWidth = 2;
  c.stroke();
  if (seed % 5 < 2) {
    const blink = (now + (seed % 13)) % 4.3 < 0.15;
    if (!blink) {
      for (const d of [-1, 1]) {
        glow(c, hx + d * 4, hy - 2, 7, "255,210,80", 0.6);
        c.fillStyle = "#ffd250";
        c.beginPath();
        c.arc(hx + d * 4, hy - 2, 2.4, 0, TAU);
        c.fill();
        c.fillStyle = "#1a1206";
        c.beginPath();
        c.arc(hx + d * 4, hy - 2, 1, 0, TAU);
        c.fill();
      }
    }
  }
  // bracket fungi growing out of the sides, glowing at their rims
  const pulse = 0.7 + Math.sin(now * 2 + seed) * 0.3;
  for (let k = 0; k < 3; k++) {
    const left = k % 2 === 0;
    const fx = left ? x + 3 : x + w - 3;
    const fy = top + 40 + k * 46 + r() * 20;
    if (fy > FLOOR - 30) break;
    for (let s = 0; s < 2; s++) {
      const yy = fy + s * 9;
      const ww = 12 - s * 3;
      c.fillStyle = "#c9b48a";
      c.beginPath();
      c.ellipse(fx + (left ? -ww * 0.5 : ww * 0.5), yy, ww, 4.5, 0, Math.PI, 0);
      c.fill();
      c.fillStyle = "#6e5a3c";
      c.fillRect(fx + (left ? -ww * 1.5 : -ww * 0.5) + (left ? ww : 0), yy - 0.5, ww, 1.5);
      glow(c, fx + (left ? -ww * 0.5 : ww * 0.5), yy - 2, 12, "125,255,212", 0.22 * pulse);
      c.strokeStyle = `rgba(157,255,224,${0.55 * pulse})`;
      c.lineWidth = 1.2;
      c.beginPath();
      c.ellipse(fx + (left ? -ww * 0.5 : ww * 0.5), yy, ww, 4.5, 0, Math.PI, 0);
      c.stroke();
    }
  }
  // moss on the shadow side
  c.fillStyle = "rgba(80,140,70,0.55)";
  for (let k = 0; k < 5; k++) {
    c.beginPath();
    c.ellipse(x + 6 + r() * 10, top + 30 + r() * (FLOOR - top - 40), 5, 9, 0.2, 0, TAU);
    c.fill();
  }
}

/* ───────────── Пирин: an ice crag under snow ───────────── */

export function botIce(c: CanvasRenderingContext2D, x: number, w: number, bot: number, seed: number, now: number) {
  const r = rng(seed * 41 + 9);
  const capH = 16;
  const top = bot + capH - 4;
  const ig = c.createLinearGradient(x, 0, x + w, 0);
  // 2026-12-04: deep, calm ice (the near-white centre was hard on the eyes)
  ig.addColorStop(0, "rgba(22,44,74,0.97)");
  ig.addColorStop(0.35, "rgba(92,124,160,0.97)");
  ig.addColorStop(1, "rgba(20,40,68,0.97)");
  c.fillStyle = ig;
  raggedUp(c, x, w, top, seed + 2, 4, 24);
  c.fill();
  // layered bands of old ice
  for (let y = top + 40; y < FLOOR; y += 34 + r() * 20) {
    c.strokeStyle = "rgba(8,20,40,0.35)";
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(x + 2, y);
    c.quadraticCurveTo(x + w / 2, y + (r() - 0.5) * 12, x + w - 2, y + (r() - 0.5) * 6);
    c.stroke();
  }
  c.fillStyle = "rgba(200,220,245,0.3)";
  for (let k = 0; k < 10; k++) {
    c.beginPath();
    c.arc(x + 8 + r() * (w - 16), top + 20 + r() * (FLOOR - top - 30), 0.8 + r() * 2.2, 0, TAU);
    c.fill();
  }
  c.strokeStyle = "rgba(190,210,235,0.3)";
  c.lineWidth = 1.3;
  for (let k = 0; k < 3; k++) {
    let cx = x + 8 + r() * (w - 16);
    let cy = top + 30 + k * 80 + r() * 30;
    if (cy > FLOOR - 20) break;
    c.beginPath();
    c.moveTo(cx, cy);
    for (let s = 0; s < 4; s++) {
      cx += (r() - 0.5) * 16;
      cy += 8 + r() * 10;
      c.lineTo(cx, cy);
    }
    c.stroke();
  }
  c.fillStyle = "rgba(200,220,245,0.16)";
  c.fillRect(x + w * 0.22, top, 3, FLOOR - top);
  // the snow overhang, with drips hanging down the sides
  c.fillStyle = "#8a9bb3";
  c.beginPath();
  c.moveTo(x - 7, bot + capH);
  c.quadraticCurveTo(x - 8, bot + 2, x + 10, bot + 1);
  for (let k = 1; k < 5; k++) c.quadraticCurveTo(x + (k - 0.5) * (w / 4), bot - 1 - r() * 2, x + k * (w / 4), bot + 1);
  c.quadraticCurveTo(x + w + 8, bot + 2, x + w + 7, bot + capH);
  for (let k = 6; k >= 0; k--) {
    const dx = x - 7 + (k / 6) * (w + 14);
    const len = r() < 0.35 ? 10 + r() * 10 : 2 + r() * 4;
    c.quadraticCurveTo(dx + 4, bot + capH + len, dx, bot + capH);
  }
  c.closePath();
  c.fill();
  c.fillStyle = "rgba(40,60,90,0.4)";
  c.fillRect(x - 6, bot + capH - 3, w + 12, 3);
  // sparkles in the snow
  for (let k = 0; k < 5; k++) {
    const tw = 0.5 + Math.sin(now * 3 + k * 2 + seed) * 0.5;
    c.fillStyle = `rgba(220,232,250,${tw * 0.45})`;
    c.fillRect(x + r() * w, bot + 3 + r() * 8, 1.6, 1.6);
  }
  // Christmas: a garland across the column and a wrapped present at its foot
  garland(c, x, w, bot + capH + 14, 6, (seed + 2) % 4, now);
  present(c, x + (seed % 2 ? w - 10 : 10), FLOOR - 2, seed);
  // a cluster of (darker) crystals at the foot
  const cx = x + (r() < 0.5 ? -4 : w + 4);
  for (let k = 0; k < 3; k++) {
    const h = 16 + k * 7 - (k === 2 ? 10 : 0);
    const a = (k - 1) * 0.35;
    c.save();
    c.translate(cx + (k - 1) * 6, FLOOR - 4);
    c.rotate(a);
    const cg = c.createLinearGradient(-4, 0, 4, 0);
    cg.addColorStop(0, "rgba(60,90,130,0.95)");
    cg.addColorStop(1, "rgba(120,150,190,0.95)");
    c.fillStyle = cg;
    c.beginPath();
    c.moveTo(-4, 0);
    c.lineTo(-4, -h);
    c.lineTo(0, -h - 6);
    c.lineTo(4, -h);
    c.lineTo(4, 0);
    c.closePath();
    c.fill();
    c.restore();
  }
  c.save();
  c.globalCompositeOperation = "lighter";
  glow(c, x + w / 2, bot + 8, 44, "255,200,120", 0.06);
  c.restore();
}

function present(c: CanvasRenderingContext2D, x: number, y: number, seed: number) {
  const box = ["#8e2c34", "#2a6a44", "#3a4f8a", "#8a6a2a"][seed % 4]!;
  const s = 12 + (seed % 3) * 2;
  c.fillStyle = box;
  c.fillRect(x - s / 2, y - s, s, s);
  c.fillStyle = "rgba(0,0,0,0.25)";
  c.fillRect(x + s / 6, y - s, s / 3, s);
  c.fillStyle = "#d8b25a";
  c.fillRect(x - 1.2, y - s, 2.4, s);
  c.fillRect(x - s / 2, y - s / 2 - 1.2, s, 2.4);
  c.strokeStyle = "#d8b25a";
  c.lineWidth = 1.5;
  c.beginPath();
  c.ellipse(x - 3, y - s - 2, 3, 2, -0.5, 0, TAU);
  c.ellipse(x + 3, y - s - 2, 3, 2, 0.5, 0, TAU);
  c.stroke();
}

/* ───────────── Звездното небе: rune blocks ───────────── */

export function botStone(c: CanvasRenderingContext2D, x: number, w: number, bot: number, seed: number, now: number) {
  const r = rng(seed * 43 + 1);
  const capH = 18;
  const colTop = bot + capH;
  const bh = 44;
  const pulse = 0.6 + Math.sin(now * 1.5 + seed) * 0.4;
  for (let y = colTop, k = 0; y < FLOOR; y += bh, k++) {
    const off = (r() - 0.5) * 5;
    const y1 = Math.min(FLOOR, y + bh - 2);
    const bx = x + 2 + off;
    const bw = w - 4;
    const g = c.createLinearGradient(bx, 0, bx + bw, 0);
    g.addColorStop(0, "#251f33");
    g.addColorStop(0.35, "#665a82");
    g.addColorStop(1, "#231d30");
    c.fillStyle = g;
    const ch = 4 + r() * 3;
    c.beginPath();
    c.moveTo(bx + ch, y);
    c.lineTo(bx + bw - ch * r(), y);
    c.lineTo(bx + bw, y + ch);
    c.lineTo(bx + bw, y1 - ch * r());
    c.lineTo(bx + bw - ch, y1);
    c.lineTo(bx + ch * r(), y1);
    c.lineTo(bx, y1 - ch);
    c.lineTo(bx, y + ch * r());
    c.closePath();
    c.fill();
    c.fillStyle = "rgba(255,255,255,0.07)";
    c.fillRect(bx + 3, y + 2, bw - 6, 2);
    // every second block has a rune, glowing and breathing
    if (k % 2 === 0 && y1 - y > 30) {
      const ry = (y + y1) / 2;
      const rx = bx + bw / 2;
      c.save();
      c.globalCompositeOperation = "lighter";
      glow(c, rx, ry, 26, "200,140,255", 0.3 * pulse);
      c.restore();
      c.strokeStyle = `rgba(220,170,255,${0.5 + pulse * 0.5})`;
      c.lineWidth = 2.2;
      c.lineCap = "round";
      const kind = r();
      c.beginPath();
      c.moveTo(rx, ry - 11);
      c.lineTo(rx, ry + 11);
      if (kind < 0.33) {
        c.moveTo(rx, ry - 4);
        c.lineTo(rx + 8, ry - 11);
        c.moveTo(rx, ry + 2);
        c.lineTo(rx - 8, ry - 5);
      } else if (kind < 0.66) {
        c.moveTo(rx - 8, ry - 8);
        c.lineTo(rx + 8, ry + 8);
      } else {
        c.moveTo(rx, ry - 11);
        c.lineTo(rx + 8, ry - 3);
        c.lineTo(rx, ry + 5);
      }
      c.stroke();
    } else if (r() < 0.6) {
      c.strokeStyle = "rgba(10,5,20,0.55)";
      c.lineWidth = 1.2;
      let cx = bx + 8 + r() * (bw - 16);
      let cy = y + 4;
      c.beginPath();
      c.moveTo(cx, cy);
      for (let s = 0; s < 3; s++) {
        cx += (r() - 0.5) * 12;
        cy += 8 + r() * 6;
        c.lineTo(cx, Math.min(y1 - 2, cy));
      }
      c.stroke();
    }
  }
  // the capital with a crystal
  const g = c.createLinearGradient(0, bot, 0, colTop);
  g.addColorStop(0, "#4b4063");
  g.addColorStop(1, "#2a2238");
  c.fillStyle = g;
  c.beginPath();
  c.moveTo(x - 4, bot);
  c.lineTo(x + w + 4, bot);
  c.quadraticCurveTo(x + w + 9, bot, x + w + 9, bot + 4);
  c.lineTo(x + w + 4, colTop);
  c.lineTo(x - 4, colTop);
  c.lineTo(x - 9, bot + 4);
  c.quadraticCurveTo(x - 9, bot, x - 4, bot);
  c.closePath();
  c.fill();
  c.fillStyle = "rgba(255,255,255,0.14)";
  c.fillRect(x - 3, bot + 1, w + 6, 2);
  const crx = x + w / 2;
  const cry = bot + capH / 2 + 1;
  c.save();
  c.globalCompositeOperation = "lighter";
  glow(c, crx, cry, 30, "200,140,255", 0.45 * pulse);
  c.restore();
  const cg = c.createLinearGradient(crx - 6, cry - 8, crx + 6, cry + 8);
  cg.addColorStop(0, "#f4dcff");
  cg.addColorStop(1, "#9b5cff");
  c.fillStyle = cg;
  c.beginPath();
  c.moveTo(crx, cry - 7);
  c.lineTo(crx + 6, cry);
  c.lineTo(crx, cry + 7);
  c.lineTo(crx - 6, cry);
  c.closePath();
  c.fill();
  // violet bells climbing the column from the grass
  const side = r() < 0.5 ? x + 4 : x + w - 4;
  const vTop = FLOOR - 60 - r() * 100;
  c.strokeStyle = "#3a2a55";
  c.lineWidth = 1.4;
  c.beginPath();
  c.moveTo(side, FLOOR);
  for (let y = FLOOR; y > vTop; y -= 8) c.lineTo(side + Math.sin(y * 0.09 + seed) * 4, y);
  c.stroke();
  for (let y = FLOOR - 8; y > vTop; y -= 14) {
    const vx = side + Math.sin(y * 0.09 + seed) * 4;
    glow(c, vx, y, 7, "211,155,255", 0.5);
    c.fillStyle = "#ecd4ff";
    c.beginPath();
    c.arc(vx, y, 2, 0, TAU);
    c.fill();
  }
}
