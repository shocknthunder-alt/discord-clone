/**
 * 🦇 Шмирколет skins (2026-12-03): bought with the fireflies collected in flights (a wallet per person, kept
 * on the server in AppConfig `bat:<userId>`). Two single-colour bats, two two-colour bats and two that turn
 * the bat into something else. The pictures are drawn in client/src/components/bat/render.ts (`drawFlyer`).
 */
export type BatSkinId = "bat" | "ruby" | "emerald" | "sunset" | "aurora" | "squirrel" | "dragon";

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
  { id: "bat", name: "Шмирко", nameEn: "Shmirko", price: 0, kind: "base", desc: "Лилавото прилепче" },
  { id: "ruby", name: "Рубинко", nameEn: "Ruby", price: 60, kind: "color", desc: "Целият в рубинено червено" },
  { id: "emerald", name: "Смарагдко", nameEn: "Emerald", price: 60, kind: "color", desc: "Целият в смарагдово зелено" },
  { id: "sunset", name: "Залез", nameEn: "Sunset", price: 150, kind: "combo", desc: "Златно телце, крила от розово към виолетово" },
  { id: "aurora", name: "Северно сияние", nameEn: "Aurora", price: 150, kind: "combo", desc: "Нощно синьо с крила от тюркоаз към лилаво, които светят" },
  { id: "squirrel", name: "Летяща катерица", nameEn: "Flying squirrel", price: 350, kind: "creature", desc: "Пухкава катерица с опашка, която планира на кожените си крила" },
  { id: "dragon", name: "Змейче", nameEn: "Little dragon", price: 600, kind: "creature", desc: "Малко змейче с рогца и опашка — и пуфка искри, като маха" },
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
