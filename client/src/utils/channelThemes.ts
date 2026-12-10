import { useEffect, useState, type CSSProperties } from "react";

/**
 * Themed backgrounds for text channels (2026-12-10, owner): picked by the channel's NAME (Path of Exile,
 * music, games, memes, clips, news, code…) or type (trivia), otherwise a calm default. Everything is
 * very faint on purpose — patterns at ~5% and soft colour glows — so text, pictures and clips stay easy
 * to read. Built as CSS backgrounds (inline SVG tiles), nothing to download. A channel's own picture
 * (server or "my pictures") always wins; the setting "Тематични фонове на каналите" turns them off.
 */

export type ChannelThemeKey = "poe" | "music" | "games" | "memes" | "media" | "news" | "code" | "trivia" | "general";

const RULES: [ChannelThemeKey, RegExp][] = [
  ["poe", /path\s*of\s*exile|\bpoe\s*2?\b/],
  ["music", /музик|песн|плейлист|music|song|playlist|spotify|\bdj\b/],
  ["media", /клип|видео|снимк|скрийн|филм|clip|video|photo|pic|media|screenshot|movie|film/],
  ["memes", /мем|смях|смеш|майтап|meme|funny|\bjoke/],
  ["news", /новин|обяв|правил|инфо|news|announce|rules|\binfo/],
  ["code", /код|програм|\bdev\b|code|coding|program/],
  ["trivia", /въпрос|викторин|trivia|quiz/],
  ["games", /игр|гейм|game|gaming|\bcs\b|valorant|\blol\b|league|dota|minecraft|steam|wow|diablo|fortnite|apex/],
];

export function channelThemeKey(name?: string, type?: string): ChannelThemeKey {
  if (type === "trivia") return "trivia";
  const n = (name ?? "").toLowerCase().replace(/[-_]+/g, " ");
  for (const [key, re] of RULES) if (re.test(n)) return key;
  return "general";
}

/** An SVG tile as a CSS url(); `C` in the markup is replaced by the ink colour. */
function tile(w: number, h: number, body: string, ink: string): string {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}' viewBox='0 0 ${w} ${h}'>${body.replace(/C/g, ink)}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

const NOTE = (x: number, y: number, s: number, r: number) =>
  `<g transform='translate(${x} ${y}) rotate(${r}) scale(${s})' fill='C'><ellipse cx='0' cy='14' rx='5' ry='3.6' transform='rotate(-20 0 14)'/><rect x='3.6' y='-6' width='1.6' height='20'/><path d='M5.2 -6 q8 3 6 12 q-1-6-6-7z'/></g>`;

interface Layers {
  /** Repeating pattern tile: [svg url, size]. */
  pattern?: [string, string];
  /** A big single ornament: [svg url, size, position]. */
  ornament?: [string, string, string];
  /** Soft colour glows (CSS gradients), top first. */
  glows: string[];
}

function layersFor(key: ChannelThemeKey, light: boolean): Layers {
  // ink of the patterns: white on dark themes, dark blue-grey on light ones; alpha is per shape
  const ink = light ? "rgb(30,40,70)" : "rgb(255,255,255)";
  const a = (dark: number, lite = dark * 1.15) => (light ? lite : dark);
  switch (key) {
    case "poe":
      return {
        // our own ritual circle (rings, runes, a star) in faint gold, bottom right
        ornament: [
          tile(
            520,
            520,
            `<g fill='none' stroke='rgb(214,166,82)' stroke-opacity='${a(0.1, 0.16)}'>
              <circle cx='260' cy='260' r='240' stroke-width='3'/>
              <circle cx='260' cy='260' r='222' stroke-width='1.2'/>
              <circle cx='260' cy='260' r='150' stroke-width='2'/>
              <circle cx='260' cy='260' r='60' stroke-width='1.5'/>
              <path d='M260 38 L452 371 L68 371 Z M260 482 L68 149 L452 149 Z' stroke-width='1.6'/>
              ${Array.from({ length: 24 }, (_, i) => {
                const ang = (i / 24) * Math.PI * 2;
                const x1 = 260 + Math.cos(ang) * 224, y1 = 260 + Math.sin(ang) * 224;
                const x2 = 260 + Math.cos(ang) * 238, y2 = 260 + Math.sin(ang) * 238;
                return `<line x1='${x1.toFixed(1)}' y1='${y1.toFixed(1)}' x2='${x2.toFixed(1)}' y2='${y2.toFixed(1)}' stroke-width='2'/>`;
              }).join("")}
            </g>`,
            ink,
          ),
          "min(520px, 70%) auto",
          "right -90px bottom -110px",
        ],
        // drifting embers
        pattern: [
          tile(
            180,
            180,
            `<g fill='rgb(255,140,60)'><circle cx='20' cy='150' r='1.6' fill-opacity='${a(0.22, 0.3)}'/><circle cx='95' cy='40' r='1.1' fill-opacity='${a(0.18, 0.25)}'/><circle cx='150' cy='110' r='1.9' fill-opacity='${a(0.14, 0.22)}'/><circle cx='60' cy='85' r='0.9' fill-opacity='${a(0.2, 0.28)}'/></g>`,
            ink,
          ),
          "180px 180px",
        ],
        glows: [
          `radial-gradient(120% 55% at 50% 115%, rgba(190, 50, 20, ${a(0.2, 0.1)}), transparent 70%)`,
          `radial-gradient(60% 45% at 100% 0%, rgba(214, 166, 82, ${a(0.09, 0.08)}), transparent 70%)`,
          light ? "linear-gradient(transparent, transparent)" : "linear-gradient(rgba(10, 4, 2, 0.25), rgba(10, 4, 2, 0.05) 40%, rgba(10, 4, 2, 0.3))",
        ],
      };
    case "music":
      return {
        pattern: [
          tile(
            240,
            200,
            `<g fill-opacity='${a(0.05)}'>${NOTE(30, 30, 1.1, -10)}${NOTE(150, 20, 0.8, 12)}${NOTE(95, 120, 1.3, 6)}${NOTE(200, 140, 0.9, -14)}${NOTE(20, 150, 0.7, 18)}</g>
             <path d='M0 100 q30 -18 60 0 t60 0 t60 0 t60 0' fill='none' stroke='C' stroke-opacity='${a(0.035)}' stroke-width='1.2'/>`,
            ink,
          ),
          "240px 200px",
        ],
        glows: [
          `radial-gradient(70% 55% at 0% 100%, rgba(150, 80, 255, ${a(0.13, 0.08)}), transparent 70%)`,
          `radial-gradient(60% 50% at 100% 0%, rgba(40, 200, 230, ${a(0.1, 0.07)}), transparent 70%)`,
        ],
      };
    case "games":
      return {
        pattern: [
          tile(
            200,
            200,
            `<g fill='C' fill-opacity='${a(0.05)}'>
              <path d='M30 22 h6 v-6 h6 v6 h6 v6 h-6 v6 h-6 v-6 h-6z'/>
              <circle cx='150' cy='40' r='5'/><circle cx='164' cy='26' r='5'/>
              <path d='M100 120 l9 15 h-18z'/>
              <rect x='26' y='140' width='12' height='12' rx='1'/>
              <circle cx='165' cy='160' r='7' fill='none' stroke='C' stroke-opacity='${a(0.05)}' stroke-width='2'/>
              <path d='M80 50 l4 4 m0 -4 l-4 4' stroke='C' stroke-opacity='${a(0.06)}' stroke-width='2'/>
            </g>`,
            ink,
          ),
          "200px 200px",
        ],
        glows: [
          `radial-gradient(70% 50% at 100% 100%, rgba(40, 220, 140, ${a(0.11, 0.07)}), transparent 70%)`,
          `radial-gradient(60% 50% at 0% 0%, rgba(70, 120, 255, ${a(0.12, 0.07)}), transparent 70%)`,
        ],
      };
    case "memes":
      return {
        pattern: [
          tile(
            220,
            220,
            `<g fill='none' stroke='C' stroke-opacity='${a(0.05)}' stroke-width='1.8'>
              <circle cx='40' cy='40' r='14'/><path d='M33 44 q7 7 14 0'/><circle cx='35' cy='36' r='1.2' fill='C'/><circle cx='45' cy='36' r='1.2' fill='C'/>
              <circle cx='160' cy='150' r='11'/><path d='M154 153 q6 6 12 0'/><circle cx='156' cy='147' r='1' fill='C'/><circle cx='164' cy='147' r='1' fill='C'/>
            </g>
            <g fill='C' fill-opacity='${a(0.05)}'><rect x='130' y='40' width='7' height='3' transform='rotate(30 133 41)'/><rect x='60' y='150' width='7' height='3' transform='rotate(-40 63 151)'/><circle cx='190' cy='70' r='2.5'/><circle cx='95' cy='100' r='2'/><path d='M100 190 l4 -8 l4 8z'/></g>`,
            ink,
          ),
          "220px 220px",
        ],
        glows: [
          `radial-gradient(70% 55% at 100% 0%, rgba(255, 190, 40, ${a(0.11, 0.08)}), transparent 70%)`,
          `radial-gradient(60% 50% at 0% 100%, rgba(255, 80, 140, ${a(0.1, 0.07)}), transparent 70%)`,
        ],
      };
    case "media":
      return {
        pattern: [
          tile(
            260,
            260,
            `<g fill='C' fill-opacity='${a(0.04)}'>${Array.from({ length: 9 }, (_, i) => `<rect x='${8 + i * 30}' y='6' width='14' height='9' rx='2'/><rect x='${8 + i * 30}' y='245' width='14' height='9' rx='2'/>`).join("")}</g>
             <g fill='none' stroke='C' stroke-opacity='${a(0.045)}' stroke-width='1.6'><rect x='90' y='100' width='80' height='56' rx='6'/><path d='M122 116 l20 12 l-20 12z' fill='C' fill-opacity='${a(0.04)}'/></g>`,
            ink,
          ),
          "260px 260px",
        ],
        glows: [
          `radial-gradient(70% 55% at 0% 0%, rgba(30, 190, 200, ${a(0.11, 0.07)}), transparent 70%)`,
          `radial-gradient(60% 50% at 100% 100%, rgba(255, 120, 60, ${a(0.09, 0.06)}), transparent 70%)`,
        ],
      };
    case "news":
      return {
        pattern: [tile(40, 32, `<line x1='0' y1='31.5' x2='40' y2='31.5' stroke='C' stroke-opacity='${a(0.035)}'/>`, ink), "40px 32px"],
        glows: [
          `radial-gradient(90% 40% at 50% 0%, rgba(var(--accent-rgb), ${a(0.13, 0.09)}), transparent 70%)`,
          `linear-gradient(90deg, rgba(var(--accent-rgb), ${a(0.06, 0.05)}) 0, transparent 6px)`,
        ],
      };
    case "code":
      return {
        pattern: [
          tile(
            200,
            160,
            `<path d='M0 0.5 H200 M0.5 0 V160' stroke='C' stroke-opacity='${a(0.03)}'/>
             <g fill='none' stroke='C' stroke-opacity='${a(0.055)}' stroke-width='2' stroke-linecap='round'><path d='M40 70 l-10 10 l10 10 M64 70 l10 10 l-10 10 M57 66 l-10 28'/><path d='M140 20 h24 M140 28 h14 M150 36 h20'/></g>`,
            ink,
          ),
          "200px 160px",
        ],
        glows: [
          `radial-gradient(70% 50% at 100% 100%, rgba(60, 220, 120, ${a(0.1, 0.06)}), transparent 70%)`,
          `radial-gradient(50% 40% at 0% 0%, rgba(80, 160, 255, ${a(0.08, 0.05)}), transparent 70%)`,
        ],
      };
    case "trivia":
      return {
        pattern: [
          tile(
            180,
            180,
            `<g fill='C' fill-opacity='${a(0.05)}' font-family='Georgia, serif' font-weight='700'><text x='20' y='50' font-size='34'>?</text><text x='120' y='120' font-size='26' transform='rotate(14 128 112)'>?</text><text x='60' y='165' font-size='18'>!</text></g>`,
            ink,
          ),
          "180px 180px",
        ],
        glows: [
          `radial-gradient(70% 55% at 100% 0%, rgba(255, 170, 40, ${a(0.11, 0.07)}), transparent 70%)`,
          `radial-gradient(60% 50% at 0% 100%, rgba(120, 90, 255, ${a(0.1, 0.06)}), transparent 70%)`,
        ],
      };
    default:
      return {
        pattern: [tile(28, 28, `<circle cx='14' cy='14' r='1.1' fill='C' fill-opacity='${a(0.06)}'/>`, ink), "28px 28px"],
        glows: [
          `radial-gradient(70% 50% at 0% 0%, rgba(var(--accent-rgb), ${a(0.1, 0.07)}), transparent 70%)`,
          `radial-gradient(60% 50% at 100% 100%, rgba(var(--accent-rgb), ${a(0.07, 0.05)}), transparent 70%)`,
        ],
      };
  }
}

function isLightMode(): boolean {
  return typeof document !== "undefined" && document.documentElement.dataset.mode === "light";
}

/** Light vs dark follows the app theme (re-rendered on theme change). */
function useLightMode(): boolean {
  const [light, setLight] = useState(isLightMode);
  useEffect(() => {
    const on = () => setLight(isLightMode());
    window.addEventListener("shmirka-theme", on);
    return () => window.removeEventListener("shmirka-theme", on);
  }, []);
  return light;
}

export function channelThemeStyle(key: ChannelThemeKey, light: boolean): CSSProperties {
  const l = layersFor(key, light);
  const images: string[] = [];
  const sizes: string[] = [];
  const positions: string[] = [];
  const repeats: string[] = [];
  if (l.ornament) {
    images.push(l.ornament[0]);
    sizes.push(l.ornament[1]);
    positions.push(l.ornament[2]);
    repeats.push("no-repeat");
  }
  if (l.pattern) {
    images.push(l.pattern[0]);
    sizes.push(l.pattern[1]);
    positions.push("0 0");
    repeats.push("repeat");
  }
  for (const g of l.glows) {
    images.push(g);
    sizes.push("100% 100%");
    positions.push("0 0");
    repeats.push("no-repeat");
  }
  return {
    backgroundImage: images.join(", "),
    backgroundSize: sizes.join(", "),
    backgroundPosition: positions.join(", "),
    backgroundRepeat: repeats.join(", "),
  };
}

/** Style for a text channel's message list, or undefined when themes are off. */
export function useChannelTheme(name: string | undefined, type: string | undefined, enabled: boolean): { key: ChannelThemeKey; style?: CSSProperties } {
  const light = useLightMode();
  const key = channelThemeKey(name, type);
  return { key, style: enabled ? channelThemeStyle(key, light) : undefined };
}
