/**
 * 🌗 The day/night sky in the top right of the HUD (2026-12-03, owner: "dynamic, as if the sun slowly sets or rises
 * and turns into the moon"). A little landscape: the sun rides an arc from the left horizon to the right one and sinks
 * behind the hills, the sky goes from day blue through a sunset glow to night navy with stars, then the moon rises the
 * same way. Under it: day / night and the time until it turns. Driven by the game clock (`dayCycle(t)`).
 */
import { useId } from "react";
import { dayCycle } from "./engine";

const W = 168;
const H = 62;
const HORIZON = 50;

type RGB = [number, number, number];
const mix = (a: RGB, b: RGB, k: number): RGB => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const css = (c: RGB) => `rgb(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])})`;
const sm = (x: number) => {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
};

const DAY_TOP: RGB = [70, 146, 228];
const DAY_LOW: RGB = [184, 224, 255];
const SET_TOP: RGB = [92, 70, 150];
const SET_LOW: RGB = [255, 140, 70];
const NIGHT_TOP: RGB = [8, 12, 36];
const NIGHT_LOW: RGB = [28, 38, 84];

const STARS: [number, number, number][] = [
  [14, 8, 0.9], [30, 18, 0.6], [46, 6, 0.8], [61, 22, 0.5], [78, 11, 1], [96, 5, 0.7], [104, 24, 0.5],
  [121, 13, 0.9], [138, 7, 0.6], [152, 20, 0.8], [24, 31, 0.4], [88, 30, 0.45], [146, 33, 0.4],
];

const fmt = (s: number) => {
  const n = Math.max(0, Math.ceil(s));
  return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, "0")}`;
};

export function DayDial({ t, blood }: { t: number; blood?: boolean }) {
  const id = useId().replace(/:/g, "");
  const d = dayCycle(t);
  const th = d.c * Math.PI * 2;
  // the sun: θ 0 = rising on the left, π/2 = noon, π = setting on the right, then under the hills
  const rx = W / 2 - 14;
  const ry = HORIZON - 9;
  const sunX = W / 2 - Math.cos(th) * rx;
  const sunY = HORIZON - Math.sin(th) * ry;
  const moonX = W / 2 + Math.cos(th) * rx;
  const moonY = HORIZON + Math.sin(th) * ry;
  const elev = Math.sin(th); // the sun's height −1..1
  // sky: day → sunset glow (sun near the horizon) → night
  const glow = 1 - sm(Math.abs(elev) / 0.32);
  const dayK = sm((elev + 0.12) / 0.3);
  let top = mix(NIGHT_TOP, DAY_TOP, dayK);
  let low = mix(NIGHT_LOW, DAY_LOW, dayK);
  top = mix(top, SET_TOP, glow * 0.55);
  low = mix(low, SET_LOW, glow * 0.85);
  if (blood && d.night) {
    top = mix(top, [60, 6, 14], 0.6);
    low = mix(low, [120, 20, 24], 0.6);
  }
  // the sun reddens and swells near the horizon
  const sunLow = 1 - sm(elev / 0.45);
  const sunCol = css(mix([255, 226, 92], [255, 96, 40], sunLow));
  const sunR = 7 + sunLow * 2.5;
  const moonCol = blood ? "#ff5a4a" : "#eef2ff";
  const starA = sm((-elev - 0.05) / 0.3);
  const hills = d.night ? css(mix([10, 18, 16], [40, 16, 16], blood ? 1 : 0)) : css(mix([52, 96, 44], [70, 52, 40], glow));
  const hills2 = d.night ? "#060b0a" : css(mix([34, 70, 30], [44, 30, 24], glow));
  const label = d.night ? (blood ? "🩸 Кървава луна" : "🌙 Нощ") : "☀️ Ден";
  const next = d.night ? `🌅 изгрев след ${fmt(d.left)}` : `🌙 залез след ${fmt(d.left)}`;
  return (
    <div
      className={`sv-sky ${d.night ? "night" : "day"} ${blood ? "blood" : ""}`}
      title={d.night ? "Нощ: излизат нощните създания и нощните босове, има нощни събития, монетите дават повече" : "Ден: идват дневните босове"}
    >
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} aria-hidden="true">
        <defs>
          <linearGradient id={`sky${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={css(top)} />
            <stop offset="1" stopColor={css(low)} />
          </linearGradient>
          <radialGradient id={`sun${id}`}>
            <stop offset="0" stopColor={sunCol} stopOpacity="0.75" />
            <stop offset="1" stopColor={sunCol} stopOpacity="0" />
          </radialGradient>
          <radialGradient id={`moon${id}`}>
            <stop offset="0" stopColor={moonCol} stopOpacity="0.5" />
            <stop offset="1" stopColor={moonCol} stopOpacity="0" />
          </radialGradient>
          <clipPath id={`clip${id}`}>
            <rect x="0" y="0" width={W} height={H} rx="10" />
          </clipPath>
        </defs>
        <g clipPath={`url(#clip${id})`}>
          <rect x="0" y="0" width={W} height={H} fill={`url(#sky${id})`} />
          {starA > 0.02 &&
            STARS.map(([x, y, a], i) => (
              <circle key={i} cx={x} cy={y} r={a > 0.75 ? 1 : 0.7} fill="#fff" opacity={starA * a * (0.75 + 0.25 * Math.sin(t * 2 + i))} />
            ))}
          {sunY < HORIZON + sunR && (
            <>
              <circle cx={sunX} cy={sunY} r={sunR * 2.8} fill={`url(#sun${id})`} />
              <circle cx={sunX} cy={sunY} r={sunR} fill={sunCol} />
            </>
          )}
          {moonY < HORIZON + 8 && (
            <>
              <circle cx={moonX} cy={moonY} r="15" fill={`url(#moon${id})`} />
              <circle cx={moonX} cy={moonY} r="6" fill={moonCol} />
              <circle cx={moonX + 2.6} cy={moonY - 1.6} r="5" fill={css(top)} opacity={blood ? 0.35 : 0.9} />
            </>
          )}
          <path d={`M0 ${HORIZON - 3} Q 22 ${HORIZON - 14} 46 ${HORIZON - 5} T 96 ${HORIZON - 6} Q 128 ${HORIZON - 16} ${W} ${HORIZON - 4} L ${W} ${H} L 0 ${H} Z`} fill={hills} />
          <path d={`M0 ${HORIZON + 3} Q 34 ${HORIZON - 4} 70 ${HORIZON + 2} T 140 ${HORIZON} T ${W} ${HORIZON + 2} L ${W} ${H} L 0 ${H} Z`} fill={hills2} />
          {/* a little cottage whose window lights up at night */}
          <path d={`M122 ${HORIZON - 1} l 7 -6 l 7 6 v 6 h -14 z`} fill={hills2} />
          <rect x="127" y={HORIZON + 1} width="3" height="3" fill={d.night ? "#ffcf5a" : "#2a2a20"} />
        </g>
        <rect x="0.5" y="0.5" width={W - 1} height={H - 1} rx="10" fill="none" stroke="rgba(255,255,255,0.35)" />
      </svg>
      <div className="sv-sky-text">
        <b>{label}</b>
        <small>{next}</small>
      </div>
    </div>
  );
}
