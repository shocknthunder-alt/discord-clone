import { useId } from "react";

interface IconProps {
  size?: number;
  color?: string;
}

/** Classic rotated-handset hangup glyph, drawn as a flat white icon (not an emoji — emoji
 * glyphs carry their own built-in colors and ignore CSS `color`, which is why the old 📞
 * on a red circle never actually contrasted). */
export function HangupIcon({ size = 16, color = "#ffffff" }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M21.5 15.5c-1.6 0-3.2-.25-4.7-.75a1.4 1.4 0 0 0-1.4.3l-2.1 2.1a15.7 15.7 0 0 1-6.9-6.9l2.1-2.1a1.4 1.4 0 0 0 .3-1.4C8.3 5.2 8 3.6 8 2a1 1 0 0 0-1-1H3a1 1 0 0 0-1 1c0 11.6 9.4 21 21 21a1 1 0 0 0 1-1v-4a1 1 0 0 0-1-1z"
        fill={color}
        transform="rotate(135 12 12)"
      />
    </svg>
  );
}

/** An upright handset for "call" — green by default (the 📞 emoji is drawn red on Windows). */
export function CallIcon({ size = 16, color = "#3ba55d" }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1A17 17 0 0 1 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.5.6 3.6.1.3 0 .7-.2 1l-2.3 2.2z"
        fill={color}
      />
    </svg>
  );
}

/** The slash over a crossed-out icon, with a see-through gap round it (a mask), so it reads
 * even when the slash has the icon's own colour. `slash` = its colour (default red). */
function Slashed({ on, slash, children }: { on: boolean; slash: string; children: React.ReactNode }) {
  const id = useId().replace(/:/g, "");
  if (!on) return <>{children}</>;
  return (
    <>
      <mask id={`sl${id}`} maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24">
        <rect width="24" height="24" fill="white" />
        <line x1="4" y1="4" x2="20" y2="20" stroke="black" strokeWidth="5.4" strokeLinecap="round" />
      </mask>
      <g mask={`url(#sl${id})`}>{children}</g>
      <line x1="4" y1="4" x2="20" y2="20" stroke={slash} strokeWidth="2.4" strokeLinecap="round" />
    </>
  );
}

export function MicIcon({ size = 16, color = "#ffffff", muted = false, slash = "#da373c" }: IconProps & { muted?: boolean; slash?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <Slashed on={muted} slash={slash}>
        <path
          d="M12 15a3 3 0 0 0 3-3V6a3 3 0 1 0-6 0v6a3 3 0 0 0 3 3z"
          fill={color}
        />
        <path
          d="M19 11a7 7 0 0 1-14 0M12 18v3"
          stroke={color}
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </Slashed>
    </svg>
  );
}

export function HeadphoneIcon({ size = 16, color = "#ffffff", muted = false, slash = "#da373c" }: IconProps & { muted?: boolean; slash?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <Slashed on={muted} slash={slash}>
        <path
          d="M4 13v-1a8 8 0 0 1 16 0v1"
          stroke={color}
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <rect x="2.5" y="13" width="4" height="6" rx="1.5" fill={color} />
        <rect x="17.5" y="13" width="4" height="6" rx="1.5" fill={color} />
      </Slashed>
    </svg>
  );
}

/** "On air" broadcast glyph — a center dot with signal arcs radiating both sides. Used for
 * the "someone is sharing" indicator instead of the 🖥️ monitor emoji. */
export function LiveIcon({ size = 14, color = "#23a559" }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle cx="12" cy="12" r="2.5" fill={color} />
      <path d="M8.3 8.3a5 5 0 0 0 0 7.4M15.7 8.3a5 5 0 0 1 0 7.4" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
      <path d="M5.1 5.1a9.5 9.5 0 0 0 0 13.8M18.9 5.1a9.5 9.5 0 0 1 0 13.8" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

/** Closed padlock (shackle fully down into the body) vs. open (shackle swung up and away) —
 * color also shifts so the locked/unlocked state reads at a glance, not just from shape. */
export function LockIcon({ size = 16, color, locked }: IconProps & { locked: boolean }) {
  const resolvedColor = color ?? (locked ? "var(--t-3)" : "#f0b232");
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect x="5" y="11" width="14" height="9" rx="2" stroke={resolvedColor} strokeWidth="1.8" />
      {locked ? (
        <path d="M8 11V8a4 4 0 0 1 8 0v3" stroke={resolvedColor} strokeWidth="1.8" strokeLinecap="round" />
      ) : (
        <path d="M8 11V8a4 4 0 0 1 7.5-2" stroke={resolvedColor} strokeWidth="1.8" strokeLinecap="round" />
      )}
    </svg>
  );
}

export function ScreenShareIcon({ size = 16, color = "#ffffff" }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect x="2.5" y="4" width="19" height="13" rx="1.5" stroke={color} strokeWidth="1.8" />
      <path d="M8 21h8M12 17v4" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
      <path d="M9 12l3-3 3 3M12 9.5V15" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Soundboard: a 2×2 pad grid, one pad lit (theme accent) with a little sound wave inside. */
export function SoundboardIcon({ size = 16, color = "#ffffff" }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect x="2.5" y="2.5" width="8.5" height="8.5" rx="2.2" stroke={color} strokeWidth="1.7" />
      <rect x="2.5" y="13" width="8.5" height="8.5" rx="2.2" stroke={color} strokeWidth="1.7" />
      <rect x="13" y="13" width="8.5" height="8.5" rx="2.2" stroke={color} strokeWidth="1.7" />
      <rect x="12.6" y="2.1" width="9.3" height="9.3" rx="2.4" fill="var(--accent, #5865f2)" />
      <path d="M14.9 6.75v.01M16.55 5.2v3.1M18.2 4.2v5.1M19.85 5.6v2.3" stroke="#ffffff" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}

export function CameraIcon({ size = 16, color = "#ffffff", off = false }: IconProps & { off?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect x="2.5" y="6" width="13.5" height="12" rx="2.2" stroke={color} strokeWidth="1.8" />
      <path d="M16 10.5l5-3v9l-5-3z" stroke={color} strokeWidth="1.8" strokeLinejoin="round" />
      {off && <line x1="4" y1="4" x2="20" y2="20" stroke="#da373c" strokeWidth="2.4" strokeLinecap="round" />}
    </svg>
  );
}
