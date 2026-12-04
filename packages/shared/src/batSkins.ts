/**
 * 🦇 Шмирколет skins (2026-12-03): bought with the fireflies collected in flights (a wallet per person, kept
 * on the server in AppConfig `bat:<userId>`). Two single-colour bats, two two-colour bats and two that turn
 * the bat into something else. The pictures are drawn in client/src/components/bat/render.ts (`drawFlyer`).
 */
export type BatSkinId = "rooster" | "bat" | "coal" | "emerald" | "sunset" | "aurora" | "squirrel" | "dragon";

export interface BatSkinDef {
  id: BatSkinId;
  name: string;
  nameEn: string;
  /** fireflies */
  price: number;
  kind: "color" | "combo" | "creature" | "base";
  desc: string;
}

export const BAT_SKINS: BatSkinDef[] = [
  // 2026-12-04 (owner): the main hero is now a goofy rooster; the bat is a free skin everyone owns
  { id: "rooster", name: "Петльо", nameEn: "Petlyo", price: 0, kind: "base", desc: "Шантав петел, който се е научил да лети (горе-долу)" },
  { id: "bat", name: "Шмирко", nameEn: "Shmirko", price: 0, kind: "base", desc: "Лилавото прилепче" },
  { id: "coal", name: "Кюмюр", nameEn: "Kyumyur", price: 60, kind: "color", desc: "Черен като въглен, с жарави очи" },
  { id: "emerald", name: "Зелка", nameEn: "Zelka", price: 60, kind: "color", desc: "Целият в смарагдово зелено" },
  { id: "sunset", name: "Shiny", nameEn: "Shiny", price: 150, kind: "combo", desc: "Златно телце, крила от розово към виолетово" },
  { id: "aurora", name: "TOoShiny", nameEn: "TOoShiny", price: 150, kind: "combo", desc: "Нощно синьо с крила от тюркоаз към лилаво, които светят" },
  { id: "squirrel", name: "ЧипИдеО", nameEn: "ChipIdeO", price: 350, kind: "creature", desc: "Летяща катерица: пухкава, с опашка, която планира на кожените си крила" },
  { id: "dragon", name: "Спаска", nameEn: "Spaska", price: 600, kind: "creature", desc: "Малък дракон с рога, шипове по гърба и кожени крила — и пуфка искри, като маха" },
];

export const BAT_SKIN_IDS = BAT_SKINS.map((s) => s.id);
export const batSkinOf = (id: unknown): BatSkinDef | undefined => BAT_SKINS.find((s) => s.id === id);

export interface BatWalletDTO {
  /** fireflies to spend */
  fireflies: number;
  /** every firefly ever caught */
  total: number;
  owned: BatSkinId[];
  skin: BatSkinId;
}
