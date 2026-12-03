/**
 * 🌗 The day/night clock in the HUD (2026-12-03): a disc with the sun and the moon turning round, the sky
 * behind going from day blue to night navy, and how many waves are left until it turns.
 */
import { DAY_WAVES, dayCycle } from "./engine";

export function DayDial({ wave, waveT }: { wave: number; waveT: number }) {
  const d = dayCycle(wave, waveT);
  // in the wave count: which wave of the day this is (0..5), how many until it turns (incl. this one)
  const idx = wave >= 1 ? (wave - 1) % DAY_WAVES : 0;
  const half = DAY_WAVES / 2;
  const left = d.night ? DAY_WAVES - idx : half - idx;
  // the sun rides the top half by day: angle 180° at dawn → 0° at dusk (screen: left → right)
  const a = Math.PI - d.c * Math.PI * 2;
  const R = 13;
  const sx = 20 + Math.cos(a) * R;
  const sy = 22 - Math.sin(a) * R;
  const mx = 20 - Math.cos(a) * R;
  const my = 22 + Math.sin(a) * R;
  const sky = d.night ? `rgb(${20 + 30 * (1 - d.k)},${28 + 40 * (1 - d.k)},${60 + 60 * (1 - d.k)})` : `rgb(${110 + 120 * d.dusk},${170 - 40 * d.dusk},${230 - 120 * d.dusk})`;
  return (
    <span className={`sv-daydial ${d.night ? "night" : "day"}`} title={d.night ? "Нощ: идват нощните създания и нощните босове, монетите дават повече" : "Ден: идват дневните босове"}>
      <svg viewBox="0 0 40 30" width="40" height="30" aria-hidden="true">
        <defs>
          <clipPath id="ddclip">
            <rect x="0" y="0" width="40" height="22" rx="0" />
          </clipPath>
        </defs>
        <rect x="1" y="1" width="38" height="21" rx="10" fill={sky} stroke="rgba(255,255,255,0.35)" />
        <g clipPath="url(#ddclip)">
          <circle cx={sx} cy={sy} r="4.2" fill="#ffd34d" stroke="#ff9a2a" strokeWidth="1" />
          <circle cx={mx} cy={my} r="3.6" fill="#e8eeff" />
          <circle cx={mx + 1.4} cy={my - 0.8} r="3" fill={sky} />
          {d.night && [[7, 6], [14, 4], [28, 7], [33, 4], [22, 9]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="0.7" fill="#fff" opacity={0.4 + 0.6 * d.k} />)}
        </g>
        <path d="M2 22 Q10 18 18 21 T38 21 L38 24 L2 24 Z" fill={d.night ? "#1a2a1a" : "#3e6a2e"} />
      </svg>
      <small>
        {d.night ? "🌙 Нощ" : "☀️ Ден"} · {d.night ? "🌅" : "🌙"} след {left} {left === 1 ? "вълна" : "вълни"}
      </small>
    </span>
  );
}
