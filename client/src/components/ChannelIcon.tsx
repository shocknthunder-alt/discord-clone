/**
 * The little picture in front of a channel's name. Most are emoji; three games have their own drawings
 * (2026-12-02, owner): Шмиркленд = a hero with a fur hat and a huge mustache (Крали Марко style),
 * Шмиксер = one of its own cut gems with a glowing rune, Шметрис = falling blocks in its own colours.
 */

function SurvivorsIcon() {
  return (
    <svg className="ch-icon-svg" viewBox="0 0 32 32" aria-hidden="true">
      {/* neck + face */}
      <rect x="13" y="22" width="6" height="5" rx="1.5" fill="#c98e62" />
      <ellipse cx="16" cy="18" rx="7.5" ry="7.5" fill="#e0b088" stroke="#2a1a10" strokeWidth="1.2" />
      {/* fur hat (калпак) with a red top and a feather */}
      <path d="M7.5 13.5 L9 4.5 Q16 1.5 23 4.5 L24.5 13.5 Z" fill="#2b211c" stroke="#120c09" strokeWidth="1.2" />
      <path d="M10 6 L10.5 12 M13 4.5 L13.4 12.5 M16 4 L16 12.5 M19 4.5 L18.6 12.5 M22 6 L21.5 12" stroke="rgba(255,255,255,0.13)" strokeWidth="0.8" />
      <path d="M11 4.6 Q16 1 21 4.6 Q16 3.2 11 4.6 Z" fill="#c4282b" />
      <path d="M21 5 L26 0.8" stroke="#efe7d2" strokeWidth="1.3" strokeLinecap="round" />
      {/* brows, eyes, nose */}
      <path d="M11.2 15.2 L14.6 16.2 M20.8 15.2 L17.4 16.2" stroke="#1b120c" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="13.3" cy="17.6" r="0.95" fill="#1b120c" />
      <circle cx="18.7" cy="17.6" r="0.95" fill="#1b120c" />
      <ellipse cx="16" cy="19.6" rx="1.6" ry="2" fill="#c98e62" />
      {/* THE MUSTACHE: far wider than the face, curled ends */}
      <path
        d="M16 21.2 C13 20.4 9.5 22.4 6.2 21.6 C3.6 21 2.2 18.6 3.4 16.8 C4.1 15.9 5.4 16.4 5 17.4 C4.7 18.4 5.6 19.4 7.4 19.6 C10.6 20 13.2 19.6 16 20.4 C18.8 19.6 21.4 20 24.6 19.6 C26.4 19.4 27.3 18.4 27 17.4 C26.6 16.4 27.9 15.9 28.6 16.8 C29.8 18.6 28.4 21 25.8 21.6 C22.5 22.4 19 20.4 16 21.2 Z"
        fill="#24170f"
        stroke="#0d0805"
        strokeWidth="0.6"
      />
      <path d="M8 20.4 Q12 20.6 15.4 20.9 M24 20.4 Q20 20.6 16.6 20.9" stroke="rgba(255,230,190,0.28)" strokeWidth="0.6" fill="none" />
    </svg>
  );
}

function MatchIcon() {
  return (
    <svg className="ch-icon-svg" viewBox="0 0 32 32" aria-hidden="true">
      <defs>
        <linearGradient id="chm-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ff9ad5" />
          <stop offset="0.5" stopColor="#e23c8f" />
          <stop offset="1" stopColor="#7a1450" />
        </linearGradient>
        <radialGradient id="chm-glow" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="rgba(255,120,200,0.55)" />
          <stop offset="1" stopColor="rgba(255,120,200,0)" />
        </radialGradient>
      </defs>
      <circle cx="16" cy="16" r="15" fill="url(#chm-glow)" />
      {/* a hexagon cut gem: table, crown facets, a glowing rune */}
      <path d="M16 3 L27 9.5 L27 22.5 L16 29 L5 22.5 L5 9.5 Z" fill="url(#chm-g)" stroke="#3a0624" strokeWidth="1.2" />
      <path d="M16 8.5 L22.2 12.2 L22.2 19.8 L16 23.5 L9.8 19.8 L9.8 12.2 Z" fill="rgba(255,255,255,0.18)" stroke="rgba(255,255,255,0.45)" strokeWidth="0.7" />
      <path d="M16 3 L16 8.5 M27 9.5 L22.2 12.2 M27 22.5 L22.2 19.8 M16 29 L16 23.5 M5 22.5 L9.8 19.8 M5 9.5 L9.8 12.2" stroke="rgba(255,255,255,0.35)" strokeWidth="0.7" />
      <path d="M5 9.5 L16 3 L16 8.5 L9.8 12.2 Z" fill="rgba(255,255,255,0.35)" />
      <path d="M13.5 12.5 L16 16 L13.5 19.5 M18.5 12.5 L16 16 L18.5 19.5" stroke="#fff6fb" strokeWidth="1.4" strokeLinecap="round" fill="none" />
    </svg>
  );
}

function BlocksIcon() {
  // a well corner: a T piece falling onto a stack, its own palette
  const cell = (x: number, y: number, c: string, k: string) => (
    <g key={k}>
      <rect x={x} y={y} width="7" height="7" rx="1.4" fill={c} stroke="rgba(0,0,0,0.55)" strokeWidth="0.8" />
      <rect x={x + 1.2} y={y + 1.1} width="4.6" height="1.6" rx="0.8" fill="rgba(255,255,255,0.45)" />
    </g>
  );
  return (
    <svg className="ch-icon-svg" viewBox="0 0 32 32" aria-hidden="true">
      {cell(5, 2, "#b678ff", "t1")}
      {cell(12, 2, "#b678ff", "t2")}
      {cell(19, 2, "#b678ff", "t3")}
      {cell(12, 9, "#b678ff", "t4")}
      <path d="M15.5 17 L15.5 18.5 M12 17.5 L12 19 M19 17.5 L19 19" stroke="rgba(190,140,255,0.6)" strokeWidth="1" strokeLinecap="round" />
      {cell(2, 23, "#3fd0e8", "b1")}
      {cell(9, 23, "#ffb02e", "b2")}
      {cell(23, 23, "#46e08a", "b3")}
      {cell(23, 16, "#46e08a", "b4")}
      {cell(16, 23, "#ff5a6e", "b5")}
    </svg>
  );
}

function BatIcon() {
  // the game's own bat: a round fuzzy body, big ears, big shiny eyes, little wings, a moon behind
  return (
    <svg className="ch-icon-svg" viewBox="0 0 32 32" aria-hidden="true">
      <circle cx="22" cy="9" r="6.5" fill="#ffe9a8" opacity="0.9" />
      <path d="M9 17 C5 12 1.5 14 1 18 C3 17 4.5 18.5 5 20 C6 18.5 7.6 18.6 9 20 Z" fill="#6b4f9e" stroke="#2a1a45" strokeWidth="0.9" />
      <path d="M23 17 C27 12 30.5 14 31 18 C29 17 27.5 18.5 27 20 C26 18.5 24.4 18.6 23 20 Z" fill="#6b4f9e" stroke="#2a1a45" strokeWidth="0.9" />
      <path d="M10.5 12 L9.6 5.5 L14 10 Z M21.5 12 L22.4 5.5 L18 10 Z" fill="#8a6cc4" stroke="#2a1a45" strokeWidth="0.9" strokeLinejoin="round" />
      <ellipse cx="16" cy="18" rx="8" ry="7.6" fill="#8a6cc4" stroke="#2a1a45" strokeWidth="1" />
      <ellipse cx="16" cy="21" rx="4.6" ry="3.4" fill="#b9a2e6" />
      <circle cx="12.8" cy="16.6" r="2.4" fill="#1a1030" />
      <circle cx="19.2" cy="16.6" r="2.4" fill="#1a1030" />
      <circle cx="13.6" cy="15.8" r="0.9" fill="#fff" />
      <circle cx="20" cy="15.8" r="0.9" fill="#fff" />
      <ellipse cx="10.6" cy="19.6" rx="1.4" ry="0.9" fill="#ff8fb4" opacity="0.8" />
      <ellipse cx="21.4" cy="19.6" rx="1.4" ry="0.9" fill="#ff8fb4" opacity="0.8" />
      <path d="M14.6 19.6 Q16 20.8 17.4 19.6" stroke="#1a1030" strokeWidth="0.8" fill="none" strokeLinecap="round" />
      <path d="M15 20.1 L15.4 21.2 L15.8 20.3 M16.2 20.3 L16.6 21.2 L17 20.1" fill="#fff" />
    </svg>
  );
}

/** A Path of Exile channel (by name): our own gothic sigil — gold-rimmed dark medallion with an ember glow and "PoE". */
function PoeIcon() {
  return (
    <svg className="ch-icon-svg ch-icon-poe" viewBox="0 0 32 32" aria-hidden="true">
      <defs>
        <linearGradient id="chp-gold" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff1c2" />
          <stop offset="0.45" stopColor="#d9a54a" />
          <stop offset="1" stopColor="#7a4a14" />
        </linearGradient>
        <radialGradient id="chp-ember" cx="0.5" cy="0.62" r="0.55">
          <stop offset="0" stopColor="#c2361b" />
          <stop offset="0.55" stopColor="#4a0f08" />
          <stop offset="1" stopColor="#120605" />
        </radialGradient>
      </defs>
      {/* four ornament spikes behind the ring */}
      <path d="M16 0.5 L18 6 L14 6 Z M16 31.5 L14 26 L18 26 Z M0.5 16 L6 14 L6 18 Z M31.5 16 L26 18 L26 14 Z" fill="url(#chp-gold)" stroke="#2a1606" strokeWidth="0.6" />
      <circle cx="16" cy="16" r="11.6" fill="url(#chp-ember)" stroke="url(#chp-gold)" strokeWidth="2.4" />
      <circle cx="16" cy="16" r="9.3" fill="none" stroke="rgba(255,214,140,0.35)" strokeWidth="0.6" />
      <text
        x="16"
        y="19.6"
        textAnchor="middle"
        fontFamily="'Trajan Pro', 'Cinzel', Georgia, 'Times New Roman', serif"
        fontWeight="700"
        fontSize="10.5"
        letterSpacing="-0.4"
        fill="url(#chp-gold)"
        stroke="#1a0b04"
        strokeWidth="0.5"
        paintOrder="stroke"
      >
        PoE
      </text>
    </svg>
  );
}

/** Text channels named after Path of Exile get its sigil instead of "#". */
export function isPoeChannelName(name?: string): boolean {
  const n = (name ?? "").toLowerCase().replace(/[-_]+/g, " ");
  return /path\s*of\s*exile|\bpoe\s*2?\b/.test(n);
}

export function ChannelIcon({ type, name }: { type?: string; name?: string }) {
  if (type === "bat") return <BatIcon />;
  if (type === "survivors") return <SurvivorsIcon />;
  if (type === "match") return <MatchIcon />;
  if (type === "blocks") return <BlocksIcon />;
  if ((!type || type === "text") && isPoeChannelName(name)) return <PoeIcon />;
  return <>{type === "trivia" ? "🎲" : type === "forum" ? "🗂️" : type === "draw" ? "🎨" : "#"}</>;
}
