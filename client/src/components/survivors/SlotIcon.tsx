/**
 * Empty gear slot pictures, drawn like the engraved slot silhouettes of classic online RPGs (2026-12-03,
 * owner: the emoji ones — 🦺 for shoulders looked like a vest). One SVG per slot, sized by font-size.
 */
import type { ReactNode } from "react";

type Kind = "weapon" | "helmet" | "shoulders" | "armor" | "gloves" | "pants" | "boots" | "amulet" | "ring";

const SHAPES: Record<Kind, ReactNode> = {
  // a longsword, point up, with a cross guard and a pommel
  weapon: (
    <>
      <path d="M16 2 L18.6 6 L18.6 20 L13.4 20 L13.4 6 Z" />
      <path d="M16 4 L16 19.5" className="sl-line" />
      <path d="M8 20 H24 L23 22.6 H9 Z" />
      <rect x="14.4" y="22.6" width="3.2" height="5" rx="1" />
      <circle cx="16" cy="29" r="2" />
    </>
  ),
  // a closed knight's helm with a visor slit and a crest ridge
  helmet: (
    <>
      <path d="M16 3 C9 3 5.5 8 5.5 15 L5.5 24 C5.5 26 7 27.5 9 28 L13 29 L13 23 L19 23 L19 29 L23 28 C25 27.5 26.5 26 26.5 24 L26.5 15 C26.5 8 23 3 16 3 Z" />
      <path d="M8.5 15.5 H14.5 M17.5 15.5 H23.5" className="sl-cut" />
      <path d="M16 3.5 V22" className="sl-line" />
      <path d="M10 19.5 h2 M10 21.5 h2 M20 19.5 h2 M20 21.5 h2" className="sl-cut thin" />
    </>
  ),
  // a pauldron: three layered curved plates over the shoulder, a rivet on each
  shoulders: (
    <>
      <path d="M3 17 C3 9 9 4 17 4 C24 4 29 8.5 29 14.5 C25 13 21 13 17.5 14.5 C12 16.5 7 18 3 17 Z" />
      <path d="M4.5 20.5 C9 21.2 13.5 20 18 18 C21.5 16.5 25 16.5 28 17.5 L27 21 C24 20.2 21 20.4 18.5 21.6 C14 23.8 9.5 24.6 5.5 24 Z" />
      <path d="M7 27 C11 27.4 15 26.4 18.6 24.8 C21.3 23.6 23.8 23.4 26 24 L25 27 C23 26.6 21 26.8 19 27.8 C15.4 29.5 11.5 30 8 29.6 Z" />
      <path d="M7 14.5 C11 9 17 7 24 8.5" className="sl-line" />
      <circle cx="12" cy="11.2" r="1.3" className="sl-rivet" />
      <circle cx="20" cy="9" r="1.3" className="sl-rivet" />
    </>
  ),
  // a breastplate: shaped chest, neck opening, a centre ridge
  armor: (
    <>
      <path d="M5 6 L11 3.5 C12.5 6.5 14 8 16 8 C18 8 19.5 6.5 21 3.5 L27 6 L26 14 C26 21 23 26 16 29 C9 26 6 21 6 14 Z" />
      <path d="M16 9 V27.5" className="sl-line" />
      <path d="M8 13 C11 15 13.5 15.5 16 15.5 C18.5 15.5 21 15 24 13" className="sl-cut thin" />
      <path d="M9 19.5 C11.5 21 13.5 21.5 16 21.5 C18.5 21.5 20.5 21 23 19.5" className="sl-cut thin" />
    </>
  ),
  // a gauntlet: plated fingers, a flared cuff
  gloves: (
    <>
      <path d="M9 29 L8 19 L6.5 13.5 C6 11.8 8.3 11 9 12.6 L10.6 16 L10.6 6 C10.6 4.3 13 4.3 13 6 L13.2 14 L13.6 4.4 C13.6 2.7 16.2 2.7 16.2 4.4 L16.2 14 L17 5.4 C17.1 3.8 19.5 3.9 19.4 5.6 L19 14.6 L20.4 8.4 C20.8 6.8 23 7.3 22.7 9 L21.4 19 L23 29 Z" />
      <path d="M7.5 22 H22.5 L24 29 H6.5 Z" />
      <path d="M10.6 11 H13 M13.4 9.5 H16.2 M16.6 10.5 H19.3" className="sl-cut thin" />
    </>
  ),
  // leg armour: two plated greaves under a belt
  pants: (
    <>
      <path d="M6 3 H26 V7 H6 Z" />
      <path d="M6.5 8 H15.3 L14 29 H8.5 Z" />
      <path d="M16.7 8 H25.5 L23.5 29 H18 Z" />
      <path d="M8 16 H14.4 M18 16 H24.4" className="sl-cut" />
      <circle cx="11" cy="16" r="1.4" className="sl-rivet" />
      <circle cx="21" cy="16" r="1.4" className="sl-rivet" />
      <rect x="14" y="3.6" width="4" height="2.8" rx="0.6" className="sl-rivet" />
    </>
  ),
  // an armoured boot: shin plate, ankle joint, pointed toe
  boots: (
    <>
      <path d="M9 3 H19 L19.5 17 C22 18 26 19.5 28 22 C29 23.5 28.4 26 26.5 26 L9 26 Z" />
      <path d="M8 26 H27.5 L27 29 H8.5 Z" />
      <path d="M9.5 10 H19 M9.5 17 H19.5" className="sl-cut" />
      <circle cx="14.3" cy="13.6" r="1.4" className="sl-rivet" />
    </>
  ),
  // a pendant on a chain, a cut stone in the middle
  amulet: (
    <>
      <path d="M7 3 C7 10 11 15 16 16.5 C21 15 25 10 25 3" className="sl-chain" />
      <path d="M16 15 L23 21 L16 30 L9 21 Z" />
      <path d="M16 18.5 L19.5 21.5 L16 26 L12.5 21.5 Z" className="sl-gem" />
    </>
  ),
  // a ring seen from the front, a stone on top
  ring: (
    <>
      <path d="M16 11 C9.5 11 5 15 5 20 C5 25.5 9.8 29.5 16 29.5 C22.2 29.5 27 25.5 27 20 C27 15 22.5 11 16 11 Z M16 15 C20.4 15 23 17.4 23 20.4 C23 23.5 20 25.6 16 25.6 C12 25.6 9 23.5 9 20.4 C9 17.4 11.6 15 16 15 Z" fillRule="evenodd" />
      <path d="M16 2.5 L21 7.5 L16 13 L11 7.5 Z" />
      <path d="M16 4.6 L18.8 7.5 L16 10.6 L13.2 7.5 Z" className="sl-gem" />
    </>
  ),
};

export function SlotIcon({ slot, className }: { slot: string; className?: string }) {
  const k = (slot === "ring1" || slot === "ring2" ? "ring" : slot) as Kind;
  const shape = SHAPES[k];
  if (!shape) return null;
  return (
    <svg className={`sl-icon ${className ?? ""}`} viewBox="0 0 32 32" aria-hidden="true">
      <defs>
        <linearGradient id="slg" x1="0" y1="0" x2="0.4" y2="1">
          <stop offset="0" stopColor="#e9dcc0" />
          <stop offset="0.55" stopColor="#a8987c" />
          <stop offset="1" stopColor="#5e5240" />
        </linearGradient>
      </defs>
      <g className="sl-shape">{shape}</g>
    </svg>
  );
}
