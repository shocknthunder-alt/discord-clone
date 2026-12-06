import type { SurvHeroId, SurvMapId } from "./survivors.js";

/*
 * 🧟 Шмиркленд — 🎒 gear (2026-11-27) and ☠️ difficulty levels.
 * Items drop in a game (the client only reports how many and how rare), the SERVER rolls them and keeps them in
 * SurvivorProfile.extra.items; each hero wears 3 (weapon = only that hero's, armour + amulet = anyone's).
 * Difficulty 0..10 per map: winning a map's mission at difficulty d opens d+1 there.
 */

/** where a hero wears things (armor = the chest); two ring fingers (2026-11-27: 10 slots, was 3) */
export type SurvGearSlot = "weapon" | "helmet" | "shoulders" | "armor" | "gloves" | "pants" | "boots" | "amulet" | "ring1" | "ring2";
export const SURV_GEAR_SLOTS: SurvGearSlot[] = ["weapon", "helmet", "shoulders", "armor", "gloves", "pants", "boots", "amulet", "ring1", "ring2"];
/** what kind of thing an item is ("ring" fits either ring slot) */
export type SurvItemKind = Exclude<SurvGearSlot, "ring1" | "ring2"> | "ring";
export const slotKind = (slot: SurvGearSlot): SurvItemKind => (slot === "ring1" || slot === "ring2" ? "ring" : slot);

export type SurvGearStat =
  | "might"
  | "maxHp"
  | "armor"
  | "regen"
  | "cooldown"
  | "area"
  | "speed"
  | "magnet"
  | "luck"
  | "crit"
  /** (2026-12-06, owner) +% critical damage: replaced "magnet" on items + talents (the pets pick things up now) */
  | "critDmg"
  | "xp"
  | "greed"
  | "skillDmg"
  | "skillCd"
  | "heroWeapon"
  | "amount"
  // ✦ unique powers (legendary items only, one each)
  | "uDashBolt"
  | "uKillNova"
  | "uLastStand"
  | "uFireSteps"
  | "uBurnAura"
  | "uCritHeal"
  | "uFullHp"
  | "uThorns"
  | "uGoldKill"
  // ✧ mythic powers (mythic items only)
  | "mPhoenix"
  | "mStorm"
  | "mLeech"
  | "mChrono"
  | "mCritBoom"
  | "mVolley"
  // ★ talent keystones (2026-12-02, talents only)
  | "tBoss"
  | "tFirst"
  | "tCrit"
  | "tLowHp"
  | "tSkillHeal"
  | "tSkillShield"
  | "tSkillRush"
  | "tRevive"
  | "tDashNova"
  | "tKillHeal"
  // 🟢 how many pieces of the hero's own set are worn (2026-12-06; only survGearStats writes it)
  | "setN";
/** the unique powers a legendary item can carry */
export const SURV_UNIQUE_POWERS: SurvGearStat[] = ["uDashBolt", "uKillNova", "uLastStand", "uFireSteps", "uBurnAura", "uCritHeal", "uFullHp", "uThorns", "uGoldKill"];
export const isUniquePower = (k: string) => (k.startsWith("u") || k.startsWith("m")) && k.length > 2 && k[1] === k[1]!.toUpperCase();
/** ✧ the very strong powers of mythic items */
// (2026-12-02, owner) every mythic power now fires once every 15 s and isn't too strong; mLeech / mVolley are no longer rolled
// (old items keep them: a small heal / a short shield every 15 s)
export const SURV_MYTHIC_POWERS: SurvGearStat[] = ["mPhoenix", "mStorm", "mChrono", "mCritBoom"];
/** seconds between two goes of the mythic powers */
export const SURV_MYTHIC_EVERY = 15;
/** legendary ✦ powers do nothing any more (2026-12-02), nor mythic ✧ ones (2026-12-06, owner: mythics = stats only):
 *  dropped from the gear sum and hidden on items */
export const isDeadPower = (k: string) => isUniquePower(k);
export const isMythicPower = (k: string) => k.startsWith("m") && k.length > 2 && k[1] === k[1]!.toUpperCase();
/** ✧ how strong ONE item's mythic power can be; the same power on several items STACKS (2026-12-03, owner:
 *  freeze 2 s on two items = 4 s) — each item is capped on its own, then they add up */
export const SURV_MYTHIC_CAP: Partial<Record<string, number>> = { mPhoenix: 70, mStorm: 70, mCritBoom: 70, mChrono: 2 };
export const survMythicValue = (k: string, v: number) => Math.min(SURV_MYTHIC_CAP[k] ?? v, v);


/** a roll at "common": min..max (percent, except armor / regen / amount); rarer items multiply it */
export const SURV_GEAR_STATS: Record<SurvGearStat, { min: number; max: number; dec?: number }> = {
  might: { min: 3, max: 6 },
  maxHp: { min: 4, max: 8 },
  armor: { min: 1, max: 2 },
  regen: { min: 0.15, max: 0.35, dec: 2 },
  cooldown: { min: 2, max: 4 },
  area: { min: 3, max: 6 },
  speed: { min: 2, max: 4 },
  magnet: { min: 8, max: 15 },
  luck: { min: 3, max: 6 },
  crit: { min: 2, max: 4 },
  critDmg: { min: 8, max: 15 },
  xp: { min: 3, max: 6 },
  greed: { min: 5, max: 10 },
  skillDmg: { min: 8, max: 15 },
  skillCd: { min: 4, max: 8 },
  heroWeapon: { min: 8, max: 15 },
  amount: { min: 1, max: 6 },
  // unique powers: the value is the power's strength (never scaled by rarity — they're legendary already)
  uDashBolt: { min: 3, max: 6 },
  uKillNova: { min: 40, max: 70 },
  uLastStand: { min: 3, max: 5 },
  uFireSteps: { min: 8, max: 14 },
  uBurnAura: { min: 10, max: 18 },
  uCritHeal: { min: 0.3, max: 0.8, dec: 1 },
  uFullHp: { min: 25, max: 45 },
  uThorns: { min: 2, max: 4, dec: 1 },
  uGoldKill: { min: 5, max: 10 },
  // mythic powers
  mPhoenix: { min: 40, max: 60 },
  mStorm: { min: 40, max: 60 },
  // (2026-12-01, owner: too strong) leech = only critical hits, chrono at most 25% (old items are capped in the engine)
  mLeech: { min: 1, max: 2, dec: 1 },
  mChrono: { min: 1.2, max: 1.8, dec: 1 },
  mCritBoom: { min: 40, max: 60 },
  mVolley: { min: 1, max: 1 },
  tBoss: { min: 25, max: 25 },
  tFirst: { min: 30, max: 30 },
  tCrit: { min: 50, max: 50 },
  tLowHp: { min: 40, max: 40 },
  tSkillHeal: { min: 25, max: 25 },
  tSkillShield: { min: 3, max: 3 },
  tSkillRush: { min: 5, max: 5 },
  tRevive: { min: 50, max: 50 },
  tDashNova: { min: 60, max: 60 },
  tKillHeal: { min: 3, max: 3 },
  setN: { min: 0, max: 0 },
};
/** stats an extra roll may pick (amount = legendary only, heroWeapon = weapons only) */
const EXTRA_STATS: SurvGearStat[] = ["might", "maxHp", "armor", "regen", "cooldown", "area", "speed", "critDmg", "luck", "crit", "xp", "greed", "skillDmg", "skillCd"];

/** 0 common, 1 magic, 2 rare, 3 legendary (unique), 4 mythic (2026-12-01) */
export const SURV_RARITY_MUL = [1, 1.4, 1.9, 2.6, 3.4, 2.8];
/** 🟢 5 = a SET piece (2026-12-06): green, bound to one hero, bonuses at 2 / 4 / 6 / 10 worn; half as common as mythic */
export const SURV_RARITY_SET = 5;
export const SURV_SET_TIERS = [2, 4, 6, 10] as const;
export const SURV_RARITY_COUNT = 5;
export const SURV_RARITY_MAX = 4;
/** +projectiles a weapon can roll at a difficulty */
// (2026-12-02) at most +4, and only on weapons
export const SURV_AMOUNT_MAX = 4;
export const survAmountRange = (d: number): [number, number] => (d >= 8 ? [3, 4] : d >= 4 ? [2, 3] : [1, 2]);
/** how much a stat grows with the difficulty the item dropped at: +15% a level (×2.5 at 10) */
export const survDiffStatMul = (d: number) => 1 + 0.15 * Math.max(0, d);

export interface SurvItemBase {
  id: string;
  slot: SurvItemKind;
  /** weapons belong to one hero */
  hero?: SurvHeroId;
  /** always rolled first */
  main: SurvGearStat;
}

export const SURV_ITEM_BASES: SurvItemBase[] = [
  // weapons, two per hero
  { id: "gega", slot: "weapon", hero: "peyo", main: "heroWeapon" },
  { id: "hlopka", slot: "weapon", hero: "peyo", main: "skillDmg" },
  { id: "maratonki", slot: "weapon", hero: "tseko", main: "heroWeapon" },
  { id: "kasket", slot: "weapon", hero: "tseko", main: "speed" },
  { id: "bobina", slot: "weapon", hero: "nikola", main: "heroWeapon" },
  { id: "kreda", slot: "weapon", hero: "nikola", main: "cooldown" },
  { id: "tava", slot: "weapon", hero: "gitsa", main: "heroWeapon" },
  { id: "tochilka", slot: "weapon", hero: "gitsa", main: "skillDmg" },
  { id: "dvuraka", slot: "weapon", hero: "strahil", main: "heroWeapon" },
  { id: "kolan", slot: "weapon", hero: "strahil", main: "might" },
  { id: "venets", slot: "weapon", hero: "vela", main: "heroWeapon" },
  { id: "pesen", slot: "weapon", hero: "vela", main: "skillCd" },
  { id: "kozagaida", slot: "weapon", hero: "gosho", main: "heroWeapon" },
  { id: "maska", slot: "weapon", hero: "gosho", main: "armor" },
  { id: "hidrokrik", slot: "weapon", hero: "mitko", main: "heroWeapon" },
  { id: "klyuch", slot: "weapon", hero: "mitko", main: "might" },
  { id: "hurka", slot: "weapon", hero: "stana", main: "heroWeapon" },
  { id: "bilki", slot: "weapon", hero: "stana", main: "regen" },
  { id: "zlatencherpak", slot: "weapon", hero: "uti", main: "heroWeapon" },
  { id: "satar", slot: "weapon", hero: "uti", main: "maxHp" },
  // armour (anyone)
  { id: "kozhuh", slot: "armor", main: "maxHp" },
  { id: "elek", slot: "armor", main: "armor" },
  { id: "poyas", slot: "armor", main: "speed" },
  { id: "yamurluk", slot: "armor", main: "regen" },
  // amulets (anyone)
  { id: "muska", slot: "amulet", main: "luck" },
  { id: "sinchets", slot: "amulet", main: "crit" },
  { id: "monista", slot: "amulet", main: "greed" },
  { id: "oko", slot: "amulet", main: "xp" },
  { id: "pero", slot: "amulet", main: "might" },
  // (2026-11-27) helmets, shoulders, gloves, trousers, boots, rings — anyone
  { id: "kalpak", slot: "helmet", main: "maxHp" },
  { id: "shlem", slot: "helmet", main: "armor" },
  { id: "kachulka", slot: "helmet", main: "skillCd" },
  { id: "naplechnitsi", slot: "shoulders", main: "armor" },
  { id: "valcha", slot: "shoulders", main: "might" },
  { id: "pelerina", slot: "shoulders", main: "area" },
  { id: "kovashki", slot: "gloves", main: "might" },
  { id: "pleteni", slot: "gloves", main: "crit" },
  { id: "strelets", slot: "gloves", main: "cooldown" },
  { id: "poturi", slot: "pants", main: "maxHp" },
  { id: "benevretsi", slot: "pants", main: "speed" },
  { id: "shalvari", slot: "pants", main: "regen" },
  { id: "botushi", slot: "boots", main: "speed" },
  { id: "bivolski", slot: "boots", main: "armor" },
  { id: "krilati", slot: "boots", main: "critDmg" },
  { id: "srebaren", slot: "ring", main: "might" },
  { id: "venchalen", slot: "ring", main: "luck" },
  { id: "rubin", slot: "ring", main: "crit" },
  { id: "pechat", slot: "ring", main: "cooldown" },
  { id: "zmiya", slot: "ring", main: "skillDmg" },
];
export const survItemBase = (id: string) => SURV_ITEM_BASES.find((b) => b.id === id);

export interface SurvItem {
  /** unique per person */
  id: string;
  /** base id */
  b: string;
  /** rarity 0 common, 1 rare, 2 epic, 3 legendary */
  r: number;
  /** the stats it gives */
  s: [SurvGearStat, number][];
  /** difficulty it dropped at */
  d: number;
  /** 🟢 a set piece: the hero whose set it is (only they can wear it) */
  h?: SurvHeroId;
  /** ⬆️ upgrade level 0..SURV_UP_MAX (2026-12-06, a gold sink): every level = +10% to its stats */
  u?: number;
}

/* ───────────── ⬆️ upgrading items for gold (2026-12-06, owner: somewhere to spend gold) ───────────── */
export const SURV_UP_MAX = 10;
/** stats × this at upgrade level u (+projectiles and the set count never grow) */
export const survUpMul = (u: number | undefined) => 1 + 0.1 * Math.max(0, Math.min(SURV_UP_MAX, u ?? 0));
/** gold for the NEXT level: by rarity × (level+1)² × its difficulty — +10 on a mythic ≈ 1.2 M in all */
export const survUpCost = (it: SurvItem) => Math.round([150, 300, 600, 1200, 2500, 2500][it.r]! * ((it.u ?? 0) + 1) ** 2 * (1 + 0.1 * it.d));
/** the stats an item really gives: upgrade level folded in */
export function survItemStats(it: SurvItem): [SurvGearStat, number][] {
  const m = survUpMul(it.u);
  if (m === 1) return it.s;
  return it.s.map(([k, v]) => [k, k === "amount" || k === "setN" || isUniquePower(k) ? v : Math.round(v * m * 100) / 100]);
}

/** the bag: FREE items only — worn ones don't count (2026-12-06, owner: 10 heroes × 10 slots filled the old 80 with worn gear) */
export const SURV_INV_MAX = 80;
/** the whole list's hard ceiling: the bag + every hero's 10 worn slots */
export const SURV_ITEMS_HARD = SURV_INV_MAX + 10 * 12;
/** ids worn by any hero */
export const survWornIds = (gear: Partial<Record<string, Partial<Record<string, string>>>> | undefined) =>
  new Set(Object.values(gear ?? {}).flatMap((g) => Object.values(g ?? {}) as string[]));
/** ♻️ a full bag makes room by itself: the weakest FREE item goes first (common before magic …, lower difficulty first,
 *  upgraded ⬆️ and set 🟢 pieces last). Returns the kept items and the dust for what went. (2026-12-06, owner) */
export function survTrimBag(items: SurvItem[], gear: Partial<Record<string, Partial<Record<string, string>>>> | undefined, max = SURV_INV_MAX) {
  const worn = survWornIds(gear);
  const kept = [...items];
  let dust = 0;
  let free = kept.filter((i) => !worn.has(i.id)).length;
  const weak = (it: SurvItem) => ((it.u ?? 0) > 0 ? 1e6 : 0) + it.r * 1000 + it.d * 10 + survItemStats(it).length;
  while (free > max) {
    let k = -1;
    kept.forEach((it, i) => {
      if (worn.has(it.id)) return;
      if (k < 0 || weak(it) < weak(kept[k]!)) k = i;
    });
    if (k < 0) break;
    dust += survSalvageDust(kept[k]!);
    kept.splice(k, 1);
    free--;
  }
  return { items: kept, dust };
}
/** how many items sit in the bag (not worn) */
export const survFreeCount = (items: SurvItem[] | undefined, gear: Partial<Record<string, Partial<Record<string, string>>>> | undefined) => {
  const w = survWornIds(gear);
  return (items ?? []).filter((i) => !w.has(i.id)).length;
};
export const SURV_DIFF_MAX = 10;

/** rarity of a drop: harder = rarer things */
export function survRollRarity(rand: () => number, diff: number, luck = 0): number {
  const d = Math.max(0, Math.min(SURV_DIFF_MAX, diff));
  // (2026-11-30) legendary items are about twice as rare, but each carries a unique power
  const myth = 0.08 + 0.07 * d + luck * 0.4;
  const w = [Math.max(15, 60 - 4 * d), 28 + 1.5 * d, 10 + 2 * d + luck * 20, 0.9 + 0.3 * d + luck * 2, myth, myth / 2];
  let x = rand() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < w.length; i++) {
    x -= w[i]!;
    if (x <= 0) return i;
  }
  return 0;
}

function rollStat(rand: () => number, stat: SurvGearStat, rarity: number, diff: number): number {
  const s = SURV_GEAR_STATS[stat];
  // +projectiles: weapons only, by the difficulty it dropped at: 0–3 → 1–2, 4–7 → 3–4, 8+ → 5–6
  if (stat === "amount") return survAmountRange(diff)[0] + (rand() < 0.5 ? 0 : 1);
  if (isUniquePower(stat)) {
    const k = 10 ** (s.dec ?? 0);
    if (stat === "mVolley") return 1;
    return Math.round((s.min + rand() * (s.max - s.min)) * (1 + 0.08 * diff) * k) / k;
  }
  const v = (s.min + rand() * (s.max - s.min)) * SURV_RARITY_MUL[rarity]! * survDiffStatMul(diff);
  const k = 10 ** (s.dec ?? 0);
  return Math.max(stat === "armor" ? 1 : 0, Math.round(v * k) / k);
}

/** a whole item: the base's stat + 0..3 more (by rarity); legendary sometimes +1 projectile */
export function survRollItem(rand: () => number, baseId: string, rarity: number, diff: number, id: string, hero?: SurvHeroId): SurvItem | null {
  const base = survItemBase(baseId);
  if (!base) return null;
  let r = Math.max(0, Math.min(SURV_RARITY_SET, Math.floor(rarity)));
  if (r === SURV_RARITY_SET && !hero && !base.hero) r = 3; // a set piece needs its hero
  const setHero = r === SURV_RARITY_SET ? (base.hero ?? hero) : undefined;
  const s: [SurvGearStat, number][] = [[base.main, rollStat(rand, base.main, r, diff)]];
  const pool = EXTRA_STATS.filter((x) => x !== base.main);
  for (let i = 0; i < (r === SURV_RARITY_SET ? 3 : Math.min(r, 3) + (r === 4 ? 1 : 0)); i++) {
    const k = Math.floor(rand() * pool.length);
    const stat = pool.splice(k, 1)[0]!;
    s.push([stat, rollStat(rand, stat, r, diff)]);
  }
  // 🎯 +projectiles only on weapons (rare 15%, legendary 30%, mythic 50%)
  if (base.slot === "weapon" && r >= 2 && rand() < [0, 0, 0.15, 0.3, 0.5, 0.3][r]!) s.push(["amount", rollStat(rand, "amount", r, diff)]);
  // (2026-12-06, owner) mythic items no longer get a ✧ power — only their stats
  const it: SurvItem = { id, b: base.id, r, s, d: Math.max(0, Math.min(SURV_DIFF_MAX, diff)) };
  if (setHero) it.h = setHero;
  return it;
}

/** what drops: one of the 9 kinds of thing (the weapon = the hero's own) */
const DROP_KINDS: SurvItemKind[] = ["weapon", "helmet", "shoulders", "armor", "gloves", "pants", "boots", "amulet", "ring", "ring"];
export function survRollDrop(rand: () => number, hero: SurvHeroId, rarity: number, diff: number, id: string): SurvItem | null {
  const kind = DROP_KINDS[Math.floor(rand() * DROP_KINDS.length)]!;
  const pool = SURV_ITEM_BASES.filter((b) => b.slot === kind && (!b.hero || b.hero === hero));
  const base = pool[Math.floor(rand() * pool.length)] ?? SURV_ITEM_BASES.find((b) => b.slot === "armor")!;
  return survRollItem(rand, base.id, rarity, diff, id, hero);
}

export const survItemFits = (item: SurvItem, hero: SurvHeroId, slot: SurvGearSlot) => {
  const b = survItemBase(item.b);
  return !!b && b.slot === slotKind(slot) && (!b.hero || b.hero === hero) && (!item.h || item.h === hero);
};
/** 🟢 is it a piece of this hero's set */
export const isSetPiece = (item: SurvItem, hero?: SurvHeroId) => item.r === SURV_RARITY_SET && !!item.h && (!hero || item.h === hero);

/** gold for breaking an item down */
export const survSalvageGold = (item: SurvItem) => Math.round([12, 35, 90, 220, 600, 800][item.r]! * (1 + 0.15 * item.d));

/** the sum of the stats of what a hero wears */
export function survGearStats(items: SurvItem[] | undefined, worn: Partial<Record<SurvGearSlot, string>> | undefined, hero: SurvHeroId): Partial<Record<SurvGearStat, number>> {
  const out: Partial<Record<SurvGearStat, number>> = {};
  const used = new Set<string>();
  for (const slot of SURV_GEAR_SLOTS) {
    const it = items?.find((i) => i.id === worn?.[slot]);
    if (!it || used.has(it.id) || !survItemFits(it, hero, slot)) continue;
    used.add(it.id);
    // +projectiles count from the weapon only (2026-12-01); legendary ✦ powers are gone (2026-12-02)
    for (const [k, v] of survItemStats(it)) if ((k !== "amount" || slot === "weapon") && !isDeadPower(k) && k !== "setN") out[k] = (out[k] ?? 0) + survMythicValue(k, v);
    if (isSetPiece(it, hero)) out.setN = (out.setN ?? 0) + 1;
  }
  if (out.amount) out.amount = Math.min(SURV_AMOUNT_MAX, out.amount);
  return out;
}

export function cleanSurvGearStats(v: unknown): Partial<Record<SurvGearStat, number>> {
  const out: Partial<Record<SurvGearStat, number>> = {};
  if (!v || typeof v !== "object") return out;
  for (const k of Object.keys(SURV_GEAR_STATS) as SurvGearStat[]) {
    const x = (v as Record<string, unknown>)[k];
    // ten items, legendary at difficulty 10 ≈ 15 × 2.6 × 1.6 each
    if (typeof x === "number" && Number.isFinite(x) && x > 0) if (!isDeadPower(k)) out[k] = Math.min(k === "amount" ? SURV_AMOUNT_MAX : k === "setN" ? 10 : isMythicPower(k) ? (SURV_MYTHIC_CAP[k] ?? 100) * 10 : isUniquePower(k) ? 200 : 600, x);
  }
  return out;
}

export function cleanSurvItems(v: unknown): SurvItem[] {
  if (!Array.isArray(v)) return [];
  const out: SurvItem[] = [];
  const seen = new Set<string>();
  for (const x of v) {
    if (!x || typeof x !== "object") continue;
    const it = x as Record<string, unknown>;
    if (typeof it.id !== "string" || seen.has(it.id) || typeof it.b !== "string" || !survItemBase(it.b)) continue;
    let r = typeof it.r === "number" ? Math.max(0, Math.min(SURV_RARITY_SET, Math.floor(it.r))) : 0;
    const h = typeof it.h === "string" && /^[a-z]{2,12}$/.test(it.h) ? (it.h as SurvHeroId) : undefined;
    if (r === SURV_RARITY_SET && !h) r = 3;
    const d = typeof it.d === "number" ? Math.max(0, Math.min(SURV_DIFF_MAX, Math.floor(it.d))) : 0;
    const s = Array.isArray(it.s)
      ? (it.s as unknown[])
          // (2026-12-06) pick-up range left the items: old "magnet" rolls become critical damage
          .map((p) => (Array.isArray(p) && p[0] === "magnet" ? ["critDmg", p[1]] : p))
          .filter((p): p is [SurvGearStat, number] => Array.isArray(p) && typeof p[0] === "string" && p[0] in SURV_GEAR_STATS && typeof p[1] === "number" && Number.isFinite(p[1]))
      : [];
    seen.add(it.id);
    const item: SurvItem = { id: it.id, b: it.b, r, s, d };
    if (r === SURV_RARITY_SET && h) item.h = h;
    if (typeof it.u === "number" && it.u >= 1) item.u = Math.min(SURV_UP_MAX, Math.floor(it.u));
    out.push(item);
    if (out.length >= SURV_ITEMS_HARD) break;
  }
  return out;
}

/* ───────────── ☠️ difficulty ───────────── */

/**
 * The highest difficulty open (0 = only normal). Wins are still stored per map, but since 2026-12-05 (owner) a
 * difficulty opened on ANY map is open on every map — `map` is kept for the callers.
 */
export const survDiffOpen = (diffs: Partial<Record<SurvMapId, number>> | undefined, _map?: SurvMapId) =>
  Math.max(0, Math.min(SURV_DIFF_MAX, Math.floor(Math.max(0, ...Object.values(diffs ?? {}).map((d) => (typeof d === "number" && Number.isFinite(d) ? d : 0))))));
/** gold multiplier of a difficulty */
export const survDiffGold = (d: number) => 1 + 0.25 * d;
/** most items a game may bring home (the server's sanity ceiling) */
/** most items one game may bring home (the rarest are kept first); was bosses×2 + s/150 + 3 until 2026-11-30 —
 *  hordes past level 25 drop far more than that */
/** (2026-11-30: owner asked for a flat 100) */
export const survLootCap = (_bosses: number, _seconds: number, _won: boolean) => 100;

/* ───────────── 👕 what the gear looks like on the hero ───────────── */

/** "kind:base:rarity" of each worn piece, joined by "," (the sprite cache key + what co-op mates see) */
export function survLookKey(items: SurvItem[] | undefined, worn: Partial<Record<SurvGearSlot, string>> | undefined, hero: SurvHeroId): string {
  const out: string[] = [];
  const used = new Set<string>();
  for (const slot of SURV_GEAR_SLOTS) {
    const it = items?.find((i) => i.id === worn?.[slot]);
    if (!it || used.has(it.id) || !survItemFits(it, hero, slot)) continue;
    used.add(it.id);
    out.push(`${slot}:${it.b}:${it.r}`);
  }
  return out.join(",");
}
/** only well-formed looks get through (they end up in a canvas cache key) */
export const cleanSurvLook = (v: unknown): string =>
  typeof v === "string" && v.length <= 400 && /^([a-z0-9]+:[a-z]+:[0-5])?(,[a-z0-9]+:[a-z]+:[0-5])*$/.test(v) ? v : "";

/* ───────────── 🐾 pets (2026-11-27): bought for gold, one goes with you, it fetches things ───────────── */

export type SurvPetId = "svraka" | "kotarak" | "sharo" | "zmeyche";
export const SURV_PETS: { id: SurvPetId; cost: number }[] = [
  { id: "svraka", cost: 1200 },
  { id: "kotarak", cost: 1800 },
  { id: "sharo", cost: 2500 },
  { id: "zmeyche", cost: 6000 },
];
export const isSurvPet = (v: unknown): v is SurvPetId => typeof v === "string" && SURV_PETS.some((p) => p.id === v);

/* ───────────── ♻️ recycling → ✨ dust → ⚒️ crafting (2026-11-27) ───────────── */

/** dust from recycling an item (by rarity, a bit more for harder difficulties) */
// (2026-12-01) twice as much dust
export const survSalvageDust = (item: SurvItem) => Math.round([2, 6, 16, 40, 120, 150][item.r]! * (1 + 0.1 * item.d));
/** crafting: pick a kind of thing, pay dust, get one of a random rarity (better tiers cost more) */
export const SURV_CRAFT: { cost: number; weights: number[] }[] = [
  // (2026-11-30) three times cheaper, (2026-12-01) twice as dear again
  { cost: 16, weights: [56, 33, 10, 1, 0] },
  { cost: 48, weights: [0, 58, 37, 5, 0] },
  { cost: 120, weights: [0, 0, 70, 25, 5] },
  // 🟢 (2026-12-06, owner) the set forge: always a set piece of the chosen hero
  { cost: 400, weights: [0, 0, 0, 0, 0, 1] },
];
/** 🏪 (2026-12-02) the same forging paid with gold (a sink for long-time players): dearer for higher item levels */
export const survCraftGold = (tier: number, diff: number) => Math.round([600, 1800, 5000, 15000][tier]! * (1 + 0.2 * Math.max(0, diff)));
export const SURV_ITEM_KINDS: SurvItemKind[] = ["weapon", "helmet", "shoulders", "armor", "gloves", "pants", "boots", "amulet", "ring"];
export function survRollCraft(rand: () => number, hero: SurvHeroId, kind: SurvItemKind, tier: number, diff: number, id: string): SurvItem | null {
  const t = SURV_CRAFT[tier];
  if (!t) return null;
  const pool = SURV_ITEM_BASES.filter((b) => b.slot === kind && (!b.hero || b.hero === hero));
  const base = pool[Math.floor(rand() * pool.length)];
  if (!base) return null;
  let x = rand() * t.weights.reduce((a, b) => a + b, 0);
  let r = 0;
  for (; r < t.weights.length - 1; r++) {
    x -= t.weights[r]!;
    if (x <= 0) break;
  }
  return survRollItem(rand, base.id, r, diff, id, hero);
}

/* ───────────── 🌳 talents per hero (2026-12-02): hero XP from games → points in a branching tree ───────────── */
// v2 (2026-12-02, owner: "a tree with branches, points lead to stronger points that need investing, own per hero"):
// every hero has its own tree of 17 nodes. A node opens when ONE of the nodes leading to it is full; deeper nodes cost
// more points per rank and give more; each branch ends in a ★ keystone with a special power. The two bridges (X1 / X2)
// join neighbouring branches, so there's more than one way up. Old talents (ids w1..d3) are dropped: points come
// from the hero's level, so nothing is lost — they're simply free again.

export type SurvTalentBranch = "w" | "s" | "d" | "x";
export interface SurvTalentNode {
  id: string;
  branch: SurvTalentBranch;
  /** 1 root, 2, 3 (deeper), 4 = ★ keystone; bridges are tier 2.5 */
  tier: number;
  /** position in the tree picture: x 0..8, y 0..3.4 */
  x: number;
  y: number;
  max: number;
  /** points per rank */
  cost: number;
  stat: SurvGearStat;
  per: number;
  /** one of these full opens it (roots: none) */
  req: string[];
}
/** per-rank value of a stat by depth (tier 1 / 2 / 3) */
const TIER_VAL: Partial<Record<SurvGearStat, [number, number, number]>> = {
  might: [4, 5, 8],
  heroWeapon: [8, 10, 16],
  cooldown: [3, 4, 6],
  area: [4, 5, 8],
  skillDmg: [10, 12, 20],
  skillCd: [5, 6, 9],
  maxHp: [5, 6, 10],
  armor: [1, 1, 2],
  regen: [0.3, 0.4, 0.7],
  speed: [3, 4, 6],
  critDmg: [10, 12, 20],
  crit: [3, 4, 6],
  luck: [4, 5, 8],
  xp: [4, 5, 8],
  greed: [6, 8, 12],
};
type S = SurvGearStat;
/** a hero's tree: [W root, W left, W right, W deep, W ★], same for S and D, then the two bridges; a ★ = [stat, value] */
interface TreeSpec {
  w: [S, S, S, S, [S, number]];
  s: [S, S, S, S, [S, number]];
  d: [S, S, S, S, [S, number]];
  x: [S, S];
}
const TREES: Record<SurvHeroId, TreeSpec> = {
  peyo: { w: ["heroWeapon", "might", "cooldown", "area", ["tBoss", 25]], s: ["skillDmg", "skillCd", "area", "skillDmg", ["tSkillHeal", 25]], d: ["maxHp", "armor", "regen", "maxHp", ["tRevive", 50]], x: ["luck", "critDmg"] },
  tseko: { w: ["heroWeapon", "speed", "cooldown", "amount", ["tFirst", 30]], s: ["skillCd", "skillDmg", "speed", "skillCd", ["tSkillRush", 5]], d: ["speed", "armor", "maxHp", "regen", ["tDashNova", 60]], x: ["crit", "critDmg"] },
  nikola: { w: ["heroWeapon", "crit", "area", "crit", ["tCrit", 50]], s: ["skillDmg", "skillCd", "area", "skillDmg", ["tSkillShield", 3]], d: ["maxHp", "xp", "regen", "maxHp", ["tKillHeal", 3]], x: ["cooldown", "luck"] },
  gitsa: { w: ["heroWeapon", "area", "might", "heroWeapon", ["tBoss", 25]], s: ["skillCd", "skillDmg", "regen", "skillCd", ["tSkillHeal", 30]], d: ["regen", "maxHp", "greed", "regen", ["tKillHeal", 4]], x: ["xp", "armor"] },
  strahil: { w: ["might", "heroWeapon", "area", "might", ["tLowHp", 40]], s: ["skillDmg", "skillCd", "maxHp", "skillDmg", ["tSkillShield", 3]], d: ["maxHp", "armor", "regen", "armor", ["tRevive", 60]], x: ["crit", "speed"] },
  vela: { w: ["heroWeapon", "cooldown", "speed", "amount", ["tFirst", 35]], s: ["skillCd", "area", "skillDmg", "skillCd", ["tSkillRush", 6]], d: ["speed", "critDmg", "regen", "maxHp", ["tDashNova", 50]], x: ["luck", "xp"] },
  gosho: { w: ["heroWeapon", "area", "cooldown", "area", ["tBoss", 25]], s: ["skillDmg", "skillCd", "armor", "skillDmg", ["tSkillShield", 4]], d: ["armor", "maxHp", "regen", "armor", ["tKillHeal", 3]], x: ["might", "maxHp"] },
  mitko: { w: ["heroWeapon", "might", "crit", "might", ["tCrit", 60]], s: ["skillDmg", "skillCd", "might", "skillCd", ["tSkillHeal", 30]], d: ["maxHp", "armor", "regen", "maxHp", ["tLowHp", 40]], x: ["speed", "area"] },
  uti: { w: ["heroWeapon", "amount", "area", "heroWeapon", ["tBoss", 25]], s: ["skillDmg", "skillCd", "area", "skillDmg", ["tSkillHeal", 30]], d: ["maxHp", "regen", "armor", "maxHp", ["tKillHeal", 4]], x: ["greed", "might"] },
  stana: { w: ["heroWeapon", "area", "cooldown", "heroWeapon", ["tFirst", 30]], s: ["skillDmg", "skillCd", "area", "skillDmg", ["tSkillHeal", 25]], d: ["regen", "maxHp", "luck", "regen", ["tRevive", 40]], x: ["xp", "greed"] },
};
const treeCache = new Map<SurvHeroId, SurvTalentNode[]>();
export function survTalentTree(hero: SurvHeroId): SurvTalentNode[] {
  const hit = treeCache.get(hero);
  if (hit) return hit;
  const T = TREES[hero] ?? TREES.peyo;
  const out: SurvTalentNode[] = [];
  const cx = { w: 1, s: 4, d: 7 } as const;
  for (const b of ["w", "s", "d"] as const) {
    const [r, l, rt, deep, key] = T[b];
    const B = b.toUpperCase();
    const val = (st: S, tier: number) => TIER_VAL[st]?.[tier - 1] ?? 1;
    out.push({ id: `${B}1`, branch: b, tier: 1, x: cx[b], y: 0, max: 3, cost: 1, stat: r, per: val(r, 1), req: [] });
    out.push({ id: `${B}2`, branch: b, tier: 2, x: cx[b] - 0.75, y: 1, max: 3, cost: 1, stat: l, per: val(l, 2), req: [`${B}1`] });
    out.push({ id: `${B}3`, branch: b, tier: 2, x: cx[b] + 0.75, y: 1, max: 3, cost: 1, stat: rt, per: val(rt, 2), req: [`${B}1`] });
    // a deep "+1 projectile" is one rank, dearer
    const proj = deep === "amount";
    out.push({ id: `${B}4`, branch: b, tier: 3, x: cx[b], y: 2.2, max: proj ? 1 : 2, cost: proj ? 4 : 2, stat: deep, per: proj ? 1 : val(deep, 3), req: [`${B}2`, `${B}3`] });
    out.push({ id: `${B}5`, branch: b, tier: 4, x: cx[b], y: 3.4, max: 1, cost: 3, stat: key[0], per: key[1], req: [`${B}4`] });
  }
  // the bridges between neighbouring branches: reached from either side, they open the other side's deep node
  out.push({ id: "X1", branch: "x", tier: 2.5, x: 2.5, y: 1.7, max: 2, cost: 2, stat: T.x[0], per: TIER_VAL[T.x[0]]?.[1] ?? 1, req: ["W3", "S2"] });
  out.push({ id: "X2", branch: "x", tier: 2.5, x: 5.5, y: 1.7, max: 2, cost: 2, stat: T.x[1], per: TIER_VAL[T.x[1]]?.[1] ?? 1, req: ["S3", "D2"] });
  for (const n of out) {
    if (n.id === "W4" || n.id === "S4") n.req.push("X1");
    if (n.id === "S4" || n.id === "D4") n.req.push("X2");
  }
  treeCache.set(hero, out);
  return out;
}
/** ★ keystone powers (talents only; the engine reads them from the gear stats) */
export const SURV_TALENT_KEYS: SurvGearStat[] = ["tBoss", "tFirst", "tCrit", "tLowHp", "tSkillHeal", "tSkillShield", "tSkillRush", "tRevive", "tDashNova", "tKillHeal"];
export const SURV_HERO_MAX_LVL = 27;
/** hero XP a game gives */
export const survHeroXpOf = (seconds: number, kills: number, bosses: number) => Math.round(Math.min(5000, seconds / 6 + kills / 40 + bosses * 20));
/** XP needed in all for level L: 150·L·(L+1)/2 (level 1 = 150, 5 = 2250, 10 = 8250) */
export const survHeroXpFor = (lvl: number) => (150 * lvl * (lvl + 1)) / 2;
export const survHeroLevel = (xp: number) => Math.min(SURV_HERO_MAX_LVL, Math.floor((Math.sqrt(1 + (8 * Math.max(0, xp)) / 150) - 1) / 2));
/** points spent (deeper nodes cost more per rank) */
export function survTalentSpent(hero: SurvHeroId, t: Record<string, number> | undefined): number {
  let n = 0;
  for (const d of survTalentTree(hero)) n += (t?.[d.id] ?? 0) * d.cost;
  return n;
}
/** is the node open (a root, or one of the nodes leading to it is full) */
export function survTalentOpen(hero: SurvHeroId, t: Record<string, number> | undefined, id: string): boolean {
  const tree = survTalentTree(hero);
  const d = tree.find((x) => x.id === id);
  if (!d) return false;
  if (!d.req.length) return true;
  return d.req.some((r) => {
    const q = tree.find((x) => x.id === r);
    return !!q && (t?.[r] ?? 0) >= q.max;
  });
}
/** can one more rank go in (open, not full, enough free points for its cost) */
export function survTalentCanAdd(hero: SurvHeroId, t: Record<string, number> | undefined, id: string, level: number): boolean {
  const d = survTalentTree(hero).find((x) => x.id === id);
  if (!d || (t?.[id] ?? 0) >= d.max) return false;
  if (survTalentSpent(hero, t) + d.cost > level) return false;
  return survTalentOpen(hero, t, id);
}
export function cleanSurvTalents(hero: SurvHeroId, v: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!v || typeof v !== "object") return out;
  for (const d of survTalentTree(hero)) {
    const x = (v as Record<string, unknown>)[d.id];
    if (typeof x === "number" && x > 0) out[d.id] = Math.min(d.max, Math.floor(x));
  }
  return out;
}
export function survTalentStats(hero: SurvHeroId, t: Record<string, number> | undefined): Partial<Record<SurvGearStat, number>> {
  const out: Partial<Record<SurvGearStat, number>> = {};
  for (const d of survTalentTree(hero)) {
    const r = t?.[d.id] ?? 0;
    if (r > 0) out[d.stat] = Math.round(((out[d.stat] ?? 0) + r * d.per) * 100) / 100;
  }
  return out;
}
export const survTalentResetCost = (level: number) => 300 * Math.max(1, level);
export function survAddStats(a: Partial<Record<SurvGearStat, number>>, b: Partial<Record<SurvGearStat, number>>): Partial<Record<SurvGearStat, number>> {
  const out = { ...a };
  for (const [k, v] of Object.entries(b) as [SurvGearStat, number][]) out[k] = Math.round(((out[k] ?? 0) + v) * 100) / 100;
  return out;
}

/* ───────────── 📜 bestiary (2026-12-02): kills of a kind → more damage against that kind ───────────── */

export const SURV_SLAY_STEPS: [number, number][] = [
  [100, 0.03],
  [1000, 0.06],
  [5000, 0.1],
];
export const survSlayOf = (kills: number) => SURV_SLAY_STEPS.reduce((b, [n, v]) => (kills >= n ? v : b), 0);
export function survSlayMap(kt: Record<string, number> | undefined): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [k, n] of Object.entries(kt ?? {})) {
    const v = survSlayOf(n);
    if (v > 0) out[k] = v;
  }
  return out;
}
export function cleanSurvCounts(v: unknown, max = 1e9): Record<string, number> {
  const out: Record<string, number> = {};
  if (!v || typeof v !== "object") return out;
  for (const [k, x] of Object.entries(v as Record<string, unknown>).slice(0, 80)) if (/^[a-z]{2,16}$/.test(k) && typeof x === "number" && x > 0) out[k] = Math.min(max, Math.floor(x));
  return out;
}

/* ───────────── 🐾 pets grow (2026-12-02): XP from the games they come along to ───────────── */

/** level 1..5: 60 XP → 2, 240 → 3 (its own trick), 540 → 4, 960 → 5 (the trick more often) */
export const survPetLevel = (xp: number) => Math.min(5, 1 + Math.floor(Math.sqrt(Math.max(0, xp) / 60)));
export const survPetXpFor = (lvl: number) => 60 * (lvl - 1) ** 2;
export const survPetXpOf = (seconds: number) => Math.round(Math.min(300, seconds / 10));
