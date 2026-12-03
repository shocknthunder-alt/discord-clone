/**
 * 🌗 The day/night wheel in the top right of the HUD (2026-12-03, owner: "a cycle that slowly turns — the sun and the
 * moon, one hides while the other shows, slowly, over the length of the cycle"). A big disc turns once per game day
 * (`dayCycle(t).c` → rotation): one half is day sky with the sun, the other night sky with the moon and stars; only
 * its top shows through an arched window over the hills, so the sun sinks behind the right horizon while the moon
 * rises on the left, and the other way round at dawn. Under it: day / night and the time until it turns.
 */
import { useId } from "react";
import { dayCycle } from "./engine";

const W = 168;
const H = 66;
/** the wheel's centre sits on the horizon line */
const CX = W / 2;
const CY = 58;
const R = 90;
/** where the sun and the moon ride on the wheel */
const ORBIT = 44;

const STARS: [number, number, number][] = [
  [30, -18, 1], [52, -40, 0.8], [62, -8, 0.6], [70, -30, 1], [40, -58, 0.7], [18, -36, 0.6], [76, -54, 0.8],
  [34, 22, 0.7], [58, 40, 0.9], [22, 50, 0.6], [70, 14, 0.7], [48, 64, 0.8], [80, 34, 0.5], [12, 10, 0.6],
];

const fmt = (s: number) => {
  const n = Math.max(0, Math.ceil(s));
  return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, "0")}`;
};

export function DayDial({ t, blood }: { t: number; blood?: boolean }) {
  const id = useId().replace(/:/g, "");
  const d = dayCycle(t);
  // c 0 = dawn: the sun on the left horizon; the wheel turns clockwise, a quarter = noon (sun on top)
  const rot = d.c * 360;
  const glow = d.dusk; // warm light near dawn / dusk
  const moonCol = blood ? "#ff5a4a" : "#eef2ff";
  const nightTop = blood ? "#3a0a10" : "#0a1030";
  const nightLow = blood ? "#5a1018" : "#1c2654";
  const label = d.night ? (blood ? "🩸 Кървава луна" : "🌙 Нощ") : "☀️ Ден";
  const next = d.night ? `🌅 изгрев след ${fmt(d.left)}` : `🌙 залез след ${fmt(d.left)}`;
  return (
    <div
      className={`sv-sky ${d.night ? "night" : "day"} ${blood ? "blood" : ""}`}
      title={d.night ? "Нощ: излизат нощните създания и нощните босове, има нощни събития, монетите дават повече" : "Ден: идват дневните босове"}
    >
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} aria-hidden="true">
        <defs>
          {/* the day half lies on the LEFT of the wheel before turning (x < 0), the night half on the right */}
          <linearGradient id={`day${id}`} x1="1" y1="0" x2="0" y2="0">
            <stop offset="0" stopColor="#bfe4ff" />
            <stop offset="0.55" stopColor="#6fb2ec" />
            <stop offset="1" stopColor="#3f86d6" />
          </linearGradient>
          <linearGradient id={`night${id}`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor={nightLow} />
            <stop offset="1" stopColor={nightTop} />
          </linearGradient>
          <radialGradient id={`sun${id}`}>
            <stop offset="0" stopColor="#ffe066" stopOpacity="0.8" />
            <stop offset="1" stopColor="#ffb02e" stopOpacity="0" />
          </radialGradient>
          <radialGradient id={`moon${id}`}>
            <stop offset="0" stopColor={moonCol} stopOpacity="0.55" />
            <stop offset="1" stopColor={moonCol} stopOpacity="0" />
          </radialGradient>
          <linearGradient id={`dusk${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ff8a3c" stopOpacity="0" />
            <stop offset="1" stopColor="#ff7a2c" stopOpacity="0.75" />
          </linearGradient>
          <clipPath id={`win${id}`}>
            <rect x="0" y="0" width={W} height={H} rx="12" />
          </clipPath>
        </defs>
        <g clipPath={`url(#win${id})`}>
          {/* the turning wheel */}
          <g transform={`rotate(${rot} ${CX} ${CY})`}>
            <path d={`M ${CX} ${CY - R} A ${R} ${R} 0 0 0 ${CX} ${CY + R} Z`} fill={`url(#day${id})`} />
            <path d={`M ${CX} ${CY - R} A ${R} ${R} 0 0 1 ${CX} ${CY + R} Z`} fill={`url(#night${id})`} />
            {STARS.map(([x, y, a], i) => (
              <circle key={i} cx={CX + x} cy={CY + y} r={a > 0.75 ? 1.1 : 0.75} fill="#fff" opacity={a * (0.7 + 0.3 * Math.sin(t * 2 + i))} />
            ))}
            {/* the sun on the day side */}
            <circle cx={CX - ORBIT} cy={CY} r="20" fill={`url(#sun${id})`} />
            <g transform={`rotate(${-rot} ${CX - ORBIT} ${CY})`}>
              {Array.from({ length: 8 }, (_, i) => {
                const a = (i / 8) * Math.PI * 2 + t * 0.6;
                return (
                  <line key={i} x1={CX - ORBIT + Math.cos(a) * 10} y1={CY + Math.sin(a) * 10} x2={CX - ORBIT + Math.cos(a) * 13.5} y2={CY + Math.sin(a) * 13.5} stroke="#ffd34d" strokeWidth="1.6" strokeLinecap="round" />
                );
              })}
            </g>
            <circle cx={CX - ORBIT} cy={CY} r="7.5" fill="#ffd84a" stroke="#ff9a2a" strokeWidth="1.2" />
            {/* the moon on the night side, kept upright */}
            <circle cx={CX + ORBIT} cy={CY} r="17" fill={`url(#moon${id})`} />
            <g transform={`rotate(${-rot} ${CX + ORBIT} ${CY})`}>
              <circle cx={CX + ORBIT} cy={CY} r="7" fill={moonCol} />
              <circle cx={CX + ORBIT + 3} cy={CY - 2} r="6" fill={nightTop} opacity={blood ? 0.4 : 0.92} />
              <circle cx={CX + ORBIT - 3} cy={CY + 2} r="1" fill="rgba(0,0,0,0.18)" />
            </g>
          </g>
          {/* warm light on the horizon at dawn and dusk */}
          {glow > 0.02 && <rect x="0" y={H * 0.35} width={W} height={H * 0.65} fill={`url(#dusk${id})`} opacity={glow} />}
          {/* the hills in front, with a cottage whose window lights up at night */}
          <path d={`M0 ${CY - 4} Q 22 ${CY - 15} 46 ${CY - 6} T 96 ${CY - 7} Q 128 ${CY - 17} ${W} ${CY - 5} L ${W} ${H} L 0 ${H} Z`} fill={d.night ? "#0f1a14" : "#3d6a2e"} />
          <path d={`M0 ${CY + 2} Q 34 ${CY - 5} 70 ${CY + 1} T 140 ${CY - 1} T ${W} ${CY + 1} L ${W} ${H} L 0 ${H} Z`} fill={d.night ? "#070c0a" : "#2a4f22"} />
          <path d={`M122 ${CY - 2} l 7 -6 l 7 6 v 6 h -14 z`} fill={d.night ? "#070c0a" : "#2a4f22"} />
          <rect x="127" y={CY} width="3" height="3" fill={d.night ? "#ffcf5a" : "#1c2a18"} />
        </g>
        <rect x="0.5" y="0.5" width={W - 1} height={H - 1} rx="12" fill="none" stroke="rgba(255,255,255,0.35)" />
      </svg>
      <div className="sv-sky-text">
        <b>{label}</b>
        <small>{next}</small>
      </div>
    </div>
  );
}
