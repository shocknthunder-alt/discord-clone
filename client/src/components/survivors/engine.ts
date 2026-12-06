import type { SurvCurseId, SurvGearStat, SurvHeroId, SurvMapId, SurvMetaKey, SurvRuneId, SurvSkinId } from "@discord-clone/shared";
import { SURV_MYTHIC_EVERY, survRollRarity, survRng } from "@discord-clone/shared";
import {
  AFFIXES,
  GIFTS,
  GIFT_IDS,
  GIFT_MAX,
  GODS,
  GOD_IDS,
  MAPS,
  MISSION_ALTARS,
  MISSION_SECONDS,
  BOSS_SUMMON,
  BOSS_CLONE,
  PET_PICKS,
  hordeOver,
  DIFF_MOVES,
  DIFF_SPELL_NAMES,
  RARITY,
  RELICS,
  WEAPON_ELEMENT,
  type Element,
  TEMPERS,
  TEMPER_IDS,
  COMBOS,
  COMBO_IDS,
  TIER_ROMAN,
  comboTier,
  temperEff,
  temperCap,
  temperCount,
  type TemperId,
  type ComboId,
  RELIC_IDS,
  RELIC_CHANCE,
  RELIC_CHANCE_DARK,
  isRelic,
  type RelicId,
  type GiftId,
  type GodId,
  BOSS_EASY,
  BOSS_HARD,
  BOSS_WAVE_EVERY,
  WAVE_THEMES,
  type TaskKind,
  BOSS_SPELLS,
  BOSS_ULT,
  BOSS_TOTEMS,
  type BossMove,
  ENEMIES,
  ENEMY_IDS,
  BOSS_TIME,
  NIGHT_MOBS,
  HEROES,
  MAX_PASSIVES,
  MAX_WEAPONS,
  MAX_WEAPON_LEVEL,
  PASSIVES,
  PASSIVE_IDS,
  WAVE_BREAK,
  WAVE_SECONDS,
  WEAPONS,
  WEAPON_IDS,
  weaponStats,
  type WStats,
  type AffixId,
  type BlessingId,
  type EnemyId,
  type MapEventId,
  type PassiveId,
  type WeaponId,
} from "./content";

// 🧟 Шмиркленд — the simulation. No DOM: the host's browser steps it (solo or co-op), render.ts draws it.
// The hordes come in WAVES (WAVE_SECONDS of fighting, a short breather); every BOSS_WAVE_EVERY-th wave is a
// boss wave (two bosses from wave 25). Every wave is tougher. Co-op: one world, shared XP, every level-up
// pauses until each player has picked.

/* ───────────── what the renderer sees (the network snapshot decodes into the same shapes) ───────────── */

export interface RPlayer {
  uid: string;
  name: string;
  hero: SurvHeroId;
  /** 👕 the worn gear's look (survLookKey) */
  look?: string;
  /** 🐾 the pet: kind + where it is */
  pet?: { k: string; x: number; y: number; face: number } | null;
  x: number;
  y: number;
  face: number;
  hp: number;
  maxHp: number;
  dead: boolean;
  reviveP: number;
  invulnT: number;
  dashT: number;
  moving: boolean;
  /** garlic aura radius (0 = none) */
  auraR: number;
  auraEvo: boolean;
  /** Стана's herb cloud is on */
  herbs?: boolean;
  /** an active hero skill with a visible effect (Киро's spin) */
  skillT: number;
  hurtT: number;
  skin?: SurvSkinId;
  /** 🧶 Мокош's veil is up (takes the next hit) */
  veil?: boolean;
  /** 🟢 set: pieces worn, Стоян's rage 0..100 + fury s, Митьо's shakes, Киро's drop s + echo (x, y, s left) */
  sv?: SetView;
}
export interface SetView {
  n: number;
  rage: number;
  fury: number;
  stacks: number;
  drop: number;
  ex: number;
  ey: number;
  et: number;
}
/** 🟢 the set's working state (host side) */
export interface SetState {
  t1: number;
  t2: number;
  rage: number;
  rageIdle: number;
  fury: number;
  stacks: number;
  chalk: number;
  stormLeft: number;
  drop: number;
  echo: { x: number; y: number; t: number } | null;
  shards: { x: number; y: number }[];
}
const newSetState = (): SetState => ({ t1: 4, t2: 8, rage: 0, rageIdle: 0, fury: 0, stacks: 0, chalk: 0, stormLeft: 0, drop: 0, echo: null, shards: [] });
export interface REnemy {
  id: number;
  type: EnemyId;
  x: number;
  y: number;
  flash: number;
  elite: boolean;
  frozenT: number;
  face: number;
  /** elite affix index in AFFIXES, -1 = none */
  affix: number;
  /** bosses: a shield up (takes 80% less) / enraged (under half health) */
  shield?: boolean;
  rage?: boolean;
  /** 🐍 poisoned */
  poison?: boolean;
  /** 🦶 height of a jump (Торбалан), 🧹 riding the broom (Баба Кукуруз) — host / solo only */
  z?: number;
  ride?: boolean;
}
export interface RProj {
  id: number;
  kind: number;
  x: number;
  y: number;
  a: number;
  r: number;
}
export interface RGem {
  x: number;
  y: number;
  k: number;
}
export interface RMark {
  kind: number;
  x: number;
  y: number;
  r: number;
  p: number;
}
export interface RView {
  t: number;
  players: RPlayer[];
  enemies: REnemy[];
  projs: RProj[];
  gems: RGem[];
  marks: RMark[];
  /** 💀 boss fights v2: the arena ring, the darkness / poison fog (0..1), the interruptible casts */
  arena?: { x: number; y: number; r: number } | null;
  dark?: number;
  /** 🩸 the blood moon is up */
  blood?: boolean;
  fog?: number;
  casts?: { x: number; y: number; p: number; i: number }[];
}

/** projectile kinds (small ints: they go over the network) */
export const PK = {
  tsarvul: 0,
  pig: 1,
  boar: 2,
  kob: 3,
  ring: 4,
  banitsa: 5,
  shard: 6,
  bottle: 7,
  fire: 8,
  mart: 9,
  bullet: 10,
  sheep: 11,
  eball: 12,
  ebolt: 13,
  bigTsarvul: 14,
  bigRing: 15,
  bigFire: 16,
  slash: 17,
  bigSlash: 18,
  axe: 19,
  bigAxe: 20,
  note: 21,
  bee: 22,
  cauldron: 23,
  bean: 24,
  jack: 25,
  scarecrow: 26,
  poison: 27,
  tornado: 28,
  batshot: 29,
  rock: 30,
  chalk: 31,
  /** Спаска's skill: one huge banitsa rolling round her on a spiral */
  bigBanitsa: 32,
  /** Митьо's dumbbell: lands, slams, hops on to the next enemy */
  dumbbell: 33,
  /** Митьо's skill: barbells rolling through the crowd */
  barbell: 34,
  /** Крали Марко's mustache, spun round him as two blades */
  mustache: 35,
  /** 🥄 Ути's ladle: thrown at the nearest, spins through everyone */
  ladle: 36,
  /** Ути's skill: the huge pot of pork with sauerkraut walking beside him */
  bigPot: 37,
  /** …and what it sprays: cabbage leaves / chunks of pork */
  cabbage: 38,
  pork: 39,
  /** 🟢 sets: Бай Шмирко's ghost sheepdogs, Гошо's sparks, Стана's plague souls */
  ghostDog: 40,
  spark: 41,
  soul: 42,
} as const;

/** 🔄 Дядо Добри digs for other wares at most this many times a visit */
export const RESTOCK_MAX = 3;
/** the mimic's tongue reach, the pull spell's circle */
const TONGUE = 380;
const PULL_R = 430;
const FINAL_BOSSES_SET = new Set<string>(["velikan", "gorskicar", "blatnamaika", "ledenvelikan", "ognenzmey", "peshtenkral", "morskicar"]);
/** what each boss throws in its barrage */
const BOSS_SHOT: Partial<Record<EnemyId, number>> = {
  lamia: 12,
  zmey: 12,
  hala: 28,
  ispolin: 30,
  velikan: 30,
  mora: 13,
  mimic: 12,
  vampking: 29,
  kralimarko: 30,
  ognenzmey: 12,
  peshtenkral: 30,
  morskicar: 28,
};
/** enemy projectiles that stay where they are and hurt everyone standing in them */
const ZONES = new Set<number>([PK.poison, PK.tornado, PK.mustache]);
/** 💀 boss fights v2: the arena, the interrupt (share of max hp to deal during a cast), the hit cap, the gap
 *  between two spells, when a long fight makes it cast faster */
const ARENA_R = 760;
const INTERRUPT = 0.06;
const BOSS_HIT_CAP = 0.35;
const SPELL_GAP = 1.5;
const TIME_RAGE = 90;
/** a hit from any boss (its name is in the source) */
const BOSS_SRC = new RegExp(
  Object.values(ENEMIES)
    .filter((d) => d.boss)
    .map((d) => d.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("|"),
);
/** how long each spell's danger stays on the ground (at most two at once) */
const HAZ: Record<BossMove, number> = {
  leap: 1.3, firering: 3, meteors: 2.2, shield: 0, summon: 0, nova: 1.4, spiral: 3, blink: 1.2, wall: 5, acid: 2.6,
  barrage: 2, dash3: 4, pull: 2.6, root: 1.2, drain: 0, trail: 4, clones: 0, quake: 2.4, mustache: 4.5, mark: 3.2, share: 3.2,
  broom: 4, jars: 2.6, hoe: 1.8, sack: 2.4, hops: 3.6,
};
/** Крали Марко's mustache: how far the two halves reach, how long it spins up (no harm yet) */
const MUSTACHE_R = 125;
const MUSTACHE_WIND = 0.7;
/** seconds a boss's poison puddle only warns before it starts to hurt */
const POISON_ARM = 1;
/** our things that never hit anything themselves */
const NO_HITS = new Set<number>([PK.cauldron, PK.jack, PK.scarecrow, PK.bigPot, PK.ghostDog, PK.soul]);

/** gem kinds */
/** ⚔️ (2026-12-06) after this wave the heroes' damage grows with each wave: the hordes and bosses outgrew the builds */
// (2026-12-06, owner: start earlier) from wave 10, was 20
export const LATE_FROM = 10;
/** (owner: doubled, then −40%) w15 ×1.45, w20 ×2.1, w30 ×3.9, w40 ×6.4, w50 ×9.6 (bosses take +3.6%/wave more on top) */
export const lateMight = (wave: number) => (wave <= LATE_FROM ? 1 : 1 + 0.072 * (wave - LATE_FROM) + 0.0036 * (wave - LATE_FROM) ** 2);
export const GK = { blue: 0, green: 1, red: 2, coin: 3, food: 4, magnet: 5, chest: 6, bomb: 7, bag: 8, relic: 9, item: 10, cons: 15, set: 16, shake: 17 } as const;
/** 🎒 rarity of an item pickup (GK.item + 0..4, GK.set = the green set piece) */
export const itemGemRarity = (k: number) => (k === GK.set ? 5 : k - GK.item);
/** 🎒 things you carry and use with R (up to 3): v of a GK.cons pickup */
export const CONS = [
  { icon: "💣", name: "Бомба", desc: "голям взрив около теб + зашеметява" },
  { icon: "🧪", name: "Билкова отвара", desc: "+40% живот и 2 с неуязвимост" },
  { icon: "❄️", name: "Ледена шишарка", desc: "замразява враговете наоколо за 3 с (босовете за 1 с)" },
] as const;
export const CONS_MAX = 3;
/** 🎒 an item pickup is k = GK.item + rarity (10..13) */
export const isItemGem = (k: number) => (k >= GK.item && k <= GK.item + 4) || k === GK.set;
/** map marks */
export const MK = { shrine: 0, treasure: 1, hail: 2, charge: 3, leap: 4, nova: 5, acid: 6, portal: 7, tongue: 8, safe: 9, target: 10, share: 11, lane: 12, deal: 13, fire: 14, jar: 15, brine: 16, hoe: 17, broom: 18, merchant: 19, wisp: 20 } as const;
/** 🛒 the merchant every 5th wave: Дядо Добри drives his cart up to you (2026-12-03, owner) */
export const MERCHANT_EVERY = 5;
export const MERCHANT_NAME = "Дядо Добри";
/** Баба Кукуруз: how long her hoe's strip is, how far a broom flight goes */
export const HOE_LEN = 400;
export const BROOM_LEN = 640;

export type { BossMove };

/** effects since the last frame: [code, ...args] (renderer: particles / text; view: sounds) */
export const FX = {
  die: 0, // x y enemyTypeIndex
  dmg: 1, // x y amount crit(0/1)
  bolt: 2, // x0 y0 x1 y1 ...
  boom: 3, // x y r kind (0 banitsa, 1 shard, 2 bomb, 3 fire, 4 hail, 5 dust/slam, 6 poison, 7 blood)
  text: 4, // x y text color
  banner: 5, // text kind(0 event, 1 boss, 2 good, 3 wave)
  hurt: 6, // playerIndex
  level: 7, // level
  chest: 8, // playerIndex texts[]
  pick: 9, // playerIndex gemKind
  skill: 10, // playerIndex
  dash: 11, // playerIndex
  down: 12, // playerIndex
  revive: 13, // playerIndex
  fire: 14, // playerIndex weaponIndex
  bossDie: 15, // x y
  evolve: 16, // playerIndex weaponIndex
  streak: 17, // count
  wave: 18, // wave boss(0/1)
  task: 19, // 1 done / 0 failed, text
  combo: 20, // comboIndex x y r — each weapon combo has its own look
  daynight: 21, // 1 night fell / 0 the day broke (sounds: rooster / howl)
} as const;

/* ───────────── 🌗 day and night (2026-12-03, owner) ───────────── */

/** (2026-12-03, owner: by time, not by waves) one whole day in game seconds: the first half day, the second night */
export const DAY_SECONDS = 240;
/** a game starts in the early morning, not at the very dawn */
const DAY_START = 0.04;
/** where we are in the day at game time t: c 0..1 (0 dawn, 0.25 noon, 0.5 dusk, 0.75 midnight), night = second half,
 *  k = how dark (0..1, smooth), dusk = 0..1 near dawn / dusk (warm light), left = seconds until it turns */
export function dayCycle(t: number) {
  const c = (((Math.max(0, t) / DAY_SECONDS + DAY_START) % 1) + 1) % 1;
  const s = Math.sin(c * Math.PI * 2);
  const x = Math.max(0, Math.min(1, (0.08 - s) / 0.55));
  const left = (c < 0.5 ? 0.5 - c : 1 - c) * DAY_SECONDS;
  return { c, night: c >= 0.5, k: x * x * (3 - 2 * x), dusk: Math.max(0, 1 - Math.abs(s) * 3), left };
}
/** 🌙 night events: one in every night, a second one from the third night on */
export const NIGHT_EVENTS = ["wisps", "wolfnight", "zadushnica", "bloodmoon"] as const;
export type Fx = (number | string | string[])[];

/* ───────────── state ───────────── */

export interface Stats {
  maxHp: number;
  armor: number;
  regen: number;
  might: number;
  area: number;
  cooldown: number;
  amount: number;
  speed: number;
  magnet: number;
  luck: number;
  duration: number;
  projSpeed: number;
  xp: number;
  /** extra damage to bosses / elites (луканка) */
  slayer: number;
  /** extra chance of gold from kills (пита мед) */
  greed: number;
  /** extra critical chance (Перунов знак) */
  crit: number;
}

export interface WState {
  id: WeaponId;
  lvl: number;
  evo: boolean;
  t: number;
  t2: number;
  on: boolean;
}

export interface Player extends RPlayer {
  dirX: number;
  dirY: number;
  dashCd: number;
  dvx: number;
  dvy: number;
  skillCd: number;
  weapons: WState[];
  passives: Partial<Record<PassiveId, number>>;
  st: Stats;
  meta: Partial<Record<SurvMetaKey, number>>;
  revivals: number;
  rerolls: number;
  kills: number;
  buffs: { might: number; speed: number; shield: number; herbs: number; cheers: number };
  lastDash: number;
  lastSkill: number;
  remote: boolean;
  /** a guest's last reported position (the host glides towards it) */
  netX: number;
  netY: number;
  netInit: boolean;
  gone: boolean;
  /** Буря: lightning strikes still to come */
  storm: number;
  stormT: number;
  /** Стадото etc.: waves still to come */
  volley: number;
  volleyT: number;
  /** damage done, by weapon index (-1 = skills etc.) */
  dmgBy: Record<number, number>;
  /** weapons evolved this game */
  evos: number;
  /** ⚡ gods' gifts (level 1..3), worn runes */
  gifts: Partial<Record<GiftId, number>>;
  runes: Partial<Record<SurvRuneId, number>>;
  /** gods whose blessing (3 of their gifts) this player has */
  blessed: Set<GodId>;
  /** gift timers: lightning, sun flare, veil, storm cool-down */
  gT: { strike: number; flare: number; veil: number; storm: number };
  veilN: number;
  /** 🛒 wares bought from Дядо Добри; wine works while wave < wineW */
  wares: Set<WareId>;
  wineW?: number;
  /** Мокош's blessing saved you already */
  saved: boolean;
  /** 💎 boss relics (this game), the dragon's heart used, the bell timer */
  relics: RelicId[];
  heartUsed: boolean;
  /** ★ the talent "get up once" was used */
  talentRevived: boolean;
  bellT: number;
  /** 🔨 temper cards taken; 🔗 combo timers */
  tempers: Partial<Record<TemperId, number>>;
  /** 🔁 weapon swaps bought this game (each one dearer) */
  swaps: number;
  /** 💀 the death recap: damage taken by source, the last hits, what finished you */
  recap: { by: Record<string, number>; last: { s: string; d: number; t: number }[]; killer: string };
  /** ✧ mythic: the phoenix used, the storm timer */
  phoenixUsed: boolean;
  stormMT: number;
  /** 🕸️ rooted by a boss (moves at 30%) */
  rootT: number;
  /** 🎒 in Торбалан's sack (seconds) and whose; 🫙 in sticky pickle brine */
  bagT: number;
  bagE: Enemy | null;
  stickT: number;
  /** ✦ unique-power timers */
  lastStandT: number;
  uniqT: number;
  /** 🐾 what the pet is flying to */
  petTgt: Gem | null;
  petT: number;
  /** 🎒 gear stats; rarities of the items picked up this game */
  gear: Partial<Record<SurvGearStat, number>>;
  loot: number[];
  comboT: { svatba: number; prolet: number; roy: number; krik: number };
  /** ⚖️ deals taken: max hp ×, +might, +damage taken, +weapon speed, speed × */
  deal: { hp: number; might: number; taken: number; cd: number; speed: number };
  /** 🚫 weapons banned from the cards (bought from the merchant) */
  banned: Set<WeaponId>;
  /** 🤝 when the skill was last cast (two players within 2 s = a joint strike) */
  skillAt: number;
  /** 💣🧪❄️ carried things (CONS indexes), the use counter */
  bag: number[];
  lastUse: number;
  /** 📜 +damage against kinds of enemy, 🐾 the pet's level + its trick timer */
  slay: Record<string, number>;
  petLvl: number;
  /** 🟢 set bonuses' state */
  ss: SetState;
  /** 🐾 things fetched since the last "+N" over the pet */
  petGot: number;
  petShowT: number;
  petAbT: number;
}

/** 🎯 the wave's task */
export interface Task {
  kind: TaskKind;
  text: string;
  target: number;
  progress: number;
  /** 0 running, 1 done, -1 failed */
  state: number;
  type?: EnemyId;
}

export interface Enemy extends REnemy {
  /** 🐍 poison: seconds left, damage per second, who did it (player index) */
  poisonT: number;
  poisonD: number;
  poisonBy: number;
  hp: number;
  maxHp: number;
  speed: number;
  dmg: number;
  r: number;
  xp: number;
  kx: number;
  ky: number;
  boss: boolean;
  stunT: number;
  /** 🛡️ stagger resistance from recent stuns / pushes (0..0.85), wears off */
  ccRes: number;
  slowT: number;
  /** ✧ chrono slow: seconds left + how much slower (0..0.25) */
  chronoT: number;
  chronoK: number;
  ai: number;
  ai2: number;
  state: number;
  tx: number;
  ty: number;
  /** swarm bats: fly straight, then vanish */
  life: number;
  /** ⚖️ the boss of a "Залог" deal */
  bet?: boolean;
  /** 💧 wet (seconds), ⏱ no new reaction before this runs out */
  wetT?: number;
  reactT?: number;
  vx: number;
  vy: number;
  dead: boolean;
  /** treasure guards / pots don't despawn */
  stay: boolean;
  /** bosses: the extra-move timer, the shield, the move being wound up */
  exT: number;
  /** ☠️ difficulty mechanics: the escort timer, flags (1 = the 50% shield used, 2 = came back once), trail timer */
  mechT: number;
  mechF: number;
  trailT: number;
  shieldT: number;
  moves: BossMove[];
  pending: { move: BossMove; t: number; x: number; y: number } | null;
  /** 💀 boss fights v2: phase 1..3, invulnerable (phase change), dizzy (takes ×2), seconds in the fight */
  phase: number;
  invT: number;
  dizzyT: number;
  fightT: number;
  /** the third phase's big move: next one in, the running one */
  ultT: number;
  ult: Ult | null;
  /** when its hazards end (at most 2 at once), and when it last cast */
  hz: number[];
  lastCast: number;
  /** when it last touched a player / when its charge began (a miss = dizzy) */
  hitT: number;
  chargeT0: number;
  /** a totem / a mimic decoy: whose (boss id) */
  totemOf: number;
  decoyOf: number;
  /** co-op moves: the mark on a player / the shared circle */
  coop: { k: "mark" | "share"; t: number; pi: number; x: number; y: number; m: Mark } | null;
  /** 🦶 a jump in the air: from → to, time, landing circle, a big one (spell) */
  jump?: { x0: number; y0: number; x1: number; y1: number; t: number; T: number; r: number; big: boolean } | null;
}

/** a boss's third-phase move: cast (an interruptible bar), then it runs for t seconds */
export interface Ult {
  k: "sweep" | "dark" | "safe" | "decoy" | "rockfall" | "bullethell" | "stampede";
  cast: number;
  castMax: number;
  castDmg: number;
  t: number;
  s: number;
  n: number;
  a: number;
  /** safe circles (x, y, …), the burst timer */
  pts: number[];
  b: number;
}

export interface Proj extends RProj {
  owner: number;
  vx: number;
  vy: number;
  dmg: number;
  pierce: number;
  life: number;
  maxLife: number;
  hits: Map<number, number>;
  hitCd: number;
  enemy: boolean;
  knock: number;
  stun: number;
  slow: number;
  crit: number;
  /** kind-specific: [phase/angle, sx, sy, tx, ty, ...] */
  d: number[];
  weapon: number;
  dead: boolean;
  /** an enemy's shot: whose (the death recap) */
  src?: string;
  /** Крали Марко's mustache halves: the boss they turn round */
  follow?: Enemy;
}

export interface Gem extends RGem {
  v: number;
  mag: boolean;
  sp: number;
}

export interface Mark extends RMark {
  t: number;
  /** hail: seconds till it lands; charge: direction */
  a: number;
  /** (2026-12-02) total time of a direction mark (broom / hoe), the damage it does */
  d?: number;
  dmg?: number;
  /** 🛒 the merchant's cart: where it stops, 0 driving in / 1 standing / 2 driving away */
  tx?: number;
  st?: number;
}

export type Offer =
  | { kind: "weapon"; id: WeaponId; lvl: number }
  | { kind: "passive"; id: PassiveId; lvl: number }
  | { kind: "gift"; id: GiftId; lvl: number }
  | { kind: "temper"; id: TemperId; n: number }
  /** 🔁 a full build: pay gold, one of your weapons becomes another random one (same level, not evolved) */
  | { kind: "swap"; from: WeaponId; id: WeaponId; lvl: number; cost: number }
  | { kind: "gold" }
  | { kind: "heal" }
  /** 🛒 the travelling merchant (party gold of this game): an upgrade, a chest, +1 🎲, ban a weapon from the cards */
  | { kind: "buy"; what: Offer; cost: number }
  | { kind: "chest"; cost: number }
  | { kind: "reroll"; cost: number }
  | { kind: "banish"; id: WeaponId; cost: number }
  /** ⚖️ a crossroads deal */
  | { kind: "deal"; id: DealId }
  /** 🛒 (2026-12-03) Дядо Добри's own wares, and "show me other things" */
  | { kind: "ware"; id: WareId; cost: number }
  | { kind: "restock"; cost: number };

/** 🛒 Дядо Добри's wares: odd, one-of-a-kind things for this game's gold (owner wanted interesting offers) */
export type WareId = "bundle" | "mythbox" | "wine" | "horseshoe" | "beads" | "recipe" | "dice" | "honey" | "rakia" | "cross";
export const WARE_IDS: WareId[] = ["bundle", "mythbox", "wine", "horseshoe", "beads", "recipe", "dice", "honey", "rakia", "cross"];
export const WARE_TEXT: Record<WareId, { icon: string; name: string; desc: string }> = {
  bundle: { icon: "🎁", name: "Вързоп от каруцата", desc: "Истински предмет — поне рядък — за теб. Остава ти и след играта (в 🎒 Снаряжение)." },
  mythbox: { icon: "🗝️", name: "Заключеното ковчеже", desc: "„Не го отварях от младини…“ Уникален предмет за след играта, 20% да е митичен." },
  wine: { icon: "🍷", name: "Мелнишко вино", desc: "+40% щети за следващите 3 вълни." },
  horseshoe: { icon: "🍀", name: "Подкова за късмет", desc: "До края на играта: +25% късмет и +40% обхват на прибиране." },
  beads: { icon: "🧿", name: "Синьо мънисто", desc: "Пази от уроки: следващите 4 удара по теб не те нараняват." },
  recipe: { icon: "📜", name: "Тайната рецепта", desc: "Оръжие на ниво 8 еволюира веднага — без нужната пасивка." },
  dice: { icon: "🎲", name: "Заровете на дядото", desc: "Хвърли: 50% всички оръжия +1 ниво, 50% губиш половината си живот." },
  honey: { icon: "🍯", name: "Буркан планински мед", desc: "Пълен живот и +15% максимален живот до края на играта." },
  rakia: { icon: "🥃", name: "Ракия за кураж", desc: "Умението (Q/E) е готово веднага и се зарежда 20% по-бързо до края." },
  cross: { icon: "✝️", name: "Сребърен кръст", desc: "+40% щети срещу босове и елитни врагове до края на играта." },
};

/** ⚖️ crossroads deals: a price + a reward */
export type DealId = "blood" | "bossbet" | "trade" | "glass" | "greed" | "haste";
export const DEAL_IDS: DealId[] = ["blood", "bossbet", "trade", "glass", "greed", "haste"];
export const offerCost = (o: Offer) => ("cost" in o ? o.cost : 0);

export interface Input {
  mx: number;
  my: number;
  /** counters: each press adds 1 */
  dash: number;
  skill: number;
  /** R: use the first thing in the bag */
  use?: number;
}

export interface PlayerSetup {
  uid: string;
  name: string;
  hero: SurvHeroId;
  skin?: SurvSkinId;
  meta: Partial<Record<SurvMetaKey, number>>;
  remote: boolean;
  /** (2026-11-27+) worn runes */
  runes?: Partial<Record<SurvRuneId, number>>;
  /** (2026-11-27+) 🎒 summed stats of the gear the hero wears */
  gear?: Partial<Record<SurvGearStat, number>>;
  look?: string;
  /** 🐾 the pet that comes along */
  pet?: string | null;
  /** (2026-12-02+) 📜 bestiary: +damage against these kinds, 🐾 the pet's level 1..5 */
  slay?: Record<string, number>;
  petLvl?: number;
}

export interface WorldOpts {
  /** ☠️ difficulty 0..10 */
  diff?: number;
  map?: SurvMapId;
  /** 🎯 the mission: 5 sanctuaries → call the giant → win */
  mission?: boolean;
  /** 💀 boss rush: every wave is a boss wave */
  rush?: boolean;
  /** 📅 the weekly challenge: the same random numbers for everyone */
  seed?: number;
}

/** what the HUD shows of a mission */
export interface MissionView {
  left: number;
  total: number;
  /** 0 sanctuaries, 1 the portal is open, 2 the giant is out, 3 won */
  phase: number;
  /** seconds before the giant comes by itself */
  tLeft: number;
}

/* ───────────── constants ───────────── */

const PLAYER_R = 14;
/** the heroes' walking speed (2026-12-04, owner: +5%, was 170) — guests move themselves with the same number */
export const BASE_SPEED = 178.5;
/** picking up gems from this far (× the magnet stat) */
const BASE_MAGNET = 140;
const SPAWN_R = 770;
const DESPAWN_R = 1350;
const MAX_ENEMIES = 460;
const MAX_GEMS = 260;
/** the pig bounces inside this box around its owner (about one screen) */
const BOX_W = 520;
const BOX_H = 320;
/** kill streaks that give a bonus */
const STREAKS = [50, 100, 250, 500, 1000, 2000, 5000];

/** hero index for the skill effect over the network */
export const HEROES_ORDER = Object.keys(HEROES) as SurvHeroId[];

const dist2 = (ax: number, ay: number, bx: number, by: number) => (ax - bx) * (ax - bx) + (ay - by) * (ay - by);
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const pickOne = <T,>(xs: readonly T[]): T => xs[Math.floor(Math.random() * xs.length)]!;
const angDiff = (a: number, b: number) => {
  let d = (a - b) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return Math.abs(d);
};

/** XP needed for the next level (fast early, so the build comes together quickly). */
export function xpFor(level: number, players: number): number {
  // (2026-11-27) steeper: ~level 15 by wave 7 instead of 28
  const base = 1.5 * (6 + level * 10 + level * level * 0.6);
  return Math.round(base * (1 + 0.45 * (players - 1)));
}

/** (2026-12-03, owner) the bosses only start coming from this wave on — missions; (2026-12-04) endless too */
export const BOSS_FROM = 4;
export const MISSION_BOSS_FROM = BOSS_FROM;
export const isBossWave = (wave: number) => wave >= BOSS_FROM && wave % BOSS_WAVE_EVERY === 0;
/** a boss wave in this kind of game (endless / mission: the same since 2026-12-04; boss rush = World.bw) */
export const isBossWaveIn = (wave: number, _mission?: boolean) => isBossWave(wave);

/* ───────────── spatial grid ───────────── */

const CELL = 64;
class Grid {
  private cells = new Map<number, Enemy[]>();
  private key = (cx: number, cy: number) => ((cx + 32768) << 16) | ((cy + 32768) & 0xffff);
  build(list: Enemy[]) {
    this.cells.clear();
    for (const e of list) {
      if (e.dead) continue;
      const k = this.key(Math.floor(e.x / CELL), Math.floor(e.y / CELL));
      const c = this.cells.get(k);
      if (c) c.push(e);
      else this.cells.set(k, [e]);
    }
  }
  each(x: number, y: number, r: number, fn: (e: Enemy) => void | boolean) {
    const x0 = Math.floor((x - r) / CELL);
    const x1 = Math.floor((x + r) / CELL);
    const y0 = Math.floor((y - r) / CELL);
    const y1 = Math.floor((y + r) / CELL);
    for (let cx = x0; cx <= x1; cx++) {
      for (let cy = y0; cy <= y1; cy++) {
        const c = this.cells.get(this.key(cx, cy));
        if (!c) continue;
        for (const e of c) if (!e.dead && fn(e) === false) return;
      }
    }
  }
}

/* ───────────── the world ───────────── */

export class World {
  t = 0;
  players: Player[] = [];
  enemies: Enemy[] = [];
  projs: Proj[] = [];
  gems: Gem[] = [];
  marks: Mark[] = [];
  fx: Fx[] = [];

  level = 1;
  xp = 0;
  xpNext: number;
  kills = 0;
  gold = 0;
  bosses = 0;
  over = false;

  /** level-up: cards are out (solo: the game waits; co-op: it goes on, the ones picking are shielded) */
  choosing = false;
  /** solo pauses for the cards, co-op doesn't */
  pauseOnLevel = true;
  pendingLevels = 0;
  offers = new Map<string, Offer[]>();
  picked = new Set<string>();
  /** +1 every time new cards are dealt */
  round = 0;
  /** what the open cards are: a level-up, 🛒 the merchant, ⚖️ a crossroads deal */
  roundKind: "level" | "shop" | "deal" = "level";
  private specials: ("shop" | "deal")[] = [];
  /** ⚖️ "Залог": the next boss has double hp and gives everyone a mythic item; "Алчност": hordes +15% hp each */
  bossBet = 0;
  dealHp = 1;
  /** 🤝 joint strikes: cool-down */
  private jointCd = 0;
  private lastDeal = -9;
  /** 🛒 +1 on every purchase (the view re-shows the merchant's cards) */
  shopVer = 0;
  /** 📜 kills by kind (for the bestiary) */
  killsBy: Record<string, number> = {};

  /** the current wave (1..), seconds into it, and the breather before the next one */
  wave = 0;
  waveT = 0;
  breakT = 1.5;
  /** enemies this wave still has to send */
  waveLeft = 0;
  waveTotal = 0;
  waveBosses: Enemy[] = [];
  private waveMix: EnemyId[] = [];
  /** 🌙 night creatures added to the wave's mix at dusk (taken out again at dawn) */
  private nightMix: EnemyId[] = [];
  /** 🌙 when this night's events start (game time), how many nights have fallen */
  private nightEvAt: number[] = [];
  nights = 0;
  /** 🩸 Кървава луна: seconds left (enemies faster, XP gems doubled) */
  bloodMoonT = 0;
  private waveElites = 0;
  /** chests from elites this wave */
  private eliteChests = 0;
  private waveEvent = false;

  /** kills in a row (2.5 s without one ends it) */
  streak = 0;
  bestStreak = 0;
  private streakT = 0;

  boss: Enemy | null = null;
  /** 💀 the boss arena (a ring of stones you can't leave while a boss lives), the darkness / poison fog of an ult */
  arena: { x: number; y: number; r: number } | null = null;
  darkT = 0;
  fogT = 0;
  /** the bosses' interruptible casts, for the bars over their heads */
  get casts(): { x: number; y: number; p: number; i: number }[] {
    const out: { x: number; y: number; p: number; i: number }[] = [];
    for (const e of this.enemies) {
      const u = e.ult;
      if (!e.boss || e.dead || !u || u.cast <= 0) continue;
      out.push({ x: e.x, y: e.y - ENEMIES[e.type].r - 52, p: 1 - u.cast / u.castMax, i: Math.min(1, u.castDmg / (e.maxHp * INTERRUPT)) });
    }
    return out;
  }
  get dark() {
    return Math.min(1, this.darkT * 2);
  }
  get blood() {
    return this.bloodMoonT > 0;
  }
  get fog() {
    return Math.min(1, this.fogT * 2);
  }
  /** 🎯 this wave's task, and how many were done */
  task: Task | null = null;
  tasksDone = 0;
  /** kinds of bosses beaten this game */
  bossTypes = new Set<EnemyId>();
  /** the theme of the wave */
  theme = "";
  private lastThemes: number[] = [];
  private bossQueue: EnemyId[] = [];
  /** 🌗 is it night now (for the rooster / the howl) */
  nightNow = false;
  private bossCycle = 0;
  /** ☠️ Стана's plague: where poisoned enemies fell inside her cloud (they burst next frame) */
  private plague: { x: number; y: number }[] = [];
  /** ☠️ difficulty 0..10 */
  readonly diff: number = 0;
  private sinceHit = 0;
  /** Вела's dance: frozen enemies take double damage while this runs */
  private shatterT = 0;
  event: { id: MapEventId; t: number } | null = null;
  blessing: { id: BlessingId; t: number } | null = null;
  /** 🗺️ the map, 🎯 the mission */
  readonly map: SurvMapId;
  readonly mission: boolean;
  /** wave bosses that came so far (the first ones are a bit weaker) */
  private bossesMet = 0;
  missionPhase = 0;
  altarsLeft = 0;
  finalBoss: Enemy | null = null;
  won = false;
  private winT = 0;
  /** level-up rounds that deal only gods' gifts (a sanctuary fell) */
  private giftRounds = 0;
  private giftRound = false;

  private nextId = 1;
  private spawnAcc = 0;
  private nextPot = 10;
  private grid = new Grid();
  private hailT = 0;
  private scarecrows: Proj[] = [];
  readonly curses: Set<SurvCurseId>;

  /** 💀 boss rush; 📅 the seeded random numbers of a weekly game */
  readonly rush: boolean = false;
  private rng: (() => number) | null = null;
  /** a boss wave? (boss rush: all of them) */
  bw(w: number) {
    return this.rush ? w > 0 : isBossWaveIn(w, this.mission);
  }
  /** run f with Math.random = the world's seeded numbers (weekly games) */
  private seeded<T>(f: () => T): T {
    if (!this.rng || Math.random === this.rng) return f();
    const r0 = Math.random;
    Math.random = this.rng;
    try {
      return f();
    } finally {
      Math.random = r0;
    }
  }

  constructor(setup: PlayerSetup[], curses: SurvCurseId[], opts: WorldOpts = {}) {
    this.rush = !!opts.rush;
    const r0 = Math.random;
    if (opts.seed) {
      this.rng = survRng(opts.seed);
      Math.random = this.rng;
    }
    this.curses = new Set(curses);
    this.pauseOnLevel = setup.length <= 1;
    this.map = opts.map && MAPS[opts.map] ? opts.map : "polyana";
    this.mission = !!opts.mission;
    this.diff = Math.max(0, Math.min(10, Math.floor(opts.diff ?? 0)));
    setup.forEach((s, i) => {
      const a = (i / Math.max(1, setup.length)) * Math.PI * 2;
      const p: Player = {
        uid: s.uid,
        name: s.name,
        hero: s.hero,
        x: setup.length > 1 ? Math.cos(a) * 40 : 0,
        y: setup.length > 1 ? Math.sin(a) * 40 : 0,
        face: 1,
        hp: 100,
        maxHp: 100,
        dead: false,
        reviveP: 0,
        invulnT: 1,
        dashT: 0,
        moving: false,
        auraR: 0,
        auraEvo: false,
        skillT: 0,
        hurtT: 0,
        dirX: 1,
        dirY: 0,
        dashCd: 0,
        dvx: 0,
        dvy: 0,
        skillCd: 5,
        weapons: [],
        passives: {},
        st: null as unknown as Stats,
        meta: s.meta,
        revivals: s.meta.revival ?? 0,
        rerolls: (s.meta.reroll ?? 0) + 1,
        kills: 0,
        buffs: { might: 0, speed: 0, shield: 0, herbs: 0, cheers: 0 },
        lastDash: 0,
        lastSkill: 0,
        netX: 0,
        netY: 0,
        netInit: false,
        remote: s.remote,
        gone: false,
        storm: 0,
        stormT: 0,
        volley: 0,
        volleyT: 0,
        dmgBy: {},
        evos: 0,
        skin: s.skin ?? "classic",
        gifts: {},
        runes: s.runes ?? {},
        blessed: new Set(),
        gT: { strike: 2, flare: 3, veil: 0, storm: 0 },
        veilN: 0,
        wares: new Set(),
        saved: false,
        relics: [],
        heartUsed: false,
        talentRevived: false,
        bellT: 6,
        tempers: {},
        deal: { hp: 1, might: 0, taken: 0, cd: 0, speed: 1 },
        banned: new Set(),
        skillAt: -99,
        bag: [],
        lastUse: 0,
        slay: s.slay ?? {},
        petLvl: Math.max(1, Math.min(5, s.petLvl ?? 1)),
        petGot: 0,
        ss: newSetState(),
        petShowT: 0,
        petAbT: 6,
        swaps: 0,
        gear: s.gear ?? {},
        look: s.look ?? "",
        pet: s.pet && PET_PICKS[s.pet] ? { k: s.pet, x: 0, y: 0, face: 1 } : null,
        petTgt: null,
        lastStandT: 0,
        phoenixUsed: false,
        stormMT: 3,
        rootT: 0,
        bagT: 0,
        bagE: null,
        stickT: 0,
        uniqT: 0,
        recap: { by: {}, last: [], killer: "" },
        petT: 0,
        loot: [],
        comboT: { svatba: 4, prolet: 6, roy: 3, krik: 0 },
      };
      p.weapons.push({ id: HEROES[s.hero].weapon, lvl: 1, evo: false, t: 0.5, t2: 0, on: false });
      // god runes: start with one of that god's gifts
      for (const g of GOD_IDS) {
        const lvl = Math.min(GIFT_MAX, p.runes[g as SurvRuneId] ?? 0);
        if (lvl <= 0) continue;
        const own = GIFT_IDS.filter((id) => GIFTS[id].god === g && !p.gifts[id]);
        if (own.length) p.gifts[pickOne(own)] = lvl;
      }
      this.refreshStats(p);
      p.hp = p.maxHp;
      this.players.push(p);
    });
    this.xpNext = xpFor(1, this.players.length);
    if (this.mission) this.placeAltars();
    Math.random = r0;
  }

  get mapDef() {
    return MAPS[this.map];
  }

  /** 🎯 five sanctuaries around the start, far apart */
  private placeAltars() {
    const a0 = Math.random() * Math.PI * 2;
    for (let i = 0; i < MISSION_ALTARS; i++) {
      const a = a0 + (i / MISSION_ALTARS) * Math.PI * 2 + rand(-0.25, 0.25);
      const r = rand(900, 1500) + i * 60;
      const hp = 1100 * this.mapDef.hpMul * (1 + 0.5 * (this.pf - 1));
      const e = this.spawn("altar", Math.cos(a) * r, Math.sin(a) * r, { hp });
      e.stay = true;
    }
    this.altarsLeft = MISSION_ALTARS;
  }

  get missionView(): MissionView | null {
    if (!this.mission) return null;
    return { left: this.altarsLeft, total: MISSION_ALTARS, phase: this.won ? 3 : this.missionPhase, tLeft: Math.max(0, MISSION_SECONDS - this.t) };
  }

  get alive() {
    return this.players.filter((p) => !p.dead && !p.gone);
  }
  private get pf() {
    return this.players.filter((p) => !p.gone).length || 1;
  }
  get minutes() {
    return this.t / 60;
  }

  /* ───────── stats ───────── */

  statsOf(p: Player): Stats {
    const h = HEROES[p.hero].stats;
    const m = p.meta;
    const pv = (id: PassiveId) => p.passives[id] ?? 0;
    const s: Stats = {
      maxHp: 100 * (1 + (h.maxHp ?? 0) + (m.health ?? 0) * 0.1 + (m.gHealth ?? 0) * 0.03 + pv("salata") * 0.15),
      armor: (h.armor ?? 0) + (m.armor ?? 0) + pv("kozhuh"),
      regen: (h.regen ?? 0) + (m.regen ?? 0) * 0.2 + pv("boza") * 0.25,
      might: 1 + (h.might ?? 0) + (m.might ?? 0) * 0.05 + (m.gMight ?? 0) * 0.02 + pv("lyutenitsa") * 0.1,
      area: 1 + (h.area ?? 0) + pv("kiselo") * 0.1,
      cooldown: (h.cooldown ?? 0) + (m.haste ?? 0) * 0.03 + (m.gHaste ?? 0) * 0.01 + pv("kafe") * 0.08,
      amount: pv("brojenitsa"),
      speed: 1 + (h.speed ?? 0) + (m.speed ?? 0) * 0.05 + pv("galoshi") * 0.1,
      magnet: 1 + (h.magnet ?? 0) + pv("rozovo") * 0.3,
      luck: (h.luck ?? 0) + (m.luck ?? 0) * 0.1 + (m.gLuck ?? 0) * 0.03 + pv("detelina") * 0.1,
      duration: 1 + pv("chasovnik") * 0.1,
      projSpeed: 1 + pv("chasovnik") * 0.1,
      xp: 1 + (m.wisdom ?? 0) * 0.05 + (m.gWisdom ?? 0) * 0.02 + pv("sirene") * 0.1,
      // 🎯 the gold shop's "magnet" key is Ловец на босове now (2026-12-06)
      slayer: pv("lukanka") * 0.15 + (m.magnet ?? 0) * 0.08,
      greed: pv("med") * 0.25,
      crit: 0,
    };
    // ᚱ runes
    const r = (id: SurvRuneId) => p.runes?.[id] ?? 0;
    s.might += r("sila") * 0.06;
    s.maxHp *= 1 + r("zhivot") * 0.1;
    s.speed += r("barzina") * 0.04;
    s.cooldown += r("vreme") * 0.04;
    s.luck += r("kasmet") * 0.06;
    s.magnet += r("magnit") * 0.15;
    s.xp += r("opit") * 0.05;
    s.greed += r("zlato") * 0.1;
    // ⚡ gifts
    const g = (id: GiftId) => p.gifts?.[id] ?? 0;
    s.crit += g("perun_crit") * 0.07;
    s.armor += g("veles_skin");
    s.maxHp *= 1 + g("veles_skin") * 0.1;
    s.might += g("veles_fang") * 0.06 + g("dazh_dawn") * 0.07;
    s.speed += g("veles_fang") * 0.05;
    s.regen += g("mokosh_water") * 0.4;
    s.luck += g("mokosh_thread") * 0.08;
    s.greed += g("mokosh_thread") * 0.15;
    s.xp += g("mokosh_harvest") * 0.1;
    s.magnet += g("mokosh_harvest") * 0.15;
    s.area += g("dazh_wheel") * 0.08;
    s.projSpeed += g("dazh_wheel") * 0.08;
    s.slayer += g("dazh_dawn") * 0.1;
    // 🎒 gear (percent numbers, armor / regen / amount flat)
    const gr = (k: SurvGearStat) => p.gear?.[k] ?? 0;
    s.might += gr("might") / 100;
    s.maxHp *= 1 + gr("maxHp") / 100;
    s.armor += gr("armor");
    s.regen += gr("regen");
    s.cooldown += gr("cooldown") / 100;
    s.area += gr("area") / 100;
    s.speed += gr("speed") / 100;
    s.magnet += gr("magnet") / 100;
    s.luck += gr("luck") / 100;
    s.crit += gr("crit") / 100;
    s.xp += gr("xp") / 100;
    s.greed += gr("greed") / 100;
    // +projectiles from gear count up to 2 (it was capped at 1 — two "+1 снаряд" items gave only one)
    // +projectiles: from the weapon only (survGearStats), by the difficulty it dropped at
    s.amount += Math.min(4, gr("amount"));
    // 🔨 tempers
    const te = (id: TemperId) => temperEff(p.tempers?.[id] ?? 0, id) * TEMPERS[id].per;
    s.might += te("might");
    s.maxHp *= 1 + te("hp");
    s.cooldown += te("haste");
    s.crit += te("crit");
    s.area += te("area");
    s.speed += te("speed");
    // 💎 relics
    const rl = (id: RelicId) => p.relics?.includes(id) ?? false;
    if (rl("lamia")) (s.armor += 3), (s.maxHp *= 1.15);
    if (rl("hala")) (s.area += 0.2), (s.speed += 0.1);
    if (rl("wolfking")) s.speed += 0.2;
    if (rl("ispolin")) (s.might += 0.2), (s.maxHp *= 1.1);
    if (rl("kralimarko")) (s.might += 0.15), (s.maxHp *= 1.15), (s.armor += 1);
    if (rl("samqueen")) (s.cooldown += 0.12), (s.regen += 0.5);
    if (rl("ghostking")) s.amount += 1;
    if (rl("bearking")) (s.maxHp *= 1.4), (s.armor += 2);
    if (rl("babakriva")) s.speed += 0.15;
    if (rl("poludnitsa")) (s.might += 0.15), (s.cooldown += 0.08);
    if (rl("goryanin")) (s.maxHp *= 1.25), (s.regen += 1);
    if (rl("noshtnitsa")) (s.luck += 0.2), (s.crit += 0.1);
    if (rl("pesoglavets")) (s.might += 0.12), (s.magnet += 0.3), (s.speed += 0.05);
    if (rl("torbalan")) (s.magnet += 0.5), (s.maxHp *= 1.15), (s.greed += 0.1);
    // 🛒 Дядо Добри's wares
    if ((p.wineW ?? 0) > this.wave) s.might += 0.4;
    if (p.wares?.has("horseshoe")) (s.luck += 0.25), (s.magnet += 0.4);
    // ⚖️ deals
    if (p.deal) {
      s.maxHp *= p.deal.hp;
      s.might += p.deal.might;
      s.cooldown += p.deal.cd;
      s.speed *= p.deal.speed;
    }
    if (this.curses.has("glass")) s.maxHp *= 0.5;
    if (this.curses.has("nomagnet")) s.magnet *= 0.5;
    if (this.curses.has("winter")) s.regen *= 0.5;
    // ⚔️ (2026-12-06, owner: late waves outgrew our damage) battle-hardened: grows with every wave after LATE_FROM
    s.might *= lateMight(this.wave);
    if (p.buffs.might > 0) s.might *= 2;
    if (p.buffs.cheers > 0) {
      s.might *= 1.6;
      s.speed *= 1.3;
    }
    if (p.buffs.speed > 0) s.speed *= 1.4;
    // 🟢 Митьо's set: +15% hp; every shake +5% damage
    if (p.hero === "mitko" && (p.gear.setN ?? 0) >= 2) s.maxHp *= 1.15;
    if (p.hero === "mitko" && p.ss?.stacks) s.might *= 1 + 0.05 * p.ss.stacks;
    // 📏 area can't grow silly: past +50% only 40% of it counts, at most +80%
    if (s.area > 1.5) s.area = Math.min(1.8, 1.5 + (s.area - 1.5) * 0.4);
    s.maxHp = Math.round(s.maxHp);
    return s;
  }

  private refreshStats(p: Player) {
    const before = p.maxHp;
    p.st = this.statsOf(p);
    p.maxHp = p.st.maxHp;
    if (p.maxHp > before && !p.dead) p.hp += p.maxHp - before;
    p.hp = Math.min(p.hp, p.maxHp);
    const g = p.weapons.find((w) => w.id === "chesan");
    p.auraR = g ? 140 * Math.min(2.2, weaponStats("chesan", g.lvl).area * p.st.area) * (g.evo ? 1.4 : 1) : 0;
    p.auraEvo = !!g?.evo;
    if (p.hero === "stana" && this.setOn(p, 2)) p.auraR *= 1.25;
  }

  /* ───────── difficulty (by wave) ───────── */

  private get w() {
    return Math.max(1, this.wave);
  }
  private hpMul() {
    const w = this.w;
    return 1.3 * (1 + w * 0.27 + w * w * 0.019) * (1 + 0.5 * (this.pf - 1)) * (this.curses.has("evileye") ? 1.5 : 1) * this.mapDef.hpMul * this.giftHp() * this.diffHp() * this.hordeHp() * this.bossGrow() * this.bossGrow() * this.dealHp;
  }
  /** 💀 each boss beaten: the hordes +3% hp (+2% damage) — bosses come every 2nd wave (was 5th with +8% / +5%) */
  private bossGrow() {
    return 1 + 0.03 * this.bosses;
  }
  /** 💀 boss fights v2: bosses +30% hp, +5% more a difficulty level */
  private bossHpX() {
    return 1.3 * (1 + 0.05 * this.diff);
  }
  /** a ring of stones round the players while a boss lives */
  private openArena(x?: number, y?: number) {
    const ps = this.alive.length ? this.alive : this.players.filter((p) => !p.gone);
    if (!ps.length) return;
    const cx = x ?? ps.reduce((s, p) => s + p.x, 0) / ps.length;
    const cy = y ?? ps.reduce((s, p) => s + p.y, 0) / ps.length;
    this.arena = { x: cx, y: cy, r: ARENA_R };
    this.fx.push([FX.text, Math.round(cx), Math.round(cy - 120), "🪨 Арената се затваря!", "#ffcf6a"]);
  }
  private stepArena(dt: number) {
    this.darkT = Math.max(0, this.darkT - dt);
    this.fogT = Math.max(0, this.fogT - dt);
    const A = this.arena;
    if (!A) return;
    if (!this.enemies.some((e) => e.boss && !e.dead && e.type !== "altar")) {
      this.arena = null;
      this.darkT = 0;
      this.fogT = 0;
      return;
    }
    const keep = (o: { x: number; y: number }, r: number) => {
      const dx = o.x - A.x;
      const dy = o.y - A.y;
      const d = Math.hypot(dx, dy);
      if (d > A.r - r) {
        o.x = A.x + (dx / d) * (A.r - r);
        o.y = A.y + (dy / d) * (A.r - r);
      }
    };
    for (const p of this.players) if (!p.gone && !p.dead) keep(p, PLAYER_R + 4);
    for (const e of this.enemies) if (e.boss && !e.dead) keep(e, ENEMIES[e.type].r * 0.6);
  }
  /** 🔥 after level 25: +4% hp a level (+2.5% damage, see dmgMul) */
  private hordeHp() {
    return 1 + 0.04 * hordeOver(this.level);
  }
  /** ☠️ difficulty: +30% hp a level */
  private diffHp() {
    return 1 + 0.3 * this.diff;
  }

  /** the gods' gifts make heroes much stronger: the hordes toughen up with them (+5% per gift level, on average per hero) */
  private giftHp() {
    const ps = this.players.filter((p) => !p.gone);
    if (!ps.length) return 1;
    const lv = ps.reduce((s, p) => s + Object.values(p.gifts).reduce((a, b) => a + (b ?? 0), 0), 0) / ps.length;
    // 🎒 strong gear: +0.5% hp per 1% of damage it gives (on average per hero)
    const gear = ps.reduce((s, p) => s + (p.gear.might ?? 0) + (p.gear.heroWeapon ?? 0) * 0.5 + (p.gear.skillDmg ?? 0) * 0.2, 0) / ps.length;
    return (1 + 0.05 * lv) * (1 + 0.005 * gear);
  }
  private dmgMul() {
    return 1.2 * (1 + this.w * 0.13) * this.mapDef.dmgMul * (1 + 0.15 * this.diff) * (1 + 0.025 * hordeOver(this.level)) * (1 + 0.02 * this.bosses);
  }
  private speedMul() {
    return (1.08 + Math.min(0.55, this.w * 0.022)) * (this.curses.has("wolves") ? 1.25 : 1) * (1 + 0.025 * this.diff);
  }

  /* ───────── spawning ───────── */

  private spawnPoint(around?: Player, r = SPAWN_R): [number, number] {
    const p = around ?? pickOne(this.alive.length ? this.alive : this.players);
    const a = Math.random() * Math.PI * 2;
    const rr = r + Math.random() * 60;
    // ahead of a moving player more often
    if (p.moving && Math.random() < 0.4) {
      const ang = Math.atan2(p.dirY, p.dirX) + rand(-0.8, 0.8);
      return [p.x + Math.cos(ang) * rr, p.y + Math.sin(ang) * rr];
    }
    return [p.x + Math.cos(a) * rr, p.y + Math.sin(a) * rr];
  }

  spawn(type: EnemyId, x: number, y: number, opts: { elite?: boolean; boss?: boolean; hp?: number; affix?: number } = {}): Enemy {
    const d = ENEMIES[type];
    const elite = !!opts.elite;
    const affix = elite ? (opts.affix ?? Math.floor(Math.random() * AFFIXES.length)) : -1;
    const hp = opts.hp ?? d.hp * (type === "pot" ? 1 : this.hpMul()) * (elite ? 10 : 1);
    const e: Enemy = {
      id: this.nextId++,
      type,
      x,
      y,
      flash: 0,
      elite,
      frozenT: 0,
      face: 1,
      affix,
      hp,
      maxHp: hp,
      speed: d.speed * this.speedMul() * (elite ? (AFFIXES[affix] === "fast" ? 1.6 : 0.9) : 1) * rand(0.92, 1.08),
      dmg: d.dmg * this.dmgMul() * (elite ? 1.5 : 1),
      r: d.r * (elite ? 1.6 : 1),
      xp: d.xp * (elite ? 10 : 1),
      kx: 0,
      ky: 0,
      boss: !!opts.boss,
      stunT: 0,
      ccRes: 0,
      slowT: 0,
      chronoT: 0,
      chronoK: 0,
      ai: rand(0.5, 2),
      ai2: rand(1, 3),
      state: 0,
      tx: 0,
      ty: 0,
      life: 0,
      vx: 0,
      vy: 0,
      dead: false,
      stay: type === "pot" || type === "altar",
      poisonT: 0,
      poisonD: 0,
      poisonBy: -1,
      exT: 5,
      mechT: 15,
      mechF: 0,
      trailT: 0,
      shieldT: 0,
      moves: [],
      pending: null,
      phase: 1,
      invT: 0,
      dizzyT: 0,
      fightT: 0,
      ultT: 0,
      ult: null,
      hz: [],
      lastCast: -99,
      hitT: -99,
      chargeT0: 0,
      totemOf: -1,
      decoyOf: -1,
      coop: null,
    };
    if (e.boss) {
      // two extra moves, fixed per kind of boss (so you can learn them)
      // its own spells: the first two, + one per difficulty level (1, 2, 3); the giants know all of theirs
      const own = (BOSS_SPELLS[type] ?? [["nova", ""], ["summon", ""]]).map((m) => m[0]);
      const giant = !!FINAL_BOSSES_SET.has(type);
      e.moves = own.slice(0, giant ? 3 + Math.min(2, this.diff) : Math.min(own.length, 2 + this.diff));
      e.mechT = 15;
    }
    this.enemies.push(e);
    return e;
  }

  /** The enemy kinds of a wave: a few of what is already out, the newest more often. */
  private mixFor(wave: number): EnemyId[] {
    const open = (Object.keys(ENEMIES) as EnemyId[]).filter((id) => ENEMIES[id].from <= wave);
    const newest = open.slice(-3);
    const kinds = new Set<EnemyId>();
    kinds.add(pickOne(newest));
    const n = wave < 3 ? 2 : wave < 8 ? 3 : 4;
    while (kinds.size < Math.min(n, open.length)) kinds.add(Math.random() < 0.5 ? pickOne(newest) : pickOne(open));
    return [...kinds];
  }

  private startWave() {
    this.wave++;
    // 🍷 the merchant's wine wears off; ⚔️ past LATE_FROM the battle-hardened damage grows every wave
    for (const p of this.players) if ((p.wineW && p.wineW === this.wave) || this.wave > LATE_FROM) this.refreshStats(p);
    if (this.wave > LATE_FROM) this.fx.push([FX.text, Math.round(this.players[0]?.x ?? 0), Math.round((this.players[0]?.y ?? 0) - 90), `⚔️ Калени в битка: +${Math.round((lateMight(this.wave) - 1) * 100)}% щети`, "#ffb347"]);
    this.waveT = 0;
    const w = this.wave;
    const pf = 1 + 0.6 * (this.pf - 1);
    const horde = this.curses.has("horde") ? 1.5 : 1;
    // a theme not seen in the last few waves
    const open = (id: EnemyId) => ENEMIES[id].from <= w;
    const usable = WAVE_THEMES.map((t, i) => ({ t, i, mobs: t.mobs.filter(open) })).filter((x) => x.mobs.length > 0);
    const fresh = usable.filter((x) => !this.lastThemes.includes(x.i));
    // prefer the newest themes (more of the newly opened mobs)
    const pool = (fresh.length ? fresh : usable).sort((a, b) => Math.max(...b.mobs.map((m) => ENEMIES[m].from)) - Math.max(...a.mobs.map((m) => ENEMIES[m].from)));
    const pick = pool[Math.floor(Math.random() * Math.min(3, pool.length))] ?? usable[0]!;
    this.lastThemes = [pick.i, ...this.lastThemes].slice(0, Math.min(6, usable.length - 1));
    this.theme = pick.t.name;
    this.waveMix = pick.mobs;
    // 🌙 at night the creatures of the night come out too
    this.nightMix = [];
    if (this.nightNow) this.addNightMobs();
    // the map's own monsters come along (and a few waves earlier than elsewhere)
    const fav = this.mapDef.favour.filter((id) => ENEMIES[id].from <= w + 3 && !this.waveMix.includes(id));
    if (fav.length) this.waveMix = [...this.waveMix, pickOne(fav)];
    // every 4th normal wave is a swarm of the small fast ones
    const swarm = w >= 7 && w % 4 === 3;
    if (swarm) {
      this.waveMix = (["rat", "bat", "wolf", "raven", "spider"] as EnemyId[]).filter(open);
      this.theme = "Рояк";
    }
    this.waveTotal = Math.round((40 + w * 14 + w * w * 0.6) * pf * horde * (swarm ? 1.5 : 1) * (this.bw(w) ? 0.6 : 1) * (this.rush ? 0.5 : 1) * 1.2 * (1 + 0.18 * this.diff));
    this.waveLeft = this.waveTotal;
    this.waveElites = w >= 3 ? 1 + Math.floor(w / 4) + Math.floor(this.diff / 2) : this.diff >= 4 ? 1 : 0;
    this.eliteChests = 0;
    this.waveEvent = !this.bw(w) && w >= 2 && Math.random() < 0.45;
    // ⚖️ the crossroads: now and then a dark altar offers a deal (stand in it 2 s)
    if (!this.bw(w) && w >= 3 && w - this.lastDeal >= 3 && Math.random() < 0.3) {
      this.lastDeal = w;
      const p = pickOne(this.alive.length ? this.alive : this.players);
      const a = Math.random() * Math.PI * 2;
      this.marks.push({ kind: MK.deal, x: p.x + Math.cos(a) * 380, y: p.y + Math.sin(a) * 380, r: 70, p: 0, t: 28, a: 0 });
      this.fx.push([FX.banner, "⚖️ Кръстопът — тъмен олтар предлага сделка", 0]);
    }
    this.waveBosses = [];
    this.spawnAcc = 0;
    this.task = null;
    if (this.bw(w)) {
      // (2026-12-02, owner) difficulty 8+: always two bosses at once
      const count = w >= 25 || this.diff >= 8 || (this.rush && w >= 12) ? 2 : 1;
      for (let k = 0; k < count; k++) {
        const type = this.nextBossType();
        const [x, y] = this.spawnPoint(undefined, 600);
        const hp = 1.9 * ENEMIES[type].hp * (1 + 0.13 * w) * this.mapDef.hpMul * this.giftHp() * this.diffHp() * this.hordeHp() * (1 + 0.6 * this.bossCycle) * (1 + 0.7 * (this.pf - 1)) * (this.curses.has("evileye") ? 1.3 : 1) * (count > 1 ? 0.8 : 1);
        // (2026-12-02, owner: with a big build bosses fell in 1–2 s) from wave 7 on bosses grow much faster with the wave
        const late = w > 6 ? 1 + 0.04 * Math.pow(w - 6, 1.6) : 1;
        // (2026-12-03, owner: the first bosses, met with no items yet, were far too tanky) −30% until wave 6, back to full by wave 12
        const early = w <= 6 ? 0.7 : Math.min(1, 0.7 + 0.05 * (w - 6));
        // (2026-12-03, owner) and the first 3 bosses of a game −15% on top, the very first one −10% more
        const met = this.bossesMet++;
        const first = met === 0 ? 0.85 * 0.9 : met < 3 ? 0.85 : 1;
        const bet = this.bossBet > 0 && k === 0 ? 2 : 1;
        const b = this.spawn(type, x, y, { boss: true, hp: hp * this.bossHpX() * late * early * first * bet });
        if (bet > 1) {
          this.bossBet--;
          b.bet = true;
          b.dmg *= 2; // (2026-12-03, owner) double damage too, not only hp
        }
        this.waveBosses.push(b);
        this.boss = b;
      }
      this.openArena();
      const dark = this.bossCycle > 0 ? "Тъмен " : "";
      this.fx.push([FX.banner, `⚠️ Вълна ${w}: ${this.waveBosses.map((b) => dark + ENEMIES[b.type].name).join(" и ")}!`, 1]);
      this.fx.push([FX.wave, w, 1]);
    } else {
      this.fx.push([FX.banner, `${swarm ? "🦇" : "⚔️"} Вълна ${w} — ${this.theme}`, 3]);
      this.fx.push([FX.wave, w, 0]);
      if (w >= 2) this.newTask(w);
    }
  }

  /** the next boss nobody has seen yet this game (easy ones first, each group shuffled) */
  private nextBossType(): EnemyId {
    if (!this.bossQueue.length) {
      const shuffle = (xs: EnemyId[]) => [...xs].sort(() => Math.random() - 0.5);
      // the first queue of a game: easy ones first; a refill = a new "Тъмен" cycle (it used to go by the wave number,
      // so a first boss after wave 2 — missions — came as a "Тъмен" one with +60% hp)
      const firstQueue = this.bossesMet === 0;
      this.bossQueue = firstQueue ? [...shuffle(BOSS_EASY), ...shuffle(BOSS_HARD)] : shuffle([...BOSS_EASY, ...BOSS_HARD]);
      if (!firstQueue) this.bossCycle++;
    }
    // 🌗 day bosses by day, night bosses by night (the first one in the queue that fits; else the first)
    // (2026-12-03, owner: by the clock and at random) the bosses of this time of day are favoured 3:1 over the others
    const now = this.nightNow ? "night" : "day";
    const own = this.bossQueue.map((b, i) => ({ b, i })).filter((x) => BOSS_TIME[x.b] === now);
    const any = this.bossQueue.map((b, i) => ({ b, i })).filter((x) => !BOSS_TIME[x.b]);
    const pool = own.length && (Math.random() < 0.75 || !any.length) ? own : any;
    const i = pool.length ? pickOne(pool).i : 0;
    return this.bossQueue.splice(i, 1)[0]!;
  }

  /* ───────── 🎯 wave tasks ───────── */

  private newTask(w: number) {
    const kinds: TaskKind[] = ["kill", "kill", "nohit", "gems", "pots", "streak", "runner", "fires"];
    if (w >= 3) kinds.push("elite");
    const kind = pickOne(kinds);
    const t: Task = { kind, text: "", target: 1, progress: 0, state: 0 };
    switch (kind) {
      case "kill": {
        const type = pickOne(this.waveMix);
        t.type = type;
        t.target = Math.round((14 + w * 3) * (1 + 0.3 * (this.pf - 1)));
        t.text = `Убий ${t.target} × ${ENEMIES[type].name}`;
        break;
      }
      case "nohit":
        t.target = 12;
        t.text = "12 секунди без да те ударят";
        this.sinceHit = 0;
        break;
      case "gems":
        t.target = 40 + w * 6;
        t.text = `Събери ${t.target} кристала`;
        break;
      case "pots": {
        t.target = 3;
        t.text = "Счупи 3 стомни";
        const p = pickOne(this.alive.length ? this.alive : this.players);
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * Math.PI * 2 + Math.random();
          this.spawn("pot", p.x + Math.cos(a) * rand(220, 420), p.y + Math.sin(a) * rand(220, 420));
        }
        break;
      }
      case "streak":
        t.target = 50 + w * 8;
        t.text = `Серия от ${t.target} убийства`;
        break;
      case "runner": {
        // 🏃 a chest on legs runs away: catch it before it digs itself in
        t.target = 1;
        t.text = "Хвани бягащия сандък!";
        const [x, y] = this.spawnPoint(undefined, 420);
        const e = this.spawn("runchest", x, y, { hp: 60 * this.hpMul() * 0.6 });
        e.life = 0;
        e.ai2 = 22;
        break;
      }
      case "fires": {
        // 🔥 light 3 old fires (stand next to each for 1.5 s)
        t.target = 3;
        t.text = "Запали 3 огнища (застани до всяко)";
        const p = pickOne(this.alive.length ? this.alive : this.players);
        const a0 = Math.random() * Math.PI * 2;
        for (let i = 0; i < 3; i++) {
          const a = a0 + (i / 3) * Math.PI * 2;
          const r = rand(300, 480);
          this.marks.push({ kind: MK.fire, x: p.x + Math.cos(a) * r, y: p.y + Math.sin(a) * r, r: 50, p: 0, t: WAVE_SECONDS + 4, a: 0 });
        }
        break;
      }
      case "elite": {
        t.target = 1;
        t.text = "Повали елита преди края на вълната";
        const [x, y] = this.spawnPoint(undefined, 560);
        const e = this.spawn(pickOne(this.waveMix), x, y, { elite: true });
        t.type = e.type;
        break;
      }
    }
    this.task = t;
  }

  private taskStep(kind: TaskKind, amount = 1, type?: EnemyId) {
    const t = this.task;
    if (!t || t.state !== 0 || t.kind !== kind) return;
    if (kind === "kill" && type !== t.type) return;
    if (kind === "streak") t.progress = Math.max(t.progress, amount);
    else t.progress += amount;
    if (t.progress >= t.target) this.taskDone();
  }

  private taskDone() {
    const t = this.task!;
    t.state = 1;
    t.progress = t.target;
    this.tasksDone++;
    const p = pickOne(this.alive.length ? this.alive : this.players);
    const gold = 10 + this.wave * 2;
    this.gold += gold;
    // the reward: a chest next to you (most tasks) or a heal, and a burst of XP
    if (t.kind === "kill" || t.kind === "pots" || t.kind === "elite") this.gems.push({ x: p.x + rand(-60, 60), y: p.y + rand(-60, 60), k: GK.chest, v: 0, mag: true, sp: 0 });
    else for (const q of this.alive) this.heal(q, q.maxHp * 0.35);
    for (let i = 0; i < 8; i++) this.gems.push({ x: p.x + rand(-90, 90), y: p.y + rand(-90, 90), k: GK.green, v: 3 + this.wave, mag: true, sp: 0 });
    this.fx.push([FX.task, 1, `🎯 Задачата е изпълнена! +${gold} 🪙`]);
  }

  private director(dt: number) {
    // 🌗 the day turns with the clock: a rooster at dawn, a howl at dusk
    const dn = dayCycle(this.t);
    if (dn.night !== this.nightNow) {
      this.nightNow = dn.night;
      this.fx.push([FX.daynight, dn.night ? 1 : 0]);
      this.fx.push([FX.banner, dn.night ? "🌙 Мръкна се — нощните създания излизат" : "🌅 Съмна се! Кукуригу!", 2]);
      if (dn.night) {
        this.nights++;
        this.addNightMobs();
        const half = DAY_SECONDS / 2;
        this.nightEvAt = this.rush ? [] : [this.t + rand(10, 35), ...(this.nights >= 3 ? [this.t + rand(60, half - 25)] : [])];
      } else {
        this.waveMix = this.waveMix.filter((id) => !this.nightMix.includes(id));
        this.nightMix = [];
        this.nightEvAt = [];
      }
    }
    if (this.bloodMoonT > 0) this.bloodMoonT = Math.max(0, this.bloodMoonT - dt);
    if (this.nightEvAt.length && this.t >= this.nightEvAt[0]! && this.breakT <= 0 && !this.choosing) {
      if (!this.event) {
        this.nightEvAt.shift();
        this.startEvent(pickOne([...NIGHT_EVENTS]));
      } else this.nightEvAt[0] = this.t + 5;
    }
    // between waves
    if (this.breakT > 0) {
      this.breakT -= dt;
      if (this.breakT <= 0) this.startWave();
      return;
    }
    this.waveT += dt;
    const w = this.wave;
    const pf = 1 + 0.6 * (this.pf - 1);
    const cap = Math.min(MAX_ENEMIES, (56 + w * 18) * pf * (this.curses.has("horde") ? 1.4 : 1) * (1 + 0.18 * this.diff));
    // most of the wave arrives in the first 70% of it
    const rate = this.waveTotal / (WAVE_SECONDS * 0.7);
    this.spawnAcc += dt * rate;
    let n = 0;
    while (this.spawnAcc >= 1 && this.waveLeft > 0 && this.enemies.length < cap && n < 25) {
      this.spawnAcc -= 1;
      this.waveLeft--;
      n++;
      const [x, y] = this.spawnPoint();
      this.spawn(pickOne(this.waveMix), x, y);
      // they come in little groups
      if (this.waveLeft > 0 && Math.random() < 0.35) {
        this.waveLeft--;
        this.spawn(pickOne(this.waveMix), x + rand(-30, 30), y + rand(-30, 30));
      }
    }
    if (this.spawnAcc > 6) this.spawnAcc = 6;

    // elites in the middle of the wave
    if (this.waveElites > 0 && this.waveT > 10) {
      this.waveElites--;
      const [x, y] = this.spawnPoint();
      this.spawn(pickOne(this.waveMix), x, y, { elite: true });
    }
    if (this.waveEvent && this.waveT > 6 && !this.event) {
      this.waveEvent = false;
      const pool: MapEventId[] = ["shrine", "treasure", "swarm"];
      if (w >= 6) pool.push("kukeri");
      if (w >= 8) pool.push("hail");
      this.startEvent(pickOne(pool));
    }
    // pots to break
    if (this.t >= this.nextPot) {
      this.nextPot = this.t + rand(12, 18);
      if (this.enemies.filter((e) => e.type === "pot").length < 4) {
        const p = pickOne(this.alive.length ? this.alive : this.players);
        const a = Math.random() * Math.PI * 2;
        const r = rand(260, 480);
        this.spawn("pot", p.x + Math.cos(a) * r, p.y + Math.sin(a) * r);
      }
    }

    const bossAlive = this.waveBosses.some((b) => !b.dead);
    this.boss = this.waveBosses.find((b) => !b.dead) ?? null;
    if (this.bw(w)) {
      // a boss wave goes on until the bosses fall (and keeps sending escorts)
      if (bossAlive) {
        if (this.waveLeft <= 0 && this.waveT > WAVE_SECONDS) {
          this.waveLeft = Math.round(10 * pf);
          this.waveT = WAVE_SECONDS * 0.5;
        }
        return;
      }
      if (this.waveT > 3) this.endWave();
    } else if (this.waveT >= WAVE_SECONDS) this.endWave();
    // ⚡ (2026-12-06, owner) the whole wave is out and dead → the next one starts now, no waiting for the clock
    else if (this.waveLeft <= 0 && this.waveElites <= 0 && this.waveT > 5 && !this.enemies.some((e) => !e.dead && !e.stay && e.type !== "pot" && e.type !== "altar" && e.type !== "runchest")) {
      const ps = this.alive.length ? this.alive : this.players;
      this.fx.push([FX.text, Math.round(ps[0]?.x ?? 0), Math.round((ps[0]?.y ?? 0) - 110), "⚡ Вълната е изчистена!", "#9be36b"]);
      this.endWave();
    }
  }

  private endWave() {
    if (this.task && this.task.state === 0) {
      if (this.task.kind === "nohit" && this.task.progress >= this.task.target) this.taskDone();
      else {
        this.task.state = -1;
        this.fx.push([FX.task, 0, "🎯 Задачата не стана…"]);
      }
    }
    this.breakT = this.bw(this.wave) ? WAVE_BREAK + 2 : WAVE_BREAK;
    this.waveLeft = 0;
    // 🧲 (2026-12-06) end of a wave: XP, coins, gold bags and items left on the ground fly to the heroes (not food, chests,
    // relics, bombs, carried things — those you pick up when you want them)
    for (const g of this.gems) if (g.k <= GK.coin || g.k === GK.bag || isItemGem(g.k)) g.mag = true;
    this.boss = null;
    // 🛒 every 5th wave Дядо Добри drives his cart up to the party; the shop opens when he stops
    // (2026-12-03, owner: in missions too — they play missions most)
    if (this.wave % MERCHANT_EVERY === 0) {
      this.breakT += 6;
      const ps = this.alive.length ? this.alive : this.players;
      const cx = ps.reduce((s, p) => s + p.x, 0) / Math.max(1, ps.length);
      const cy = ps.reduce((s, p) => s + p.y, 0) / Math.max(1, ps.length);
      const dir = Math.random() < 0.5 ? 1 : -1;
      this.marks = this.marks.filter((m) => m.kind !== MK.merchant);
      this.marks.push({ kind: MK.merchant, x: cx - dir * 760, y: cy + 150, r: 120, p: 0, t: 60, a: dir, tx: cx - dir * 150, st: 0 });
      this.fx.push([FX.banner, `🛒 ${MERCHANT_NAME} кара каруцата насам…`, 2]);
    }
  }

  /** 🌙 one or two creatures of the night join the wave's mix */
  private addNightMobs() {
    if (this.rush) return;
    const night = NIGHT_MOBS.filter((id) => ENEMIES[id].from <= this.wave && !this.waveMix.includes(id));
    const add = night.length ? [pickOne(night), ...(this.wave >= 10 && night.length > 1 ? [pickOne(night)] : [])] : [];
    this.nightMix = [...new Set([...this.nightMix, ...add])];
    this.waveMix = [...this.waveMix, ...add];
  }

  /** ✨ how many wisps were caught in this night's "Блуждаещи огньове" */
  private wispsGot = 0;

  private startEvent(id: MapEventId) {
    const p = pickOne(this.alive.length ? this.alive : this.players);
    const names: Record<MapEventId, string> = {
      shrine: "🕯️ Оброк",
      treasure: "💰 Заровено имане",
      swarm: "🦇 Ято прилепи",
      kukeri: "👹 Кукерско шествие",
      hail: "🌨️ Градушка",
      wisps: "✨ Блуждаещи огньове!",
      wolfnight: "🌕 Вълча нощ!",
      zadushnica: "🕯️ Задушница",
      bloodmoon: "🩸 Кървава луна!",
    };
    this.fx.push([FX.banner, names[id], 0]);
    if (id === "wisps") {
      this.wispsGot = 0;
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + rand(-0.4, 0.4);
        const r = rand(300, 620);
        this.marks.push({ kind: MK.wisp, x: p.x + Math.cos(a) * r, y: p.y + Math.sin(a) * r, r: 26, p: 0, t: 40, a: Math.random() * 6 });
      }
      this.event = { id, t: 40 };
    } else if (id === "wolfnight") {
      this.fx.push([FX.daynight, 2]);
      const n = Math.round((10 + this.wave * 0.8) * (1 + 0.3 * (this.pf - 1)));
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        this.spawn("wolf", p.x + Math.cos(a) * 560, p.y + Math.sin(a) * 560);
      }
      for (let i = 0; i < (this.wave >= 12 ? 2 : 1); i++) {
        const a = Math.random() * Math.PI * 2;
        this.spawn("werewolf", p.x + Math.cos(a) * 600, p.y + Math.sin(a) * 600, { elite: true });
      }
      this.event = { id, t: 20 };
    } else if (id === "zadushnica") {
      // a slow line of ghosts drifting across the field; each one that falls leaves a candle's worth of XP
      const a = Math.random() * Math.PI * 2;
      const n = Math.round((18 + this.wave * 1.5) * (1 + 0.3 * (this.pf - 1)));
      const sx = p.x - Math.cos(a) * 760;
      const sy = p.y - Math.sin(a) * 760;
      const px = -Math.sin(a);
      const py = Math.cos(a);
      for (let i = 0; i < n; i++) {
        const off = (i / n - 0.5) * 700 + rand(-25, 25);
        const e = this.spawn("ghost", sx + px * off - Math.cos(a) * rand(0, 260), sy + py * off - Math.sin(a) * rand(0, 260), { elite: i % 9 === 4 });
        e.life = 18;
        e.vx = Math.cos(a) * 95;
        e.vy = Math.sin(a) * 95;
      }
      this.event = { id, t: 18 };
    } else if (id === "bloodmoon") {
      this.bloodMoonT = 30;
      this.event = { id, t: 30 };
    } else if (id === "shrine") {
      const a = Math.random() * Math.PI * 2;
      this.marks.push({ kind: MK.shrine, x: p.x + Math.cos(a) * 380, y: p.y + Math.sin(a) * 380, r: 56, p: 0, t: 40, a: 0 });
      this.event = { id, t: 40 };
    } else if (id === "treasure") {
      const a = Math.random() * Math.PI * 2;
      const x = p.x + Math.cos(a) * 850;
      const y = p.y + Math.sin(a) * 850;
      this.marks.push({ kind: MK.treasure, x, y, r: 30, p: 0, t: 80, a: 0 });
      this.gems.push({ x, y, k: GK.chest, v: 0, mag: false, sp: 0 });
      for (let i = 0; i < 3; i++) {
        const e = this.spawn(pickOne(this.waveMix.length ? this.waveMix : ["zombie" as EnemyId]), x + rand(-90, 90), y + rand(-90, 90), { elite: true });
        e.stay = true;
      }
      this.event = { id, t: 80 };
    } else if (id === "swarm") {
      const a = Math.random() * Math.PI * 2;
      const n = Math.round((30 + this.wave * 3) * (1 + 0.4 * (this.pf - 1)));
      const sx = p.x - Math.cos(a) * 780;
      const sy = p.y - Math.sin(a) * 780;
      const px = -Math.sin(a);
      const py = Math.cos(a);
      for (let i = 0; i < n; i++) {
        const off = (i / n - 0.5) * 900 + rand(-30, 30);
        const e = this.spawn("bat", sx + px * off - Math.cos(a) * rand(0, 160), sy + py * off - Math.sin(a) * rand(0, 160));
        e.life = 14;
        e.vx = Math.cos(a) * 200;
        e.vy = Math.sin(a) * 200;
      }
      this.event = { id, t: 12 };
    } else if (id === "kukeri") {
      const n = Math.round((24 + this.wave * 1.5) * (1 + 0.3 * (this.pf - 1)));
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        this.spawn("kuker", p.x + Math.cos(a) * 500, p.y + Math.sin(a) * 500);
      }
      this.event = { id, t: 20 };
    } else {
      this.event = { id, t: 12 };
      this.hailT = 0;
    }
  }

  /* ───────── damage ───────── */

  private hurt(e: Enemy, dmg: number, p: Player | null, kx = 0, ky = 0, knock = 0, critMul = 2, wi = -1) {
    if (e.dead) return;
    let d = dmg;
    let crit = false;
    if (p) {
      if (Math.random() < 0.05 + p.st.luck * 0.4 + p.st.crit) {
        d *= critMul * (1 + ((p.gear.tCrit ?? 0) + (p.gear.critDmg ?? 0)) / 100);
        crit = true;
      }
      if (p.st.slayer && (e.boss || e.elite)) d *= 1 + p.st.slayer;
      // ⚔️ past wave 10 bosses grow faster than the hordes: +3.6% more against them a wave
      if (e.boss && this.wave > LATE_FROM) d *= 1 + 0.036 * (this.wave - LATE_FROM);
      // ★ talent keystones
      const tg = p.gear;
      if (tg.tBoss && (e.boss || e.elite)) d *= 1 + tg.tBoss / 100;
      if (tg.tFirst && e.hp >= e.maxHp * 0.9) d *= 1 + tg.tFirst / 100;
      if (tg.tLowHp && p.hp < p.maxHp * 0.35) d *= 1 + tg.tLowHp / 100;
      // 📜 bestiary: you know this kind well
      const sl = p.slay?.[e.type];
      if (sl) d *= 1 + sl;
      const vp = p.gifts.veles_poison ?? 0;
      if (vp && e.type !== "altar") {
        e.poisonT = 3;
        e.poisonD = Math.max(e.poisonD, (3 + 4 * vp) * p.st.might * (p.blessed.has("veles") ? 2 : 1));
        e.poisonBy = this.players.indexOf(p);
      }
      if (p.relics.includes("chuma") && e.type !== "altar" && e.type !== "pot") {
        e.poisonT = 3;
        e.poisonD = Math.max(e.poisonD, 6 * p.st.might * (1 + this.wave * 0.05));
        e.poisonBy = this.players.indexOf(p);
      }
    }
    if (e.type === "altar" && e.state === 0) {
      // the sanctuary's guards wake up
      e.state = 1;
      const mix = this.waveMix.length ? this.waveMix : (["zombie", "skeleton"] as EnemyId[]);
      for (let i = 0; i < 6 + this.pf * 2; i++) {
        const a = Math.random() * Math.PI * 2;
        this.spawn(pickOne(mix), e.x + Math.cos(a) * rand(80, 160), e.y + Math.sin(a) * rand(80, 160));
      }
      this.spawn(pickOne(mix), e.x + rand(-60, 60), e.y + 90, { elite: true });
      this.fx.push([FX.banner, "🗿 Пазителите на капището се събуждат!", 0]);
    }
    if (e.affix >= 0 && AFFIXES[e.affix] === "armored") d *= 0.5;
    if (e.boss && e.invT > 0) return;
    if (e.dizzyT > 0) d *= 2;
    if (e.shieldT > 0) d *= 0.2;
    if (e.boss && e.ult) {
      const u = e.ult;
      if (u.cast > 0) {
        u.castDmg += d;
        if (u.castDmg >= e.maxHp * INTERRUPT) this.interrupt(e);
      } else if (u.k === "decoy" && u.n === 0) {
        // 📦 found the real one
        u.castDmg += d;
        if (u.castDmg >= e.maxHp * 0.03) this.decoyFound(e);
      }
    }
    if (this.shatterT > 0 && e.frozenT > 0) d *= 2;
    if (p && p.gear.setN) {
      // 🟢 Вела: frozen ones take +50%; Стоян in his fury hits ×3
      if (p.hero === "vela" && e.frozenT > 0 && this.setOn(p, 4)) d *= 1.5;
      if (p.hero === "strahil" && p.ss.fury > 0) d *= 3;
    }
    // 🔥💧⚡☣️ elements: the weapon's element + what the enemy already has = a reaction
    const el = p && wi >= 0 ? WEAPON_ELEMENT[WEAPON_IDS[wi]!] : undefined;
    if (el && p && e.type !== "pot" && e.type !== "altar") d = this.react(e, el, d, p, wi);
    if (p) {
      p.dmgBy[wi] = (p.dmgBy[wi] ?? 0) + Math.min(d, Math.max(0, e.hp));
      if (p.relics.includes("vampking") && e.type !== "pot") this.heal(p, Math.min(2, Math.min(d, Math.max(0, e.hp)) * 0.02));
    }
    e.hp -= d;
    e.flash = 0.12;
    if (knock && (kx || ky) && e.type !== "pot" && e.type !== "altar") {
      const len = Math.hypot(kx, ky) || 1;
      const k = knock * (e.boss ? 0.05 : e.elite ? 0.35 : 1) * this.ccMul(e);
      e.ccRes = Math.min(0.85, e.ccRes + k * 0.0004);
      e.kx += (kx / len) * k;
      e.ky += (ky / len) * k;
    }
    if (d >= 3 || crit) this.fx.push([FX.dmg, Math.round(e.x), Math.round(e.y - e.r), Math.round(d), crit ? 1 : 0]);
    if (p && wi >= 0 && e.type !== "pot") this.comboHit(p, e, d, wi);
    if (e.hp <= 0) this.kill(e, p);
    else if (crit && p && p.gifts.perun_crit && wi !== -3) {
      // Перунов знак: a crit jumps to a neighbour as lightning
      const n = this.nearest(e.x, e.y, 220, new Set([e.id]));
      if (n) {
        this.fx.push([FX.bolt, Math.round(e.x), Math.round(e.y), Math.round(n.x), Math.round(n.y)]);
        this.hurt(n, d * 0.5 * (p.blessed.has("perun") ? 1.5 : 1), p, 0, 0, 0, 1, -3);
      }
    }
  }

  /** 🔗 a combo's own look (the renderer draws it; not too often for the ones that fire on every hit) */
  private comboFx(c: ComboId, x: number, y: number, r: number, chance = 1) {
    if (chance < 1 && Math.random() > chance) return;
    this.fx.push([FX.combo, COMBO_IDS.indexOf(c), Math.round(x), Math.round(y), Math.round(r)]);
  }

  /** 🔗 weapon combos that fire when a weapon hits (their own damage is index -5, so they never chain) */
  private comboHit(p: Player, e: Enemy, d: number, wi: number) {
    const wid = WEAPON_IDS[wi];
    if (!wid) return;
    const t = (c: ComboId) => comboTier(p.weapons, c);
    const grow = 1 + this.wave * 0.05;
    let k = 0;
    if (wid === "tesla" && (k = t("gorburya")) && Math.random() < 0.2 + 0.15 * k) {
      this.addProj(p, PK.fire, e.x, e.y, 0, 0, { dmg: 6 * k * p.st.might * grow, pierce: 999, life: 2, r: 38 * p.st.area, hitCd: 0.4, weapon: -5 });
      this.comboFx("gorburya", e.x, e.y, 38 * p.st.area);
    }
    if (wid === "prase" && (k = t("chesanprase")) && e.type !== "altar") {
      e.poisonT = 3;
      e.poisonD = Math.max(e.poisonD, 10 * k * p.st.might * grow);
      e.poisonBy = this.players.indexOf(p);
      if (!e.boss) e.slowT = Math.max(e.slowT, 1.2);
      this.comboFx("chesanprase", e.x, e.y, 40, 0.3);
    }
    if ((wid === "banitsa" || wid === "kazan") && (k = t("zakuska")) && Math.random() < 0.5) {
      this.explode(p, e.x, e.y, (35 + 30 * k) * p.st.area, d * 0.5, 0, -5);
      this.comboFx("zakuska", e.x, e.y, (35 + 30 * k) * p.st.area);
    }
    if ((wid === "sarp" || wid === "bradva") && (k = t("zhatva")) && !e.boss && !e.elite && e.type !== "altar" && e.hp > 0 && e.hp < e.maxHp * (k === 1 ? 0.15 : 0.25)) {
      p.dmgBy[-5] = (p.dmgBy[-5] ?? 0) + e.hp;
      e.hp = 0;
      this.comboFx("zhatva", e.x, e.y, 50);
    }
    if ((wid === "pishtov" || wid === "tsarvul") && (k = t("haiduti")) && !e.boss && e.type !== "altar") {
      this.stun(e, 0.4 * k);
      const dx = e.x - p.x;
      const dy = e.y - p.y;
      const len = Math.hypot(dx, dy) || 1;
      const kb = (e.elite ? 60 : 200) * k * this.ccMul(e);
      e.kx += (dx / len) * kb;
      e.ky += (dy / len) * kb;
      this.comboFx("haiduti", e.x, e.y - e.r, 16, 0.35);
    }
    if (wid === "krik" && (k = t("gramkrik")) && p.comboT.krik <= 0) {
      p.comboT.krik = 0.4;
      this.comboFx("gramkrik", e.x, e.y, 280);
      const near = this.within(e.x, e.y, 280).filter((q) => q !== e && q.type !== "pot");
      near.sort(() => Math.random() - 0.5);
      for (const q of near.slice(0, k === 1 ? 3 : 5)) {
        this.fx.push([FX.bolt, Math.round(e.x), Math.round(e.y), Math.round(q.x), Math.round(q.y)]);
        this.hurt(q, this.skillDmg(p, 14 * k), p, 0, 0, 0, 2, -5);
      }
    }
    if (wid === "kazan" && (k = t("ognenkazan")) && Math.random() < 0.25 + 0.15 * k) {
      this.explode(p, e.x, e.y, 65 * p.st.area, this.skillDmg(p, 10 * k), 3, -5);
      this.comboFx("ognenkazan", e.x, e.y, 65 * p.st.area);
    }
  }

  /** 🛡️ how much stuns / pushes still work on this enemy: less after each one, less on harder games and later waves */
  private ccMul(e: Enemy) {
    const base = Math.min(0.6, 0.04 * this.diff + 0.006 * this.wave);
    return (1 - base) * (1 - e.ccRes) * (e.elite ? 0.6 : 1);
  }
  /** a stun (shorter the more this enemy was stunned lately) */
  private stun(e: Enemy, t: number) {
    if (t <= 0 || e.dead) return;
    const d = t * this.ccMul(e);
    if (d > e.stunT) e.stunT = d;
    e.ccRes = Math.min(0.85, e.ccRes + t * 0.3);
  }

  /** ⚡ lightning from the sky onto a few enemies near (x, y) */
  private strike(p: Player, x: number, y: number, r: number, n: number, dmg: number) {
    const bless = p.blessed.has("perun");
    const near = this.within(x, y, r).filter((e) => e.type !== "altar" || this.altarsLeft > 0);
    near.sort(() => Math.random() - 0.5);
    for (const e of near.slice(0, n + (bless ? 2 : 0))) {
      this.fx.push([FX.bolt, Math.round(e.x + rand(-30, 30)), Math.round(e.y - 420), Math.round(e.x + rand(-12, 12)), Math.round(e.y - 160), Math.round(e.x), Math.round(e.y)]);
      this.hurt(e, dmg * (bless ? 1.5 : 1), p, 0, 0, 0, 2, -3);
      this.stun(e, 0.25);
    }
  }

  /** the gods' gifts that run by themselves */
  private stepGifts(p: Player, dt: number) {
    const g = p.gifts;
    const T = p.gT;
    const might = p.st.might;
    if (g.perun_strike) {
      T.strike -= dt;
      if (T.strike <= 0) {
        T.strike = 4 - 0.7 * g.perun_strike;
        this.strike(p, p.x, p.y, 450, 1 + g.perun_strike, (25 + 20 * g.perun_strike) * might);
      }
    }
    T.storm = Math.max(0, T.storm - dt);
    if (g.dazh_flare) {
      T.flare -= dt;
      if (T.flare <= 0) {
        T.flare = 6 - g.dazh_flare;
        const r = (110 + 25 * g.dazh_flare) * p.st.area * (p.blessed.has("dazhbog") ? 1.5 : 1);
        this.explode(p, p.x, p.y, r, (20 + 18 * g.dazh_flare) * might, 3, -3);
      }
    }
    if (g.mokosh_veil) {
      const max = p.blessed.has("mokosh") ? 2 : 1;
      if (p.veilN < max) {
        T.veil -= dt * (p.blessed.has("mokosh") ? 2 : 1);
        if (T.veil <= 0) {
          T.veil = 14 - 2 * g.mokosh_veil;
          p.veilN++;
        }
      }
    }
    p.veil = p.veilN > 0;
    this.stepRelics(p, dt);
  }

  /** ✧ mythic powers (2026-12-02): all of them go off together once every 15 s, none too strong.
   *  (Legendary ✦ powers are gone: survGearStats leaves them out.) */
  /* ───────── 🟢 SET ITEMS (2026-12-06, owner): one green set per hero, bonuses at 2 / 4 / 6 / 10 pieces ───────── */

  /** wears at least n pieces of their set (the pieces only fit their own hero) */
  private setOn(p: Player, n: number) {
    return (p.gear.setN ?? 0) >= n;
  }

  /** set bonuses that change the hero's own weapon numbers (on a copy) */
  private setWeapon(p: Player, id: WeaponId, s: WStats): WStats {
    const n = p.gear.setN ?? 0;
    if (n < 2 || id !== HEROES[p.hero].weapon) return s;
    const o = { ...s };
    switch (p.hero) {
      case "peyo":
        o.dmg *= 1.3;
        if (n >= 4) o.amount += 1;
        break;
      case "tseko":
        o.amount += 1;
        break;
      case "nikola":
        o.pierce += 1;
        break;
      case "gitsa":
      case "gosho":
        o.area *= 1.2;
        break;
      case "stana":
        o.area *= 1.25;
        break;
      case "strahil":
        o.dmg *= 1.25;
        // full rage: huge axes; in the fury they fly faster too
        if (n >= 6 && (p.ss.rage >= 100 || p.ss.fury > 0)) {
          o.area *= 1.7;
          o.dmg *= 1.3;
        }
        if (p.ss.fury > 0) o.cd *= 0.6;
        break;
      case "uti":
        o.pierce += 2;
        if (n >= 4) o.amount += 1;
        break;
    }
    return o;
  }

  /** an enemy fell: rage, healing drops, shards, souls */
  private setKill(e: Enemy, p: Player | null) {
    // ☠️ ЧЕРНАТА СМЪРТ: whoever dies of Стана's poison flies on as a green soul
    if (e.poisonT > 0 && e.poisonBy >= 0) {
      const st = this.players[e.poisonBy];
      if (st && !st.dead && st.hero === "stana" && this.setOn(st, 10) && this.projs.filter((q) => q.kind === PK.soul && !q.dead).length < 40) {
        this.addProj(st, PK.soul, e.x, e.y - 10, rand(-60, 60), -120, { dmg: this.skillDmg(st, 35), pierce: 0, life: 3, r: 10, d: [-1, 0] });
      }
    }
    if (!p || !p.gear.setN) return;
    switch (p.hero) {
      case "gitsa":
        // 🥧 a banitsa that heals
        if (this.setOn(p, 4) && Math.random() < 0.04) this.gems.push({ x: e.x, y: e.y, k: GK.food, v: 0, mag: false, sp: 0 });
        break;
      case "mitko":
        // 🥤 a protein shake
        if (this.setOn(p, 4) && Math.random() < 0.035) this.gems.push({ x: e.x, y: e.y, k: GK.shake, v: 0, mag: false, sp: 0 });
        break;
      case "strahil":
        if (p.ss.fury > 0) p.ss.fury = Math.min(20, p.ss.fury + 0.35);
        else if (this.setOn(p, 4)) {
          const was = p.ss.rage;
          p.ss.rage = Math.min(100, p.ss.rage + (e.boss ? 30 : e.elite ? 8 : 2));
          p.ss.rageIdle = 0;
          if (was < 100 && p.ss.rage >= 100) this.fx.push([FX.text, Math.round(p.x), Math.round(p.y - 56), "😡 ЯРОСТ!", "#ff4a3a"]);
        }
        break;
      case "vela":
        // ❄️ ВЕЧНА ЗИМА: frozen ones shatter into ice that freezes the next ones
        if (e.frozenT > 0 && this.setOn(p, 10) && p.ss.shards.length < 40) p.ss.shards.push({ x: e.x, y: e.y });
        break;
    }
  }

  /** set timers: dogs, the bass, the endless banitsa, rage, snow, bells, protein, poison, dishes */
  private stepSets(p: Player, dt: number) {
    const n = p.gear.setN ?? 0;
    const s = p.ss;
    if (n < 4) {
      if (p.sv) p.sv = undefined;
      return;
    }
    const pi = this.players.indexOf(p);
    s.t1 -= dt;
    s.t2 -= dt;
    switch (p.hero) {
      case "peyo":
        // 🐕 Кучетата пазачи
        if (n >= 10 && s.t1 <= 0) {
          s.t1 = 1;
          for (let i = 0; i < 2; i++) {
            if (this.projs.some((q) => !q.dead && q.owner === pi && q.kind === PK.ghostDog && q.d[0] === i)) continue;
            this.addProj(p, PK.ghostDog, p.x + (i ? 50 : -50), p.y + 20, 0, 0, { dmg: 0, pierce: 999, life: 1e9, r: 16, d: [i, 0, 0, 0, 0.5, -1] });
          }
        }
        break;
      case "tseko": {
        // 🔊 a bass pulse every 8 s
        if (s.t1 <= 0) {
          s.t1 = 8;
          const R = 230 * Math.min(1.6, p.st.area);
          this.fx.push([FX.boom, Math.round(p.x), Math.round(p.y), Math.round(R), 8]);
          for (const e of this.within(p.x, p.y, R)) this.hurt(e, this.skillDmg(p, 22), p, e.x - p.x, e.y - p.y, 520);
        }
        // 👥 the echo keeps breaking where he started
        if (s.echo) {
          const ec = s.echo;
          ec.t -= dt;
          const inner = 150 * p.st.area;
          const outer = 300 * p.st.area;
          this.grid.each(ec.x, ec.y, outer, (e) => {
            const d2 = dist2(e.x, e.y, ec.x, ec.y);
            if (d2 > outer * outer) return;
            if (d2 < inner * inner) {
              if (Math.random() < dt * 5) this.hurt(e, this.skillDmg(p, 40), p, e.x - ec.x, e.y - ec.y, 50);
            } else if (!e.boss && e.type !== "altar" && e.type !== "pot") {
              const d = Math.sqrt(d2) || 1;
              e.x += ((ec.x - e.x) / d) * 150 * dt;
              e.y += ((ec.y - e.y) / d) * 150 * dt;
            }
          });
          if (Math.floor(ec.t) !== Math.floor(ec.t + dt)) this.fx.push([FX.boom, Math.round(ec.x), Math.round(ec.y), Math.round(inner * 1.3), 8]);
          if (ec.t <= 0) s.echo = null;
        }
        // 🔊 DROP THE BASS: every 30 s the screen freezes for 3 s, then 8 s of dashes = shockwaves
        if (n >= 10) {
          s.drop = Math.max(0, s.drop - dt);
          if (s.t2 <= 0) {
            s.t2 = 30;
            s.drop = 8;
            this.fx.push([FX.banner, "🔊 DROP THE BASS!", 2]);
            this.fx.push([FX.boom, Math.round(p.x), Math.round(p.y), 900, 8]);
            for (const e of this.onScreen(p)) e.frozenT = Math.max(e.frozenT, e.boss ? 1 : 3);
          }
        }
        break;
      }
      case "nikola":
        if (s.stormLeft > 0) s.stormLeft -= dt;
        break;
      case "gitsa":
        // 🥧 БАБА ЗНАЕ НАЙ-ДОБРЕ: the big banitsa always circles round her
        if (n >= 10 && s.t1 <= 0) {
          s.t1 = 1;
          const own = this.projs.find((q) => !q.dead && q.owner === pi && q.kind === PK.bigBanitsa && q.d[4] === 1);
          if (own) own.dmg = this.skillDmg(p, 55);
          else
            this.addProj(p, PK.bigBanitsa, p.x + 70, p.y, 0, 0, {
              dmg: this.skillDmg(p, 55),
              pierce: 999,
              life: 1e9,
              r: 46 * Math.min(1.6, p.st.area),
              hitCd: 0.35,
              knock: 200,
              stun: 0.3,
              d: [Math.random() * Math.PI * 2, 60, 150 * Math.min(1.5, p.st.area), 560, 1],
            });
        }
        break;
      case "strahil":
        s.rageIdle += dt;
        if (s.fury > 0) {
          s.fury -= dt;
          // 🌪️ ШИ ВА РАЗБИЯ!: the axe whirl round him (the skill's own whirl)
          p.skillT = Math.max(p.skillT, Math.min(1, s.fury));
          if (s.fury <= 0) {
            s.fury = 0;
            this.fx.push([FX.text, Math.round(p.x), Math.round(p.y - 56), "…уф", "#ffb0a0"]);
          }
        } else if (n >= 10 && s.rage >= 100) {
          s.rage = 0;
          s.fury = 8;
          this.fx.push([FX.banner, "🪓 ШИ ВА РАЗБИЯ!", 2]);
          this.fx.push([FX.boom, Math.round(p.x), Math.round(p.y), 260, 7]);
        } else if (s.rageIdle > 4) s.rage = Math.max(0, s.rage - 6 * dt);
        break;
      case "vela":
        if (n >= 10) {
          // ❄️ ВЕЧНА ЗИМА: the snow round her slows everything in it
          const R = 260 * Math.min(1.6, p.st.area);
          this.grid.each(p.x, p.y, R, (e) => {
            if (dist2(e.x, e.y, p.x, p.y) < R * R) e.slowT = Math.max(e.slowT, 0.3);
          });
          for (const b of s.shards.splice(0, 4)) {
            this.explode(p, b.x, b.y, 110 * Math.min(1.5, p.st.area), this.skillDmg(p, 30), 4, -1);
            this.grid.each(b.x, b.y, 130, (e) => {
              if (e.dead || e.type === "pot" || e.type === "altar" || dist2(e.x, e.y, b.x, b.y) > 130 * 130) return;
              e.frozenT = Math.max(e.frozenT, e.boss ? 0.5 : 1.8);
            });
          }
        }
        break;
      case "gosho":
        // 🎆 НОВОГОДИШНА НОЩ: every 10 s the bells ring over the whole screen + fireworks
        if (n >= 10 && s.t2 <= 0) {
          s.t2 = 10;
          const all = this.onScreen(p);
          this.fx.push([FX.text, Math.round(p.x), Math.round(p.y - 60), "🔔 Сурва, сурва година!", "#ffe27a"]);
          this.fx.push([FX.boom, Math.round(p.x), Math.round(p.y), 700, 1]);
          for (const e of all) this.stun(e, e.boss ? 0.5 : 1.5);
          for (const e of [...all].sort(() => Math.random() - 0.5).slice(0, 10)) {
            this.explode(p, e.x, e.y, 90 * Math.min(1.5, p.st.area), this.skillDmg(p, 35), 8, -1);
          }
        }
        break;
      case "mitko":
        // 💪 КАШОН ПРОТЕИН: at 10 shakes he stays pumped
        if (n >= 10 && s.stacks >= 10) p.skillT = Math.max(p.skillT, 0.5);
        break;
      case "stana":
        // ☣️ the poison spreads from one enemy to the next
        if (s.t1 <= 0) {
          s.t1 = 0.5;
          let spread = 0;
          for (const e of this.within(p.x, p.y, 720)) {
            if (spread >= 30) break;
            if (e.poisonT <= 0 || e.poisonBy !== pi) continue;
            this.grid.each(e.x, e.y, 100, (o) => {
              if (spread >= 30 || o === e || o.dead || o.poisonT > 0 || o.type === "pot" || o.type === "altar") return;
              if (dist2(o.x, o.y, e.x, e.y) > 100 * 100) return;
              o.poisonT = 3;
              o.poisonD = Math.max(o.poisonD, e.poisonD * 0.9);
              o.poisonBy = pi;
              spread++;
              return false;
            });
          }
        }
        break;
      case "uti":
        // 🍽️ КУХНЯТА Е ОТВОРЕНА!: every 15 s a dish falls (sometimes all three)
        if (n >= 10 && s.t2 <= 0) {
          s.t2 = 15;
          const all = Math.random() < 0.2;
          const pick = Math.floor(Math.random() * 3);
          const near = this.within(p.x, p.y, 420);
          if (all || pick === 0) {
            const t = near.length ? pickOne(near) : null;
            const x = t ? t.x : p.x + rand(-200, 200);
            const y = t ? t.y : p.y + rand(-200, 200);
            this.fx.push([FX.boom, Math.round(x), Math.round(y), 110, 3]);
            this.fx.push([FX.text, Math.round(x), Math.round(y - 40), "🔥 Скара!", "#ffb14a"]);
            this.addProj(p, PK.fire, x, y, 0, 0, { dmg: this.skillDmg(p, 18), pierce: 999, life: 5, r: 95 * Math.min(1.5, p.st.area), hitCd: 0.4 });
          }
          if (all || pick === 1) {
            for (const q of this.alive) this.heal(q, q.maxHp * 0.2);
            this.fx.push([FX.text, Math.round(p.x), Math.round(p.y - 50), "🍽️ Табла за всички! +20% ❤️", "#7cff8a"]);
          }
          if (all || pick === 2) {
            this.fx.push([FX.text, Math.round(p.x), Math.round(p.y - 90), "🍲 Още един казан!", "#ffe27a"]);
            this.addProj(p, PK.bigPot, p.x, p.y - 80, 0, 0, { dmg: this.skillDmg(p, 22), pierce: 2, life: 5, r: 36, d: [0, Math.random() * Math.PI * 2, 0, 2] });
          }
          if (all) this.fx.push([FX.banner, "👨‍🍳 Пълно меню!", 2]);
        }
        break;
    }
    // what others see (and the HUD)
    const v = p.sv ?? (p.sv = { n, rage: 0, fury: 0, stacks: 0, drop: 0, ex: 0, ey: 0, et: 0 });
    v.n = n;
    v.rage = Math.round(s.rage);
    v.fury = s.fury;
    v.stacks = s.stacks;
    v.drop = s.drop;
    v.ex = s.echo?.x ?? 0;
    v.ey = s.echo?.y ?? 0;
    v.et = s.echo?.t ?? 0;
  }

  /** enemies on (about) the screen round a player */
  private onScreen(p: Player) {
    const out: Enemy[] = [];
    for (const e of this.enemies) {
      if (e.dead || e.type === "pot" || e.type === "altar") continue;
      if (Math.abs(e.x - p.x) < 1000 && Math.abs(e.y - p.y) < 620) out.push(e);
    }
    return out;
  }

  /** ✨ Гошо's sparks: a burst flying out */
  private sparks(p: Player, x: number, y: number, n: number, dmg: number) {
    const a0 = Math.random() * Math.PI * 2;
    for (let i = 0; i < n; i++) {
      const a = a0 + (i / n) * Math.PI * 2;
      const sp = rand(380, 520);
      this.addProj(p, PK.spark, x, y - 10, Math.cos(a) * sp, Math.sin(a) * sp, { dmg, pierce: 1, life: 0.7, r: 9 });
    }
  }

  /** ⚡ Никола's set: lightning on wet enemies ×2 (else ×1) */
  private wetBolt(p: Player, e: Enemy) {
    return p.hero === "nikola" && (e.wetT ?? 0) > 0 && this.setOn(p, 6) ? 2 : 1;
  }

  /** ⚡ every 5th chalk: lightning jumping over 5 enemies (set 6: it soaks them first) */
  private setBolt(p: Player, dmg: number) {
    const hit = new Set<number>();
    let from = { x: p.x, y: p.y - 18 };
    let tgt = this.nearest(p.x, p.y, 620);
    for (let j = 0; j < 5 && tgt; j++) {
      this.fx.push([FX.bolt, Math.round(from.x), Math.round(from.y), Math.round(tgt.x), Math.round(tgt.y)]);
      hit.add(tgt.id);
      if (this.setOn(p, 6)) tgt.wetT = Math.max(tgt.wetT ?? 0, 3);
      this.hurt(tgt, dmg * this.wetBolt(p, tgt), p);
      from = { x: tgt.x, y: tgt.y };
      tgt = this.nearest(from.x, from.y, 260, hit);
    }
  }

  /** 🐕 a ghost sheepdog: d = [index, 0 by him / 1 running at, target x, target y, cool-down, target id] */
  private stepDog(q: Proj, p: Player, dt: number) {
    q.d[4] = q.d[4]! - dt;
    let tgt = q.d[5]! >= 0 ? this.enemies.find((e) => e.id === q.d[5] && !e.dead) : undefined;
    if (q.d[1] === 1 && !tgt) q.d[1] = 0;
    if (q.d[1] === 0 && q.d[4]! <= 0) {
      const used = new Set<number>();
      for (const o of this.projs) if (o !== q && o.kind === PK.ghostDog && !o.dead && o.d[5]! >= 0) used.add(o.d[5]!);
      const t = this.nearest(p.x, p.y, 300, used);
      if (t) {
        tgt = t;
        q.d[1] = 1;
        q.d[5] = t.id;
      }
    }
    let tx: number;
    let ty: number;
    let sp: number;
    if (q.d[1] === 1 && tgt) {
      tx = tgt.x;
      ty = tgt.y;
      sp = 950;
      if (dist2(q.x, q.y, tx, ty) < (tgt.r + 18) ** 2) {
        // 🦷 the bite: hurts + stuns
        this.hurt(tgt, this.skillDmg(p, 40), p, tgt.x - p.x, tgt.y - p.y, 220);
        this.stun(tgt, tgt.boss ? 0.3 : 1);
        this.fx.push([FX.boom, Math.round(tgt.x), Math.round(tgt.y), 34, 5]);
        q.d[1] = 0;
        q.d[5] = -1;
        q.d[4] = 0.55;
      }
    } else {
      tx = p.x + (q.d[0] === 0 ? -56 : 56);
      ty = p.y + 22;
      sp = Math.max(260, Math.hypot(tx - q.x, ty - q.y) * 5);
    }
    const dx = tx - q.x;
    const dy = ty - q.y;
    const d = Math.hypot(dx, dy);
    if (d > 1) {
      const step = Math.min(d, sp * dt);
      q.vx = (dx / d) * sp;
      q.vy = (dy / d) * sp;
      q.x += (dx / d) * step;
      q.y += (dy / d) * step;
      if (Math.abs(dx) > 2) q.a = dx < 0 ? Math.PI : 0;
    } else {
      q.vx = q.vy = 0;
    }
    // too far behind (teleported / a dash): come back at once
    if (dist2(q.x, q.y, p.x, p.y) > 900 * 900) {
      q.x = p.x;
      q.y = p.y;
    }
  }

  /** ☠️ a plague soul: flies to the nearest enemy and bursts (poisoning the ones round it) */
  private stepSoul(q: Proj, p: Player, dt: number) {
    q.a += dt * 6;
    let tgt = q.d[0]! >= 0 ? this.enemies.find((e) => e.id === q.d[0] && !e.dead) : undefined;
    if (!tgt) {
      const t = this.nearest(q.x, q.y, 480);
      tgt = t ?? undefined;
      q.d[0] = t ? t.id : -1;
    }
    if (tgt) {
      const dx = tgt.x - q.x;
      const dy = tgt.y - q.y;
      const d = Math.hypot(dx, dy) || 1;
      q.vx += ((dx / d) * 560 - q.vx) * Math.min(1, dt * 5);
      q.vy += ((dy / d) * 560 - q.vy) * Math.min(1, dt * 5);
      if (d < tgt.r + 16) {
        q.dead = true;
        const pi = this.players.indexOf(p);
        this.explode(p, q.x, q.y, 80 * Math.min(1.5, p.st.area), q.dmg, 6, -1);
        this.grid.each(q.x, q.y, 100, (e) => {
          if (e.dead || e.type === "pot" || e.type === "altar" || dist2(e.x, e.y, q.x, q.y) > 100 * 100) return;
          e.poisonT = Math.max(e.poisonT, 3);
          e.poisonD = Math.max(e.poisonD, q.dmg * 0.3);
          e.poisonBy = pi;
        });
        return;
      }
    }
    q.x += q.vx * dt;
    q.y += q.vy * dt;
  }

  /** 🥤 Митьо's protein shake: heals 5%; with all 10 pieces every one makes him bigger and stronger */
  private drinkShake(p: Player) {
    this.heal(p, p.maxHp * 0.05);
    if (p.hero === "mitko" && this.setOn(p, 10) && p.ss.stacks < 10) {
      p.ss.stacks++;
      this.refreshStats(p);
      if (p.ss.stacks >= 10) this.fx.push([FX.banner, "💪 КАШОН ПРОТЕИН! Митьо е напомпан!", 2]);
      else this.fx.push([FX.text, Math.round(p.x), Math.round(p.y - 40), `🥤 ${p.ss.stacks}/10`, "#ffe27a"]);
    } else this.fx.push([FX.text, Math.round(p.x), Math.round(p.y - 40), "🥤 +5% ❤️", "#7cff8a"]);
  }

  private stepUniques(p: Player, dt: number) {
    const g = p.gear;
    if (!g.mStorm && !g.mPhoenix && !g.mCritBoom && !g.mChrono && !g.mLeech && !g.mVolley) return;
    if ((p.stormMT -= dt) > 0) return;
    p.stormMT = SURV_MYTHIC_EVERY;
    // the same power on several items stacks (survGearStats caps each item, then adds them up)
    const pow = (v: number) => this.skillDmg(p, Math.min(700, v));
    const near = this.within(p.x, p.y, 520).filter((e) => e.type !== "pot" && e.type !== "altar");
    if (g.mStorm) {
      // ⚡ Буря: lightning on 6 enemies
      for (const e of [...near].sort(() => Math.random() - 0.5).slice(0, 6)) {
        this.fx.push([FX.bolt, Math.round(e.x + rand(-30, 30)), Math.round(e.y - 420), Math.round(e.x), Math.round(e.y)]);
        this.hurt(e, pow(g.mStorm), p, 0, 0, 0, 2, -6);
      }
    }
    if (g.mPhoenix) this.explode(p, p.x, p.y, 200 * Math.min(1.5, p.st.area), pow(g.mPhoenix), 3, -6); // 🔥 Огнен пръстен
    if (g.mCritBoom) {
      // ☄️ Метеори: 4 falling on enemies nearby
      for (const e of [...near].sort(() => Math.random() - 0.5).slice(0, 4)) this.explode(p, e.x, e.y, 90, pow(g.mCritBoom), 3, -6, 0.3);
    }
    if (g.mChrono) {
      // ⏳ Спряно време: everything but bosses round you freezes for a moment
      this.fx.push([FX.boom, Math.round(p.x), Math.round(p.y), 300, 4]);
      for (const e of this.within(p.x, p.y, 300)) if (!e.boss && e.type !== "pot" && e.type !== "altar") e.frozenT = Math.max(e.frozenT, Math.min(12, g.mChrono));
    }
    if (g.mLeech) this.heal(p, p.maxHp * 0.05); // old items: 💧 Извор
    if (g.mVolley) p.invulnT = Math.max(p.invulnT, 1.5); // old items: 🛡️ Щит
  }

  /** 🐾 the pet flies to the richest spot of things it fetches (many close together beats one near), pulls in all it
   *  passes over, and sends them to you */
  /** 🐾 the pet's trick */
  private petTrick(p: Player) {
    const pet = p.pet;
    if (!pet) return;
    if (pet.k === "svraka") {
      // 🐦‍⬛ a cry: every crystal near you flies to you
      for (const g of this.gems) if (g.k <= GK.red && dist2(g.x, g.y, p.x, p.y) < 500 * 500) g.mag = true;
      this.fx.push([FX.text, Math.round(pet.x), Math.round(pet.y - 20), "🐦‍⬛ Кра!", "#cfe0ff"]);
    } else if (pet.k === "kotarak") {
      // 🐈 brings a few coins from somewhere
      for (let i = 0; i < 3 + p.petLvl; i++) this.gems.push({ x: pet.x + rand(-30, 30), y: pet.y + rand(-30, 30), k: GK.coin, v: 1, mag: true, sp: 0 });
      this.fx.push([FX.text, Math.round(pet.x), Math.round(pet.y - 20), "🐈 Мяу!", "#ffd34d"]);
    } else if (pet.k === "sharo") {
      // 🐕 a bark: everything near you is stunned
      this.fx.push([FX.boom, Math.round(p.x), Math.round(p.y), 200, 4]);
      this.fx.push([FX.text, Math.round(pet.x), Math.round(pet.y - 20), "🐕 Бау!", "#ffe27a"]);
      for (const e of this.within(p.x, p.y, 200)) if (!e.boss && e.type !== "pot" && e.type !== "altar") this.stun(e, 1.2);
    } else if (pet.k === "zmeyche") {
      // 🐉 a puff of fire on the nearest enemy
      let best: Enemy | null = null;
      let bd = 380 * 380;
      for (const e of this.within(pet.x, pet.y, 380)) {
        const d2 = dist2(e.x, e.y, pet.x, pet.y);
        if (e.type !== "pot" && d2 < bd) {
          bd = d2;
          best = e;
        }
      }
      if (best) this.explode(p, best.x, best.y, 100, this.skillDmg(p, 45), 3, -1);
    }
  }

  private stepPet(p: Player, dt: number) {
    const pet = p.pet;
    if (!pet) return;
    const fast = pet.k === "zmeyche" ? 1.35 : 1;
    if (!pet.x && !pet.y) {
      pet.x = p.x - 30;
      pet.y = p.y - 20;
    }
    p.petT -= dt;
    // (2026-12-04, owner: "they only followed me") its own kinds first, but with none of those around every pet also
    // fetches the XP crystals — coins / chests / bread outside your reach were too rare, so most pets had nothing to do
    const own = PET_PICKS[pet.k] ?? [];
    const picks = own.includes(GK.blue) ? own : [...own, GK.blue, GK.green, GK.red];
    const SEARCH = 1000;
    const GRAB = 150;
    if (p.petTgt && (p.petTgt.mag || !this.gems.includes(p.petTgt))) p.petTgt = null;
    if (!p.petTgt && p.petT <= 0) {
      p.petT = 0.12;
      const mine = this.gems.filter((g) => !g.mag && picks.includes(g.k) && dist2(g.x, g.y, p.x, p.y) < SEARCH * SEARCH);
      let best = 0;
      for (const g of mine) {
        // how many more are around it (chests / items count a lot), and how far the pet must fly
        let n = 0;
        for (const q of mine) if (dist2(q.x, q.y, g.x, g.y) < GRAB * GRAB) n += q.k >= 4 ? 4 : 1;
        const score = (n / (1 + Math.hypot(g.x - pet.x, g.y - pet.y) / 300)) * (own.includes(g.k) ? 1 : 0.4);
        if (score > best) {
          best = score;
          p.petTgt = g;
        }
      }
    }
    // to the target, or (nothing to fetch) a patrol loop round you — it sweeps up whatever it flies over
    const pa = this.t * 1.3 + this.players.indexOf(p) * 2;
    const pr = 150 + 40 * Math.sin(this.t * 0.7);
    const tx = p.petTgt ? p.petTgt.x : p.x + Math.cos(pa) * pr;
    const ty = p.petTgt ? p.petTgt.y : p.y + Math.sin(pa) * pr * 0.7 - 20;
    const dx = tx - pet.x;
    const dy = ty - pet.y;
    const d = Math.hypot(dx, dy) || 1;
    const sp = (p.petTgt ? 950 : Math.min(600, 80 + d * 4)) * fast * (1 + 0.08 * (p.petLvl - 1));
    const step = Math.min(d, sp * dt);
    pet.x += (dx / d) * step;
    pet.y += (dy / d) * step;
    if (Math.abs(dx) > 2) pet.face = dx < 0 ? -1 : 1;
    // everything it flies over comes to you
    const grab = 110 * (1 + 0.12 * (p.petLvl - 1));
    let got = 0;
    for (const g of this.gems) if (!g.mag && picks.includes(g.k) && dist2(g.x, g.y, pet.x, pet.y) < grab * grab) {
      g.mag = true;
      got++;
    }
    // 🐾 from level 3 every pet has its own trick (level 5: more often)
    if (p.petLvl >= 3 && !p.dead) {
      p.petAbT -= dt;
      if (p.petAbT <= 0) {
        p.petAbT = p.petLvl >= 5 ? 5 : 8;
        this.petTrick(p);
      }
    }
    if (p.petTgt && d < 24) {
      for (const g of this.gems) if (!g.mag && picks.includes(g.k) && dist2(g.x, g.y, pet.x, pet.y) < GRAB * GRAB) {
        g.mag = true;
        got++;
      }
      p.petTgt = null;
      p.petT = 0;
    }
    // 🐾 show that it fetched something (summed, at most every 0.6 s)
    p.petGot += got;
    p.petShowT -= dt;
    if (p.petGot > 0 && p.petShowT <= 0) {
      this.fx.push([FX.text, Math.round(pet.x), Math.round(pet.y - 24), `🐾 +${p.petGot}`, "#bff3a8"]);
      p.petGot = 0;
      p.petShowT = 0.6;
    }
    // a far-away pet catches up
    if (dist2(pet.x, pet.y, p.x, p.y) > 1600 * 1600) {
      pet.x = p.x - 30;
      pet.y = p.y - 20;
    }
  }

  /** 🔗 combos that run by themselves */
  private stepCombos(p: Player, dt: number) {
    const T = p.comboT;
    T.krik = Math.max(0, T.krik - dt);
    if (p.dead) return;
    const grow = 1 + this.wave * 0.05;
    let k = comboTier(p.weapons, "svatba");
    if (k && (T.svatba -= dt) <= 0) {
      T.svatba = k === 1 ? 8 : 5;
      this.explode(p, p.x, p.y, 240 * p.st.area, this.skillDmg(p, 30 * k), 5, -5, 0.5);
      for (const e of this.within(p.x, p.y, 240 * p.st.area)) {
        if (e.boss || e.type === "altar" || e.type === "pot") continue;
        const dx = e.x - p.x;
        const dy = e.y - p.y;
        const len = Math.hypot(dx, dy) || 1;
        e.kx += (dx / len) * 260 * this.ccMul(e);
        e.ky += (dy / len) * 260 * this.ccMul(e);
      }
      this.comboFx("svatba", p.x, p.y, 240 * p.st.area);
    }
    k = comboTier(p.weapons, "prolet");
    if (k && (T.prolet -= dt) <= 0) {
      T.prolet = k === 1 ? 10 : 6;
      this.heal(p, p.maxHp * (k === 1 ? 0.06 : 0.1));
      for (const e of this.within(p.x, p.y, 300)) if (!e.boss) e.slowT = Math.max(e.slowT, 2);
      this.comboFx("prolet", p.x, p.y, 300);
    }
    k = comboTier(p.weapons, "roy");
    if (k && (T.roy -= dt) <= 0) {
      T.roy = k === 1 ? 4 : 2.5;
      const r = 160 * p.st.area;
      this.comboFx("roy", p.x, p.y, r);
      for (const e of this.within(p.x, p.y, r)) {
        if (e.type === "pot" || e.type === "altar") continue;
        e.poisonT = 3;
        e.poisonD = Math.max(e.poisonD, 8 * k * p.st.might * grow);
        e.poisonBy = this.players.indexOf(p);
      }
    }
  }

  /** 🔗 a weapon levelled / evolved: say which combos just woke up */
  private announceCombos(p: Player, before: number[]) {
    COMBO_IDS.forEach((c, i) => {
      const t = comboTier(p.weapons, c);
      if (t <= before[i]!) return;
      const C = COMBOS[c];
      this.fx.push([FX.banner, `🔗 Съчетание ${C.icon} ${C.name} ${TIER_ROMAN[t]}${this.players.length > 1 ? ` (${p.name})` : ""}: ${C.desc(t)}`, 2]);
      this.fx.push([FX.text, Math.round(p.x), Math.round(p.y - 50), `🔗 ${C.name} ${TIER_ROMAN[t]}`, "#ffb86b"]);
    });
  }

  /** 💎 relics that run by themselves */
  private stepRelics(p: Player, dt: number) {
    this.stepCombos(p, dt);
    if (!p.relics.length || p.dead) return;
    if (p.relics.includes("swampking")) {
      for (const e of this.within(p.x, p.y, 160 * p.st.area)) if (!e.boss) e.slowT = Math.max(e.slowT, 0.3);
    }
    if (p.relics.includes("kukerchief")) {
      p.bellT -= dt;
      if (p.bellT <= 0) {
        p.bellT = 6;
        this.explode(p, p.x, p.y, 170 * p.st.area, this.skillDmg(p, 28), 5, -4, 0.6);
        this.fx.push([FX.text, Math.round(p.x), Math.round(p.y - 46), "🔔", "#ffe08a"]);
      }
    }
  }

  /** a gift picked: does a god's blessing (3 of their gifts) come with it? */
  private checkBlessings(p: Player) {
    for (const god of GOD_IDS) {
      if (p.blessed.has(god)) continue;
      const n = GIFT_IDS.filter((id) => GIFTS[id].god === god && (p.gifts[id] ?? 0) > 0).length;
      if (n >= 3) {
        p.blessed.add(god);
        this.fx.push([FX.banner, `${GODS[god].icon} ${p.name}: благословията на ${GODS[god].name} — ${GODS[god].blessing}!`, 2]);
      }
    }
  }

  private kill(e: Enemy, p: Player | null) {
    if (e.decoyOf >= 0) {
      e.dead = true;
      this.fx.push([FX.boom, Math.round(e.x), Math.round(e.y), 80, 5]);
      this.fx.push([FX.text, Math.round(e.x), Math.round(e.y - 40), "📦 Фалшив!", "#ff8a6a"]);
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        this.enemyShot({ x: e.x, y: e.y, type: "mimic" }, Math.cos(a), Math.sin(a), 180, PK.eball, 12);
      }
      for (let i = 0; i < 5; i++) this.spawn("rat", e.x + rand(-40, 40), e.y + rand(-40, 40));
      return;
    }
    if (e.boss && this.diff >= 9 && !(e.mechF & 2) && e !== this.finalBoss && e.type !== "altar") {
      e.mechF |= 2;
      e.dead = false;
      e.hp = e.maxHp * 0.35;
      e.shieldT = 2;
      this.fx.push([FX.banner, `💀 ${ENEMIES[e.type].name} се изправя отново!`, 1]);
      this.fx.push([FX.boom, Math.round(e.x), Math.round(e.y), 160, 7]);
      return;
    }
    if (e.poisonT > 0 && this.plague.length < 60 && e.type !== "pot") {
      for (const q of this.players) {
        const cr = 330 * (this.setOn(q, 6) ? 2 : 1);
        if (q.hero === "stana" && q.buffs.herbs > 0 && dist2(q.x, q.y, e.x, e.y) < cr * cr) {
          this.plague.push({ x: e.x, y: e.y });
          break;
        }
      }
    }
    if (e.type !== "pot" && e.type !== "altar") this.setKill(e, p);
    e.dead = true;
    const luck = p?.st.luck ?? 0;
    this.fx.push([FX.die, Math.round(e.x), Math.round(e.y), ENEMY_IDS.indexOf(e.type)]);
    if (e.type === "altar") {
      this.altarDown(e);
      return;
    }
    if (e === this.finalBoss) {
      this.finalBoss = null;
      this.won = true;
      this.missionPhase = 3;
      this.winT = 4;
      this.bosses++;
      this.bossTypes.add(e.type);
      this.fx.push([FX.bossDie, Math.round(e.x), Math.round(e.y)]);
      this.fx.push([FX.banner, `🏆 ПОБЕДА! ${ENEMIES[e.type].name} падна — ${this.mapDef.name} е свободна!`, 2]);
      for (const q of this.enemies) if (!q.dead && q !== e && !q.boss && q.type !== "pot") q.hp = 0, q.dead = true;
      for (let i = 0; i < 16; i++) this.gems.push({ x: e.x + rand(-90, 90), y: e.y + rand(-90, 90), k: GK.bag, v: 8, mag: true, sp: 0 });
      // 🎒 the giant's treasure: 2 items for everyone (at least rare), straight into the bag
      for (let i = 0; i < 2; i++) this.giveItem(Math.max(1, survRollRarity(Math.random, this.diff, p?.st.luck ?? 0)));
      return;
    }
    if (p && e.type !== "pot") {
      const g = p.gifts;
      if (g.veles_bloom && Math.random() < 0.08 * g.veles_bloom) this.explode(p, e.x, e.y, 70 + 10 * g.veles_bloom, (20 + 15 * g.veles_bloom) * p.st.might, 6, -3);
      else if (g.dazh_burn && Math.random() < 0.1 * g.dazh_burn) this.explode(p, e.x, e.y, (60 + 10 * g.dazh_burn) * (p.blessed.has("dazhbog") ? 1.5 : 1), (15 + 15 * g.dazh_burn) * p.st.might, 3, -3);
    }
    if (e.type === "runchest") {
      // 🏃 caught: two chests + gold
      this.taskStep("runner");
      for (let i = 0; i < 2; i++) this.gems.push({ x: e.x + rand(-40, 40), y: e.y + rand(-40, 40), k: GK.chest, v: 0, mag: false, sp: 0 });
      for (let i = 0; i < 10; i++) this.gems.push({ x: e.x + rand(-60, 60), y: e.y + rand(-60, 60), k: GK.coin, v: 1, mag: false, sp: 0 });
      return;
    }
    if (e.type === "pot") {
      this.taskStep("pots");
      // 💣🧪❄️ one in four pots has something to carry
      if (Math.random() < 0.25) {
        this.gems.push({ x: e.x, y: e.y, k: GK.cons, v: Math.floor(Math.random() * CONS.length), mag: false, sp: 0 });
        return;
      }
      // a pot: always something inside
      const r = Math.random();
      const k = r < 0.32 ? GK.food : r < 0.58 ? GK.bag : r < 0.74 ? GK.magnet : r < 0.86 ? GK.bomb : r < 0.9 + luck * 0.1 ? GK.chest : GK.coin;
      this.gems.push({ x: e.x, y: e.y, k, v: k === GK.bag ? 5 : 1, mag: false, sp: 0 });
      return;
    }
    this.kills++;
    this.killsBy[e.type] = (this.killsBy[e.type] ?? 0) + 1;
    if (p) {
      p.kills++;
      if (p.relics.includes("wolfking") && p.kills % 10 === 0) this.heal(p, p.maxHp * 0.04);
      if (p.gear.tKillHeal && p.kills % 10 === 0) this.heal(p, (p.maxHp * p.gear.tKillHeal) / 100);
    }
    this.streak++;
    this.streakT = 2.5;
    this.taskStep("kill", 1, e.type);
    this.taskStep("streak", this.streak);
    if (e.elite && this.task?.kind === "elite") this.taskStep("elite");
    if (STREAKS.includes(this.streak)) {
      const bonus = Math.round(this.streak / 10);
      this.gold += bonus;
      this.fx.push([FX.streak, this.streak]);
      this.fx.push([FX.banner, `🔥 Серия ${this.streak}! +${bonus} 🪙`, 2]);
    }
    if (e.affix >= 0 && AFFIXES[e.affix] === "explosive") {
      this.fx.push([FX.boom, Math.round(e.x), Math.round(e.y), 95, 3]);
      for (const q of this.alive) if (dist2(q.x, q.y, e.x, e.y) < 95 * 95) this.hurtPlayer(q, e.dmg * 1.2, `${this.nameOf(e)} (взрив)`);
    }
    if (e.life > 0) {
      // swarm bats still give a little XP
      this.dropGem(e.x, e.y, 1);
      return;
    }
    if (e.boss) {
      this.bosses++;
      this.bossTypes.add(e.type);
      this.fx.push([FX.bossDie, Math.round(e.x), Math.round(e.y)]);
      this.fx.push([FX.banner, `🏆 ${ENEMIES[e.type].name} е повален!`, 2]);
      this.gems.push({ x: e.x, y: e.y, k: GK.chest, v: 0, mag: false, sp: 0 });
      for (let i = 0; i < 8; i++) this.gems.push({ x: e.x + rand(-60, 60), y: e.y + rand(-60, 60), k: GK.bag, v: 5, mag: false, sp: 0 });
      this.bossLoot(e);
      if (e.bet) {
        this.giveItem(4);
        this.fx.push([FX.banner, "⚖️ Залогът спечели — митичен предмет за всички!", 2]);
      }
      this.gems.push({ x: e.x - 30, y: e.y + 10, k: GK.food, v: 0, mag: false, sp: 0 });
      this.dropGem(e.x + 20, e.y, e.xp);
      if (Math.random() < 0.35 + 0.04 * this.diff + 0.02 * hordeOver(this.level)) this.dropItem(e.x + 30, e.y + 30, p);
      if (e.type === "mimic") {
        // 📦 the mimic's belly: chests, items and gold
        for (let i = 0; i < 3; i++) this.gems.push({ x: e.x + rand(-70, 70), y: e.y + rand(-70, 70), k: GK.chest, v: 0, mag: false, sp: 0 });
        for (let i = 0; i < 2; i++) this.dropItem(e.x + rand(-60, 60), e.y + rand(-60, 60), p);
        for (let i = 0; i < 12; i++) this.gems.push({ x: e.x + rand(-90, 90), y: e.y + rand(-90, 90), k: GK.bag, v: 10, mag: false, sp: 0 });
      }
      if (Math.random() < 0.05 * this.diff) this.dropItem(e.x - 40, e.y - 20, p);
      return;
    }
    if (e.elite) {
      if (Math.random() < 0.03 + 0.006 * this.diff + 0.012 * hordeOver(this.level)) this.dropItem(e.x + 10, e.y + 10, p);
      // 📦 now and then the chest is alive
      if (this.wave >= 6 && Math.random() < 0.06 && !this.enemies.some((q) => !q.dead && q.type === "mimic")) {
        const hp = 0.8 * ENEMIES.mimic.hp * (1 + 0.13 * this.w) * this.mapDef.hpMul * this.giftHp() * this.diffHp() * this.hordeHp() * (1 + 0.7 * (this.pf - 1));
        const m = this.spawn("mimic", e.x, e.y, { boss: true, hp });
        if (!this.boss || this.boss.dead) this.boss = m;
        this.fx.push([FX.banner, "📦 Сандъкът оживя — Мимикът!", 1]);
        return;
      }
      // only some elites carry a chest (it was 35% + luck — with luck gear almost every one), at most 1 a wave (2 from wave 15)
      if (this.eliteChests < (this.wave >= 15 ? 2 : 1) && Math.random() < Math.min(0.25, 0.1 + luck * 0.15)) {
        this.eliteChests++;
        this.gems.push({ x: e.x, y: e.y, k: GK.chest, v: 0, mag: false, sp: 0 });
      }
      else this.dropGem(e.x, e.y, e.xp);
      if (Math.random() < 0.22) this.gems.push({ x: e.x + 20, y: e.y - 10, k: GK.cons, v: Math.floor(Math.random() * CONS.length), mag: false, sp: 0 });
      for (let i = 0; i < 3; i++) this.gems.push({ x: e.x + rand(-30, 30), y: e.y + rand(-30, 30), k: GK.coin, v: 1, mag: false, sp: 0 });
      return;
    }
    this.dropGem(e.x, e.y, e.xp);
    // 🔥 a strong horde: even ordinary ones drop items now and then
    const ho = hordeOver(this.level);
    if (ho && Math.random() < Math.min(0.02, 0.0006 * ho) * (1 + 0.1 * this.diff)) this.dropItem(e.x, e.y, p);
    const greed = 1 + (p?.st.greed ?? 0);
    const r = Math.random();
    if (r < (0.025 + luck * 0.03) * greed) this.gems.push({ x: e.x + 8, y: e.y, k: GK.coin, v: 1, mag: false, sp: 0 });
    else if (r < 0.03 + luck * 0.03 + 0.06) {
      const r2 = Math.random();
      if (r2 < 0.06) this.gems.push({ x: e.x, y: e.y, k: GK.food, v: 0, mag: false, sp: 0 });
      else if (r2 < 0.08) this.gems.push({ x: e.x, y: e.y, k: GK.magnet, v: 0, mag: false, sp: 0 });
      else if (r2 < 0.095) this.gems.push({ x: e.x, y: e.y, k: GK.bomb, v: 0, mag: false, sp: 0 });
    }
  }

  /** 🎒 an item on the ground (its rarity is rolled now; the server rolls the item itself after the game) */
  private dropItem(x: number, y: number, p: Player | null) {
    const r = survRollRarity(Math.random, this.diff, p?.st.luck ?? 0);
    // (2026-12-06, owner: hundreds of items lay round the screen late game) items fly to the nearest hero by themselves
    this.gems.push({ x, y, k: r === 5 ? GK.set : GK.item + r, v: r, mag: true, sp: 0 });
    if (r >= 2) this.fx.push([FX.text, Math.round(x), Math.round(y - 30), `🎒 ${RARITY[r]!.name}!`, RARITY[r]!.color]);
  }

  /** 🎒 everyone in the party gets an item of that rarity */
  private giveItem(r: number) {
    this.players.forEach((p, pi) => {
      if (p.gone) return;
      p.loot.push(r);
      this.fx.push([FX.chest, pi, [`🎒 ${RARITY[r]!.name} предмет!`, "ще го намериш в Снаряжение след играта"]]);
    });
  }

  /** 💰 gold rain (more from a dark boss) + 💎 a chance of the boss's relic */
  private bossLoot(e: Enemy) {
    const dark = this.bossCycle > 0;
    const m = dark ? 2 : 1;
    const coins = (8 + Math.floor(Math.random() * 8)) * m;
    for (let i = 0; i < coins; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = rand(30, 130);
      this.gems.push({ x: e.x + Math.cos(a) * r, y: e.y + Math.sin(a) * r, k: GK.coin, v: 1, mag: false, sp: 0 });
    }
    this.gems.push({ x: e.x + 30, y: e.y - 20, k: GK.bag, v: 15 * m, mag: false, sp: 0 });
    this.fx.push([FX.text, Math.round(e.x), Math.round(e.y - e.r - 30), `💰 Златен дъжд${dark ? " ×2" : ""}!`, "#ffd34d"]);
    if (!isRelic(e.type)) return;
    const id = e.type;
    const ps = this.players.filter((p) => !p.gone);
    if (ps.every((p) => p.relics.includes(id))) return;
    if (this.gems.some((g) => g.k === GK.relic && RELIC_IDS[g.v] === id)) return;
    const luck = Math.max(0, ...ps.map((p) => p.st.luck));
    if (Math.random() >= (dark ? RELIC_CHANCE_DARK : RELIC_CHANCE) + luck * 0.1) return;
    this.gems.push({ x: e.x - 20, y: e.y + 30, k: GK.relic, v: RELIC_IDS.indexOf(id), mag: false, sp: 0 });
    this.fx.push([FX.banner, `💎 ${ENEMIES[e.type].name} изпусна реликва: ${RELICS[id].name}!`, 2]);
  }

  /** 💎 a relic picked up: everyone in the party gets their own */
  private takeRelic(id: RelicId) {
    const r = RELICS[id];
    this.players.forEach((p, pi) => {
      if (p.gone || p.relics.includes(id)) return;
      p.relics.push(id);
      this.refreshStats(p);
      this.fx.push([FX.chest, pi, [`💎 ${r.icon} ${r.name}`, r.desc]]);
    });
  }

  /** 🗿 a sanctuary fell: gods' gifts for everyone, and when all are down the portal opens */
  private altarDown(e: Enemy) {
    this.altarsLeft = Math.max(0, this.altarsLeft - 1);
    const done = MISSION_ALTARS - this.altarsLeft;
    this.fx.push([FX.bossDie, Math.round(e.x), Math.round(e.y)]);
    this.fx.push([FX.banner, `🗿 Капище разрушено! (${done}/${MISSION_ALTARS}) — боговете ви даряват`, 2]);
    for (const q of this.alive) this.heal(q, q.maxHp * 0.25);
    for (let i = 0; i < 6; i++) this.gems.push({ x: e.x + rand(-50, 50), y: e.y + rand(-50, 50), k: GK.green, v: 4 + this.wave, mag: true, sp: 0 });
    this.giftRounds++;
    this.pendingLevels++;
    if (!this.choosing) this.openOffers();
    if (this.altarsLeft === 0 && this.missionPhase === 0) this.openPortal();
  }

  private openPortal() {
    this.missionPhase = 1;
    const p = pickOne(this.alive.length ? this.alive : this.players);
    const a = Math.random() * Math.PI * 2;
    this.marks.push({ kind: MK.portal, x: p.x + Math.cos(a) * 420, y: p.y + Math.sin(a) * 420, r: 70, p: 0, t: 1e9, a: 0 });
    this.fx.push([FX.banner, `🌀 Всички капища паднаха! Застанете в кръга, за да призовете ${ENEMIES[this.mapDef.final].name}`, 1]);
  }

  /** the map's giant comes out (from the portal, or by itself when time runs out) */
  private summonFinal(x: number, y: number, late: boolean) {
    this.missionPhase = 2;
    this.marks = this.marks.filter((m) => m.kind !== MK.portal);
    const type = this.mapDef.final;
    const hp = 2.2 * ENEMIES[type].hp * (1 + 0.04 * this.wave) * this.giftHp() * this.diffHp() * (1 + 0.7 * (this.pf - 1)) * (this.curses.has("evileye") ? 1.3 : 1) * (late ? 1.4 : 1);
    // it rises a bit away from the portal (you stand in the portal — it used to land right on you and hit at once),
    // and takes 2.5 s to get up: no touching, no spells
    const ang = Math.random() * Math.PI * 2;
    const b = this.spawn(type, x + Math.cos(ang) * 420, y + Math.sin(ang) * 420, { boss: true, hp: hp * this.bossHpX() });
    this.openArena(x, y);
    b.stunT = 2.5;
    b.exT = 5;
    b.ai = 3.5;
    b.ai2 = 3.5;
    this.marks.push({ kind: MK.nova, x: b.x, y: b.y, r: b.r + 40, p: 0, t: 2.5, a: 2.5 });
    this.finalBoss = b;
    this.boss = b;
    this.fx.push([FX.banner, late ? `⚠️ Времето изтече — ${ENEMIES[type].name} идва сам и е бесен!` : `⚠️ ${ENEMIES[type].name} се надига!`, 1]);
    this.fx.push([FX.wave, this.wave, 1]);
  }

  private dropGem(x: number, y: number, v: number) {
    if (v <= 0) return;
    if (this.bloodMoonT > 0) v *= 2;
    // (2026-12-06, a friend past wave 20 saw no XP gems, only gold / items / food) the cap used to count EVERY pickup
    // on the ground, so uncollected coins and food filled it and all new XP folded into one old gem far away.
    // Now only XP gems count; a full set folds into the nearest one, close by when there is one.
    let xpN = 0;
    for (const q of this.gems) if (q.k <= GK.red) xpN++;
    if (xpN >= MAX_GEMS || this.gems.length >= MAX_GEMS * 3) {
      let g: Gem | null = null;
      let bd = Infinity;
      for (const q of this.gems) {
        if (q.k > GK.red || q.mag) continue;
        const d = dist2(q.x, q.y, x, y);
        if (d < bd) {
          bd = d;
          g = q;
        }
      }
      // a far one only when the ground is really full (else start a new gem here)
      if (g && (bd < 260 * 260 || this.gems.length >= MAX_GEMS * 3)) {
        g.v += v;
        g.k = g.v >= 10 ? GK.red : g.v >= 3 ? GK.green : GK.blue;
        return;
      }
    }
    this.gems.push({ x: x + rand(-4, 4), y: y + rand(-4, 4), k: v >= 10 ? GK.red : v >= 3 ? GK.green : GK.blue, v, mag: false, sp: 0 });
  }

  private nameOf(e: Enemy) {
    return `${ENEMIES[e.type].name}${e.elite ? " (елитен)" : ""}`;
  }

  private hurtPlayer(p: Player, dmg: number, src = "?") {
    if (p.dead || p.invulnT > 0 || p.buffs.shield > 0 || (p.skillT > 0 && p.hero === "tseko")) return;
    if (p.veilN > 0) {
      // 🧶 the veil takes the hit
      p.veilN--;
      p.veil = p.veilN > 0;
      p.invulnT = 0.6;
      this.fx.push([FX.text, Math.round(p.x), Math.round(p.y - 40), "🧶", "#f2c86a"]);
      return;
    }
    if (p.relics.includes("mora") && Math.random() < 0.2) {
      p.invulnT = 0.4;
      this.fx.push([FX.text, Math.round(p.x), Math.round(p.y - 40), "🪞", "#c8a8ff"]);
      return;
    }
    let d = Math.max(1, dmg - p.st.armor);
    if (p.deal?.taken) d *= 1 + p.deal.taken;
    if (p.skillT > 0 && (p.hero === "strahil" || p.hero === "mitko")) d *= 0.5;
    if (BOSS_SRC.test(src)) d = Math.min(d, p.maxHp * BOSS_HIT_CAP);
    // 🟢 ШИ ВА РАЗБИЯ!: Стоян can't die in his fury
    if (p.ss.fury > 0) d = Math.max(0, Math.min(d, p.hp - 1));
    if (p.hero === "mitko" && p.ss.stacks >= 10 && this.setOn(p, 10)) {
      // 💦 КАШОН ПРОТЕИН: the first hit at full pump empties it
      p.ss.stacks = 0;
      p.skillT = Math.min(p.skillT, 0.3);
      this.refreshStats(p);
      this.fx.push([FX.text, Math.round(p.x), Math.round(p.y - 50), "💦 Изпусна помпата!", "#9fd0ff"]);
    }
    if (p.gifts.perun_storm && p.gT.storm <= 0) {
      p.gT.storm = 1.2;
      this.strike(p, p.x, p.y, 320, 3 + p.gifts.perun_storm, (20 + 15 * p.gifts.perun_storm) * p.st.might);
    }
    if (p.blessed.has("mokosh") && !p.saved && p.hp - d <= p.maxHp * 0.2) {
      p.saved = true;
      p.hp = p.maxHp;
      p.invulnT = 2;
      this.fx.push([FX.banner, `🌾 Мокош закриля ${p.name}!`, 2]);
      this.fx.push([FX.revive, this.players.indexOf(p)]);
      return;
    }
    if (p.gear.tRevive && !p.talentRevived && p.hp - d <= 0) {
      // ★ talent: get up once a game
      p.talentRevived = true;
      p.hp = (p.maxHp * Math.min(100, p.gear.tRevive)) / 100;
      p.invulnT = 2;
      this.fx.push([FX.banner, `🌳 ${p.name} не се дава!`, 2]);
      this.fx.push([FX.revive, this.players.indexOf(p)]);
      return;
    }
    if (p.relics.includes("zmey") && !p.heartUsed && p.hp - d <= 0) {
      p.heartUsed = true;
      p.hp = p.maxHp * 0.5;
      p.invulnT = 2;
      this.explode(p, p.x, p.y, 220 * p.st.area, this.skillDmg(p, 60), 3, -4, 0.8);
      this.fx.push([FX.banner, `❤️‍🔥 Сърцето на Змея връща ${p.name}!`, 2]);
      this.fx.push([FX.revive, this.players.indexOf(p)]);
      return;
    }
    p.hp -= d;
    {
      const R = p.recap;
      R.by[src] = (R.by[src] ?? 0) + d;
      R.last.push({ s: src, d: Math.round(d), t: Math.round(this.t * 10) / 10 });
      if (R.last.length > 8) R.last.shift();
      if (p.hp <= 0) R.killer = src;
    }
    p.invulnT = 0.45;
    p.hurtT = 0.25;
    this.sinceHit = 0;
    if (this.task?.kind === "nohit" && this.task.state === 0) this.task.progress = 0;
    this.fx.push([FX.hurt, this.players.indexOf(p)]);
    if (p.hp <= 0) this.down(p);
  }

  private down(p: Player) {
    p.hp = 0;
    p.dead = true;
    p.reviveP = 0;
    this.fx.push([FX.down, this.players.indexOf(p)]);
    if (this.alive.length > 0) return;
    // everyone is down: a "second birth" saves the one who has it
    const saver = this.players.find((q) => !q.gone && q.revivals > 0);
    if (saver) {
      saver.revivals--;
      this.revive(saver, 1);
      this.fx.push([FX.banner, `🕯️ Второ раждане — ${saver.name}`, 2]);
      for (const e of this.enemies) {
        if (dist2(e.x, e.y, saver.x, saver.y) < 400 * 400) this.hurt(e, e.boss || e.type === "altar" ? e.maxHp * 0.05 : 9999, null);
      }
      return;
    }
    this.over = true;
  }

  private revive(p: Player, frac: number) {
    p.dead = false;
    p.hp = Math.max(1, p.maxHp * frac);
    p.invulnT = 2;
    p.reviveP = 0;
    this.fx.push([FX.revive, this.players.indexOf(p)]);
  }

  private heal(p: Player, amount: number) {
    if (p.dead) return;
    p.hp = Math.min(p.maxHp, p.hp + amount * (this.curses.has("winter") ? 0.5 : 1));
  }

  /* ───────── co-op hooks ───────── */

  /** A guest's own position (guests move themselves; the host runs everything else). */
  setRemote(uid: string, x: number, y: number, face: number, moving: boolean, dirX: number, dirY: number, dashing: boolean, skill: number, use = 0) {
    const p = this.players.find((q) => q.uid === uid);
    if (!p || p.dead || p.gone) return;
    if (use > p.lastUse) {
      p.lastUse = use;
      this.useCons(p);
    }
    if (Number.isFinite(x) && Number.isFinite(y)) {
      if (!p.netInit || Math.hypot(x - p.x, y - p.y) > 300) {
        p.x = x;
        p.y = y;
      }
      p.netX = x;
      p.netY = y;
      p.netInit = true;
    }
    p.face = face < 0 ? -1 : 1;
    p.moving = moving;
    if (dirX || dirY) {
      p.dirX = dirX;
      p.dirY = dirY;
    }
    if (dashing) {
      p.dashT = 0.18;
      p.invulnT = Math.max(p.invulnT, 0.25);
    }
    if (skill > p.lastSkill) {
      p.lastSkill = skill;
      this.castSkill(p);
    }
  }

  setGone(uid: string, gone: boolean) {
    const p = this.players.find((q) => q.uid === uid);
    if (!p) return;
    p.gone = gone;
    if (gone) {
      this.picked.add(uid);
      this.checkPicks();
      if (!this.alive.length && !this.players.every((q) => q.gone)) this.over = true;
    }
  }

  /* ───────── the step ───────── */

  step(dt: number, inputs: Map<string, Input>): void {
    if (this.rng && Math.random !== this.rng) return this.seeded(() => this.step(dt, inputs));
    if (this.over || (this.choosing && this.pauseOnLevel)) return;
    dt = Math.min(dt, 0.05);
    if (this.choosing) {
      // co-op: whoever still has cards open can't be hurt meanwhile
      for (const p of this.players) if (!p.gone && !p.dead && !this.picked.has(p.uid)) p.buffs.shield = Math.max(p.buffs.shield, 0.2);
    }
    this.t += dt;
    this.jointCd = Math.max(0, this.jointCd - dt);
    this.shatterT = Math.max(0, this.shatterT - dt);
    if (this.streakT > 0) {
      this.streakT -= dt;
      if (this.streakT <= 0) {
        this.bestStreak = Math.max(this.bestStreak, this.streak);
        this.streak = 0;
      }
    }

    for (const p of this.players) this.stepPlayer(p, dt, inputs.get(p.uid));
    this.director(dt);
    if (this.mission) {
      if (this.won) {
        this.winT -= dt;
        if (this.winT <= 0) this.over = true;
      } else if (this.missionPhase < 2 && this.t >= MISSION_SECONDS) {
        const p = pickOne(this.alive.length ? this.alive : this.players);
        const [x, y] = this.spawnPoint(p, 500);
        this.summonFinal(x, y, true);
      }
      if (this.finalBoss && !this.finalBoss.dead) this.boss = this.finalBoss;
    }
    if (this.task?.kind === "nohit" && this.task.state === 0 && this.breakT <= 0) {
      this.sinceHit += dt;
      this.task.progress = Math.min(this.task.target, this.sinceHit);
      if (this.sinceHit >= this.task.target) this.taskDone();
    }
    this.grid.build(this.enemies);
    this.scarecrows = this.projs.filter((q) => q.kind === PK.scarecrow && !q.dead);
    this.stepEnemies(dt);
    for (const p of this.players) if (!p.dead && !p.gone) this.stepWeapons(p, dt);
    this.stepProjs(dt);
    this.stepGems(dt);
    this.stepMarks(dt);
    this.stepArena(dt);

    if (this.enemies.some((e) => e.dead)) this.enemies = this.enemies.filter((e) => !e.dead);
    if (this.projs.some((q) => q.dead)) this.projs = this.projs.filter((q) => !q.dead);

    if (this.xp >= this.xpNext) {
      while (this.xp >= this.xpNext) {
        this.xp -= this.xpNext;
        this.level++;
        this.pendingLevels++;
        this.xpNext = xpFor(this.level, this.players.length);
      }
      this.fx.push([FX.level, this.level]);
      if (!this.choosing) this.openOffers();
    }
  }

  private stepPlayer(p: Player, dt: number, inp: Input | undefined) {
    if (p.gone) return;
    p.hurtT = Math.max(0, p.hurtT - dt);
    p.invulnT = Math.max(0, p.invulnT - dt);
    p.dashCd = Math.max(0, p.dashCd - dt);
    p.skillCd = Math.max(0, p.skillCd - dt);
    const wasSkill = p.skillT;
    p.skillT = Math.max(0, p.skillT - dt);
    if (wasSkill > 0 && p.skillT === 0 && !p.dead) {
      if (p.hero === "strahil") {
        // the end of the whirlwind: 12 axes in every direction
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          this.addProj(p, PK.bigAxe, p.x, p.y - 8, Math.cos(a) * 520, Math.sin(a) * 520, {
            dmg: this.skillDmg(p, 90),
            pierce: 999,
            life: 1.1,
            r: 30,
            hitCd: 0.4,
            knock: 220,
            stun: 0.4,
            d: [i % 2 ? 1 : -1, i % 2 ? 1 : -1],
          });
        }
      } else if (p.hero === "tseko") {
        const r = 320 * p.st.area;
        this.fx.push([FX.boom, Math.round(p.x), Math.round(p.y), Math.round(r), 5]);
        this.fx.push([FX.boom, Math.round(p.x), Math.round(p.y), Math.round(r * 0.6), 0]);
        for (const e of this.within(p.x, p.y, r)) {
          this.hurt(e, this.skillDmg(p, 220), p, e.x - p.x, e.y - p.y, 600);
          if (!e.boss) this.stun(e, 1.2);
        }
      }
    }
    const b = p.buffs;
    const hadBuff = b.might > 0 || b.speed > 0 || b.cheers > 0;
    for (const k of Object.keys(b) as (keyof typeof b)[]) b[k] = Math.max(0, b[k] - dt);
    if (hadBuff !== (b.might > 0 || b.speed > 0 || b.cheers > 0)) this.refreshStats(p);
    p.herbs = b.herbs > 0 && p.hero === "stana";

    if (p.dead) {
      // a teammate standing next to you brings you back
      const helper = this.alive.find((q) => dist2(q.x, q.y, p.x, p.y) < 60 * 60);
      p.reviveP = helper ? p.reviveP + dt / 3 : Math.max(0, p.reviveP - dt / 6);
      if (p.reviveP >= 1) this.revive(p, 0.5);
      return;
    }

    if (p.st.regen > 0) this.heal(p, p.st.regen * dt);
    if (b.herbs > 0) this.heal(p, p.maxHp * 0.05 * dt);
    this.stepGifts(p, dt);
    this.stepPet(p, dt);
    this.stepUniques(p, dt);
    this.stepSets(p, dt);
    const dashing = p.dashT > 0;

    if (!p.remote && inp && p.bagT > 0) {
      // 🎒 in the sack: carried by Торбалан, no running, no dashing out
      p.bagT -= dt;
      const b = p.bagE;
      if (b && !b.dead) {
        p.x = b.x - b.face * 22;
        p.y = b.y + 8;
      }
      p.lastDash = inp.dash;
      p.moving = false;
      if (p.bagT <= 0 || !b || b.dead) this.bagOut(p);
    }
    if (!p.remote && inp) {
      let mx = inp.mx;
      let my = inp.my;
      const len = Math.hypot(mx, my);
      if (len > 1) {
        mx /= len;
        my /= len;
      }
      p.moving = len > 0.05;
      if (p.moving) {
        const dl = Math.hypot(mx, my) || 1;
        p.dirX = mx / dl;
        p.dirY = my / dl;
        if (Math.abs(mx) > 0.1) p.face = mx < 0 ? -1 : 1;
      }
      if (inp.dash > p.lastDash) {
        p.lastDash = inp.dash;
        if (p.dashCd <= 0) {
          p.dashT = 0.18;
          p.dashCd = 2.2 * (p.relics.includes("babakriva") ? 0.7 : 1);
          p.invulnT = Math.max(p.invulnT, 0.3);
          p.dvx = p.dirX * 900;
          p.dvy = p.dirY * 900;
          this.fx.push([FX.dash, this.players.indexOf(p)]);
        }
      }
      if (inp.skill > p.lastSkill) {
        p.lastSkill = inp.skill;
        this.castSkill(p);
      }
      if ((inp.use ?? 0) > p.lastUse) {
        p.lastUse = inp.use!;
        this.useCons(p);
      }
      p.rootT = Math.max(0, p.rootT - dt);
      p.stickT = Math.max(0, p.stickT - dt);
      const sp = BASE_SPEED * p.st.speed * (p.rootT > 0 ? 0.3 : 1) * (p.stickT > 0 ? 0.55 : 1) * (p.bagT > 0 ? 0 : 1);
      if (p.dashT > 0) {
        p.dashT -= dt;
        p.x += p.dvx * dt;
        p.y += p.dvy * dt;
        if (p.dashT <= 0) this.dashEnd(p);
      } else {
        p.x += mx * sp * dt;
        p.y += my * sp * dt;
      }
    } else if (p.remote) {
      p.dashT = Math.max(0, p.dashT - dt);
      if (dashing && p.dashT <= 0) this.dashEnd(p);
      if (p.netInit) {
        // predict along the way it walks, then glide towards it
        if (p.moving) {
          const sp = p.dashT > 0 ? 900 : BASE_SPEED * p.st.speed;
          p.netX += p.dirX * sp * dt;
          p.netY += p.dirY * sp * dt;
        }
        const k = Math.min(1, dt * 14);
        p.x += (p.netX - p.x) * k;
        p.y += (p.netY - p.y) * k;
      }
    }

    // skill effects over time
    if (p.storm > 0 && p.hero === "gosho") {
      p.stormT -= dt;
      if (p.stormT <= 0) {
        p.stormT = 0.55;
        p.storm--;
        this.fx.push([FX.boom, Math.round(p.x), Math.round(p.y), 450, 1]);
        if (this.setOn(p, 4)) this.sparks(p, p.x, p.y, 12, this.skillDmg(p, 25));
        for (const e of this.enemies) {
          if (e.dead || e.type === "pot" || dist2(e.x, e.y, p.x, p.y) > 450 * 450) continue;
          this.stun(e, e.boss ? 0.5 : 2.2);
          this.hurt(e, this.skillDmg(p, 60), p, e.x - p.x, e.y - p.y, 600);
        }
      }
    } else if (p.storm > 0) {
      // ⚡ Верижна мълния: from Никола's hand to the nearest enemy, then jumping on from one to the next
      p.stormT -= dt;
      if (p.stormT <= 0) {
        p.stormT = 0.28;
        // 🟢 БУРЯ В КЛАСНАТА СТАЯ: the chain goes on while enemies are near (up to 15 s), every jump stronger
        const endless = p.hero === "nikola" && this.setOn(p, 10);
        if (endless && p.storm <= 1 && p.ss.stormLeft > 0 && this.nearest(p.x, p.y, 620)) p.storm = 2;
        p.storm--;
        const last = p.storm === 0;
        const jumps = last ? 18 : endless ? 12 : 9;
        const hit = new Set<number>();
        let from = { x: p.x, y: p.y - 18 };
        let tgt = this.nearest(p.x, p.y, 620);
        let dmg = this.skillDmg(p, last ? 150 : 75);
        for (let j = 0; j < jumps && tgt; j++) {
          this.fx.push([FX.bolt, Math.round(from.x), Math.round(from.y), Math.round(tgt.x), Math.round(tgt.y)]);
          if (last || j % 3 === 0) this.fx.push([FX.boom, Math.round(tgt.x), Math.round(tgt.y), last ? 60 : 36, 4]);
          hit.add(tgt.id);
          if (p.hero === "nikola" && this.setOn(p, 6)) tgt.wetT = Math.max(tgt.wetT ?? 0, 3);
          this.hurt(tgt, dmg * this.wetBolt(p, tgt), p);
          this.stun(tgt, 0.25);
          from = { x: tgt.x, y: tgt.y };
          dmg *= endless ? 1.05 : 0.93;
          tgt = this.nearest(from.x, from.y, last ? 340 : 280, hit);
        }
      }
    }
    if (p.skillT > 0 && p.hero === "tseko") {
      // Брейк на главата: a vortex — pulls the crowd in, grinds what's close, a shock ring every second
      const inner = 190 * p.st.area;
      const outer = 400 * p.st.area;
      const dmg = this.skillDmg(p, 60);
      this.grid.each(p.x, p.y, outer, (e) => {
        const d2 = dist2(e.x, e.y, p.x, p.y);
        if (d2 > outer * outer) return;
        if (d2 < inner * inner) {
          if (Math.random() < dt * 6) this.hurt(e, dmg, p, e.x - p.x, e.y - p.y, 60);
        } else if (!e.boss && e.type !== "altar" && e.type !== "pot") {
          const d = Math.sqrt(d2) || 1;
          e.x += ((p.x - e.x) / d) * 190 * dt;
          e.y += ((p.y - e.y) / d) * 190 * dt;
        }
      });
      if (Math.floor(p.skillT) !== Math.floor(p.skillT + dt)) {
        this.fx.push([FX.boom, Math.round(p.x), Math.round(p.y), Math.round(inner * 1.3), 5]);
        for (const e of this.within(p.x, p.y, inner * 1.3)) this.hurt(e, this.skillDmg(p, 70), p, e.x - p.x, e.y - p.y, 160);
      }
    }
    if (p.skillT > 0 && p.hero === "strahil") {
      // Вихър от брадви: grinds everything close, pulls the rest in
      const dmg = this.skillDmg(p, 55);
      this.grid.each(p.x, p.y, 330, (e) => {
        const d2 = dist2(e.x, e.y, p.x, p.y);
        if (d2 > 330 * 330) return;
        if (d2 < 175 * 175) {
          if (Math.random() < dt * 5) this.hurt(e, dmg, p, e.x - p.x, e.y - p.y, 90);
        } else if (!e.boss) {
          const d = Math.sqrt(d2) || 1;
          e.x += ((p.x - e.x) / d) * 150 * dt;
          e.y += ((p.y - e.y) / d) * 150 * dt;
        }
      });
    }
    if (p.buffs.herbs > 0 && p.hero === "stana") {
      // ☠️ Чумна отвара: everything in the cloud is poisoned and slowed, the party in it heals
      const R = 270 * p.st.area * (this.setOn(p, 6) ? 2 : 1);
      const pd = this.skillDmg(p, 40);
      const pi = this.players.indexOf(p);
      this.grid.each(p.x, p.y, R, (e) => {
        if (e.type === "pot" || e.type === "altar" || dist2(e.x, e.y, p.x, p.y) > R * R) return;
        e.poisonT = Math.max(e.poisonT, 2);
        e.poisonD = Math.max(e.poisonD, pd);
        e.poisonBy = pi;
        e.slowT = Math.max(e.slowT, 0.5);
      });
      for (const q of this.alive) if (dist2(q.x, q.y, p.x, p.y) < 420 * 420) this.heal(q, q.maxHp * 0.04 * dt);
    }
    // the plague spreads: poisoned enemies that fell in a cloud burst (a few each frame, so it travels)
    if (p.hero === "stana" && this.plague.length) {
      for (const b of this.plague.splice(0, 6)) {
        this.explode(p, b.x, b.y, 95 * p.st.area, this.skillDmg(p, 45), 6, -1);
        const pd = this.skillDmg(p, 40);
        this.grid.each(b.x, b.y, 110, (e) => {
          if (e.dead || e.type === "pot" || e.type === "altar" || dist2(e.x, e.y, b.x, b.y) > 110 * 110) return;
          e.poisonT = Math.max(e.poisonT, 3);
          e.poisonD = Math.max(e.poisonD, pd);
          e.poisonBy = this.players.indexOf(p);
        });
      }
    }
  }

  /** skill damage: might + grows with the wave (enemies get tougher every wave) */
  /** ⚡ Гръмовен скок */
  private dashEnd(p: Player) {
    if (p.relics.includes("karak")) this.explode(p, p.x, p.y, 120 * p.st.area, this.skillDmg(p, 30), 3, -4, 0.3);
    if (p.gear.tDashNova) this.explode(p, p.x, p.y, 130 * p.st.area, this.skillDmg(p, p.gear.tDashNova * 0.5), 3, -4, 0.3);
    if (p.ss.drop > 0) {
      // 🔊 DROP THE BASS: every dash in the drop = a shockwave, ×5 damage
      this.explode(p, p.x, p.y, 260 * Math.min(1.6, p.st.area), this.skillDmg(p, 40) * 5, 5, -1, 0.5);
      this.fx.push([FX.boom, Math.round(p.x), Math.round(p.y), 320, 8]);
    }
    const l = p.gifts.perun_dash ?? 0;
    if (!l) return;
    const r = (90 + 20 * l) * p.st.area;
    this.explode(p, p.x, p.y, r, (30 + 25 * l) * p.st.might * (p.blessed.has("perun") ? 1.5 : 1), 4, -3, 0.4);
    for (let i = 0; i < 3; i++) {
      const a = Math.random() * Math.PI * 2;
      this.fx.push([FX.bolt, Math.round(p.x), Math.round(p.y - 300), Math.round(p.x + Math.cos(a) * r * 0.6), Math.round(p.y + Math.sin(a) * r * 0.5)]);
    }
  }

  private skillDmg(p: Player, base: number) {
    return base * p.st.might * (1 + this.wave * 0.14) * (1 + (p.gear.skillDmg ?? 0) / 100);
  }

  castSkill(p: Player) {
    if (p.dead || p.skillCd > 0) return;
    const def = HEROES[p.hero].skill;
    p.skillCd = def.cd * Math.max(0.5, 1 - (p.gear.skillCd ?? 0) / 100);
    const pi = this.players.indexOf(p);
    // ★ talent keystones that go with the skill
    if (p.gear.tSkillHeal) this.heal(p, (p.maxHp * p.gear.tSkillHeal) / 100);
    if (p.gear.tSkillShield) p.buffs.shield = Math.max(p.buffs.shield, p.gear.tSkillShield);
    if (p.gear.tSkillRush) {
      p.buffs.speed = Math.max(p.buffs.speed, p.gear.tSkillRush);
      this.refreshStats(p);
    }
    this.fx.push([FX.skill, pi, Math.round(p.x), Math.round(p.y), HEROES_ORDER.indexOf(p.hero)]);
    this.fx.push([FX.text, Math.round(p.x), Math.round(p.y - 40), `✨ ${def.name}!`, "#ffe27a"]);
    // 🤝 two heroes' skills within 2 s of each other = a joint strike between them
    const mate = this.players.find((q) => q !== p && !q.dead && !q.gone && this.t - q.skillAt < 2);
    p.skillAt = this.t;
    if (mate && this.jointCd <= 0) this.jointStrike(p, mate);
    switch (p.hero) {
      case "peyo": {
        // 🟢 set 6: the flock is twice as big and leaves fleece that slows
        const flocks = this.setOn(p, 6) ? 2 : 1;
        for (let f = 0; f < flocks; f++) {
          for (const dir of [1, -1]) {
            for (let i = 0; i < 12; i++) {
              const y = p.y + (i - 6) * 44 + rand(-12, 12) + f * 22;
              this.addProj(p, PK.sheep, p.x - dir * (680 + rand(0, 160) + f * 140), y, dir * 560, 0, { dmg: this.skillDmg(p, 70), pierce: 999, life: 3.4 + f * 0.3, r: 22, knock: 300, hitCd: 0.4, slow: flocks > 1 ? 2.5 : 0 });
            }
          }
        }
        break;
      }
      case "tseko":
        // 🟢 set 6: an echo of him keeps breaking where he started
        if (this.setOn(p, 6)) p.ss.echo = { x: p.x, y: p.y, t: 6 };
        p.skillT = 6;
        p.buffs.speed = Math.max(p.buffs.speed, 6);
        this.refreshStats(p);
        break;
      case "nikola":
        p.ss.stormLeft = 15;
        p.storm = 14;
        p.stormT = 0;
        p.stormT = 0;
        break;
      case "gitsa":
        // a feast: everyone healed / back up, +60% damage and +30% speed for 8 s, three rings of banitsas
        const full = this.setOn(p, 6);
        for (const q of this.players) {
          if (q.gone) continue;
          if (q.dead) this.revive(q, full ? 1 : 0.6);
          else this.heal(q, q.maxHp * (full ? 1 : 0.6));
          q.buffs.cheers = Math.max(q.buffs.cheers, 8);
          this.refreshStats(q);
        }
        // one huge banitsa circling round her for 6 s (2026-12-06, owner: a steady circle, not a spiral going away);
        // 🟢 set 10: three more, on wider rings
        {
          const n = this.setOn(p, 10) ? 4 : 1;
          const a0 = Math.random() * Math.PI * 2;
          for (let i = 0; i < n; i++) {
            this.addProj(p, PK.bigBanitsa, p.x + 70, p.y, 0, 0, {
              dmg: this.skillDmg(p, 120),
              pierce: 999,
              life: 6,
              r: 52 * Math.min(1.6, p.st.area) * (i ? 1.2 : 1),
              hitCd: 0.3,
              knock: 230,
              stun: 0.4,
              d: [a0 + (i / n) * Math.PI * 2, 60, 165 * Math.min(1.5, p.st.area) + (i ? 90 : 0), 620],
            });
          }
        }
        break;
      case "strahil":
        // Вихър от брадви: 5 s of spinning with two big axes (see stepPlayer), 12 axes at the end
        p.skillT = 5;
        this.fx.push([FX.boom, Math.round(p.x), Math.round(p.y), 180, 5]);
        break;
      case "vela": {
        // 🟢 set 6: wider and longer
        const big = this.setOn(p, 6) ? 1.4 : 1;
        const long = this.setOn(p, 6) ? 1.5 : 1;
        const R = 800 * big;
        this.shatterT = 5 * long;
        for (const e of this.enemies) {
          if (e.dead || e.type === "pot" || dist2(e.x, e.y, p.x, p.y) > R * R) continue;
          e.frozenT = (e.boss ? 2 : 5) * long;
          this.hurt(e, this.skillDmg(p, 40), p);
        }
        break;
      }
      case "gosho":
        // three waves of bells (stepPlayer, the same counter as the storm); 🟢 set 6: five
        p.storm = this.setOn(p, 6) ? 5 : 3;
        p.stormT = 0;
        break;
      case "mitko":
        // НАЦЕПИН: pumped for 8 s — twice the size, +100% damage, huge dumbbells, half damage taken, can't be pulled / rooted
        p.skillT = 8;
        p.buffs.might = Math.max(p.buffs.might, 8);
        p.rootT = 0;
        this.refreshStats(p);
        if (this.setOn(p, 6)) this.heal(p, p.maxHp * 0.3);
        this.fx.push([FX.boom, Math.round(p.x), Math.round(p.y), 160, 5]);
        break;
      case "uti": {
        // 🍲 a huge pot of pork with sauerkraut lands beside him (the lid bangs everyone near) and sprays for 7 s
        this.explode(p, p.x, p.y, 170 * Math.min(1.6, p.st.area), this.skillDmg(p, 60), 3, -1, 0.5);
        // 🟢 set 6: a second pot on his other side
        for (let i = 0; i < (this.setOn(p, 6) ? 2 : 1); i++) {
          this.addProj(p, PK.bigPot, p.x - 62, p.y + 6, 0, 0, {
            dmg: this.skillDmg(p, 26),
            pierce: 2,
            life: 7,
            r: 36,
            d: [0, Math.random() * Math.PI * 2, 0, i],
          });
        }
        break;
      }
      case "stana":
        p.buffs.herbs = 8;
        this.fx.push([FX.boom, Math.round(p.x), Math.round(p.y), Math.round(270 * p.st.area), 6]);
        break;
    }
  }

  private stepEnemies(dt: number) {
    const alive = this.alive;
    for (const e of this.enemies) {
      if (e.dead) continue;
      e.flash = Math.max(0, e.flash - dt);
      if (e.type === "altar") continue;
      if (e.type === "pot") {
        if (!alive.some((p) => dist2(p.x, p.y, e.x, e.y) < 1600 * 1600)) e.dead = true;
        continue;
      }
      if (e.poisonT > 0) {
        e.poisonT -= dt;
        e.poison = true;
        e.hp -= e.poisonD * dt;
        const by = this.players[e.poisonBy] ?? null;
        if (by) by.dmgBy[-3] = (by.dmgBy[-3] ?? 0) + e.poisonD * dt;
        if (e.hp <= 0) {
          this.kill(e, by);
          continue;
        }
        if (e.poisonT <= 0) {
          e.poison = false;
          e.poisonD = 0;
        }
      }
      e.frozenT = Math.max(0, e.frozenT - dt);
      if (e.wetT) e.wetT = Math.max(0, e.wetT - dt);
      if (e.reactT) e.reactT = Math.max(0, e.reactT - dt);
      e.stunT = Math.max(0, e.stunT - dt);
      if (e.boss) {
        e.dizzyT = Math.max(0, e.dizzyT - dt);
        e.invT = Math.max(0, e.invT - dt);
        if (e.invT > 0) e.shield = true;
      }
      e.ccRes = Math.max(0, e.ccRes - dt * 0.22);
      e.slowT = Math.max(0, e.slowT - dt);
      if (e.chronoT > 0 && (e.chronoT -= dt) <= 0) e.chronoK = 0;
      // knockback (never faster than this, so a crowd can't be held off by pushes alone)
      const kmax = e.boss ? 60 : e.elite ? 140 : 240;
      const kl = Math.hypot(e.kx, e.ky);
      if (kl > kmax) {
        e.kx *= kmax / kl;
        e.ky *= kmax / kl;
      }
      e.x += e.kx * dt;
      e.y += e.ky * dt;
      const decay = Math.exp(-dt * 9);
      e.kx *= decay;
      e.ky *= decay;

      // elite affixes
      if (e.affix >= 0) {
        const af = AFFIXES[e.affix] as AffixId;
        if (af === "tireless" && !e.boss) e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.03 * dt);
        if (af === "leader") {
          e.ai2 -= dt;
          if (e.ai2 <= 0) {
            e.ai2 = 5;
            for (let i = 0; i < 3; i++) this.spawn(e.type, e.x + rand(-40, 40), e.y + rand(-40, 40));
          }
        }
      }

      if (e.life > 0) {
        e.life -= dt;
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        if (e.life <= 0) e.dead = true;
        this.touch(e);
        continue;
      }

      // nearest living player
      let tgt: Player | null = null;
      let best = Infinity;
      for (const p of alive) {
        const d = dist2(p.x, p.y, e.x, e.y);
        if (d < best) {
          best = d;
          tgt = p;
        }
      }
      if (!tgt) continue;
      const dist = Math.sqrt(best);

      // too far from everyone: come back around somebody
      if (!e.boss && !e.stay && dist > DESPAWN_R) {
        const [x, y] = this.spawnPoint();
        e.x = x;
        e.y = y;
        continue;
      }
      if (e.frozenT > 0 || e.stunT > 0) continue;

      let gx = tgt.x;
      let gy = tgt.y;
      // a scarecrow nearby pulls them in instead
      if (!e.boss && this.scarecrows.length) {
        for (const s of this.scarecrows) {
          if (dist2(s.x, s.y, e.x, e.y) < 280 * 280) {
            gx = s.x;
            gy = s.y;
            break;
          }
        }
      }
      const gd = Math.hypot(gx - e.x, gy - e.y) || 1;
      const dx = (gx - e.x) / gd;
      const dy = (gy - e.y) / gd;
      let sp = e.speed * (e.slowT > 0 ? 0.5 : 1) * (1 - e.chronoK) * (this.bloodMoonT > 0 && !e.boss ? 1.25 : 1);
      let mx = dx;
      let my = dy;
      e.ai -= dt;

      if (e.boss) {
        const tx = (tgt.x - e.x) / (dist || 1);
        const ty = (tgt.y - e.y) / (dist || 1);
        this.bossAI(e, tgt, tx, ty, dist, dt);
        this.touch(e);
        continue;
      }
      if (e.type === "runchest") {
        // 🏃 away from the nearest hero, zig-zagging; after its time it digs itself in
        e.ai2 -= dt;
        if (e.ai2 <= 0) {
          e.dead = true;
          e.hp = 0;
          this.fx.push([FX.text, Math.round(e.x), Math.round(e.y - 30), "🕳️ Избяга…", "#c8b8a8"]);
          if (this.task?.kind === "runner" && this.task.state === 0) {
            this.task.state = -1;
            this.fx.push([FX.task, 0, "🎯 Сандъкът избяга…"]);
          }
          continue;
        }
        const zig = Math.sin(this.t * 3 + e.id) * 0.6;
        const ax = -dx + -dy * zig;
        const ay = -dy + dx * zig;
        const al = Math.hypot(ax, ay) || 1;
        const slow = dist > 500 ? 0.45 : 1;
        e.x += (ax / al) * sp * slow * dt;
        e.y += (ay / al) * sp * slow * dt;
        e.face = ax < 0 ? -1 : 1;
        continue;
      }

      if (e.type === "bat" || e.type === "raven") {
        const w = Math.sin(this.t * (e.type === "raven" ? 4 : 6) + e.id) * 0.8;
        mx = dx - dy * w;
        my = dy + dx * w;
      } else if (e.type === "spider") {
        // scuttles in bursts
        sp *= Math.sin(this.t * 5 + e.id) > 0 ? 1.5 : 0.35;
        const w = Math.sin(this.t * 2 + e.id) * 0.6;
        mx = dx - dy * w;
        my = dy + dx * w;
      } else if (e.type === "witch" || e.type === "yuda" || e.type === "firespirit") {
        const keep = e.type === "yuda" ? 250 : e.type === "firespirit" ? 200 : 220;
        if (dist < keep) {
          mx = -dx;
          my = -dy;
        } else if (dist < keep + 100) {
          mx = -dy;
          my = dx;
          sp *= 0.5;
        }
        if (e.ai <= 0 && dist < 460) {
          e.ai = e.type === "yuda" ? 2.4 : e.type === "firespirit" ? 2.8 : 3;
          const tx = (tgt.x - e.x) / (dist || 1);
          const ty = (tgt.y - e.y) / (dist || 1);
          this.enemyShot(e, tx, ty, e.type === "yuda" ? 240 : 210, e.type === "firespirit" ? PK.eball : PK.ebolt, 9);
        }
      }

      const ml = Math.hypot(mx, my) || 1;
      e.x += (mx / ml) * sp * dt;
      e.y += (my / ml) * sp * dt;
      if (Math.abs(dx) > 0.15) e.face = dx < 0 ? -1 : 1;

      // keep apart (cheap: a few neighbours)
      if (!ENEMIES[e.type].ghost) {
        let n = 0;
        this.grid.each(e.x, e.y, e.r * 2, (o) => {
          if (o === e || ENEMIES[o.type].ghost || o.type === "pot" || o.type === "altar") return;
          const ox = e.x - o.x;
          const oy = e.y - o.y;
          const rr = e.r + o.r;
          const d2 = ox * ox + oy * oy;
          if (d2 < rr * rr && d2 > 0.01) {
            const d = Math.sqrt(d2);
            const push = ((rr - d) / d) * 0.5 * (o.boss ? 1.6 : 1);
            e.x += ox * push * 0.5;
            e.y += oy * push * 0.5;
          }
          if (++n > 8) return false;
        });
      }
      this.touch(e);
    }
  }

  /** contact damage */
  private touch(e: Enemy) {
    if (e.frozenT > 0 || e.stunT > 0 || e.dmg <= 0 || (e.z ?? 0) > 18) return;
    for (const p of this.players) {
      if (p.dead || p.gone || p.bagT > 0) continue;
      const rr = e.r + PLAYER_R - 4;
      if (dist2(p.x, p.y, e.x, e.y) < rr * rr) {
        e.hitT = this.t;
        this.hurtPlayer(p, e.dmg, this.nameOf(e));
      }
    }
  }

  private enemyShot(e: { x: number; y: number; type?: EnemyId; boss?: boolean; bet?: boolean }, dx: number, dy: number, speed: number, kind: number, dmg: number, life = 5) {
    // (2026-12-03, owner) boss shots fly 12% faster; a ⚖️ bet boss hits twice as hard
    if (e.boss) speed *= 1.12;
    if (e.bet) dmg *= 2;
    this.projs.push({
      src: e.type ? `${ENEMIES[e.type].name} — снаряд` : undefined,
      id: this.nextId++,
      kind,
      x: e.x,
      y: e.y,
      a: Math.atan2(dy, dx),
      r: kind === PK.eball ? 11 : kind === PK.poison ? 58 : kind === PK.tornado ? 26 : kind === PK.rock ? 12 : 8,
      owner: -1,
      vx: dx * speed,
      vy: dy * speed,
      dmg: dmg * this.dmgMul(),
      pierce: 1,
      life,
      maxLife: life,
      hits: new Map(),
      hitCd: 0,
      enemy: true,
      knock: 0,
      stun: 0,
      slow: 0,
      crit: 2,
      d: [],
      weapon: -1,
      dead: false,
    });
  }

  /** the boss's two extra moves + rage under half health; true = busy (skip its normal attacks this frame) */
  /* ───────── 💀 boss fights v2 (2026-12-01) ───────── */

  /** a warning time: shorter on higher difficulties, never under 0.6 s */
  private tele(t: number) {
    // (2026-12-03, owner) warnings 15% shorter than before (and still shorter with the difficulty)
    return Math.max(0.5, 0.85 * t * (1 - 0.03 * this.diff));
  }

  /** 🦶 a jump towards the target (at most maxD), the landing circle shows where */
  private startJump(e: Enemy, tgt: { x: number; y: number }, maxD: number, T: number, r: number, big: boolean) {
    const dx = tgt.x - e.x;
    const dy = tgt.y - e.y;
    const d = Math.hypot(dx, dy) || 1;
    const k = Math.min(d, maxD) / d;
    let x1 = e.x + dx * k;
    let y1 = e.y + dy * k;
    if (this.arena) {
      const ax = x1 - this.arena.x;
      const ay = y1 - this.arena.y;
      const al = Math.hypot(ax, ay);
      const lim = this.arena.r - e.r;
      if (al > lim) (x1 = this.arena.x + (ax / al) * lim), (y1 = this.arena.y + (ay / al) * lim);
    }
    e.jump = { x0: e.x, y0: e.y, x1, y1, t: 0, T, r, big };
    if (Math.abs(dx) > 0.15) e.face = dx < 0 ? -1 : 1;
    this.marks.push({ kind: MK.leap, x: x1, y: y1, r, p: 0, t: T, a: T });
  }

  /** flies along the jump; true when it has landed this frame */
  private stepJump(e: Enemy, dt: number): boolean {
    const j = e.jump;
    if (!j) return false;
    j.t += dt;
    const k = Math.min(1, j.t / j.T);
    e.x = j.x0 + (j.x1 - j.x0) * k;
    e.y = j.y0 + (j.y1 - j.y0) * k;
    e.z = Math.sin(k * Math.PI) * (j.big ? 95 : 55);
    if (k < 1) return false;
    e.z = 0;
    e.jump = null;
    this.fx.push([FX.boom, Math.round(e.x), Math.round(e.y), j.r, 5]);
    for (const p of this.alive)
      if (dist2(p.x, p.y, e.x, e.y) < (j.r + PLAYER_R) ** 2) {
        e.hitT = this.t;
        this.hurtPlayer(p, e.dmg * (j.big ? 1.1 : 0.7), `${this.nameOf(e)} — скок`);
      }
    if (j.big || e.rage) {
      const n = j.big ? 10 : 6;
      const off = Math.random() * 6;
      for (let i = 0; i < n; i++) {
        const a = off + (i / n) * Math.PI * 2;
        this.enemyShot(e, Math.cos(a), Math.sin(a), 230, PK.rock, 14, 2.2);
      }
    }
    return true;
  }

  /** 🎒 out of the sack: thrown away, it hurts */
  private bagOut(p: Player) {
    const b = p.bagE;
    p.bagT = 0;
    p.bagE = null;
    p.invulnT = 0;
    if (!p.remote) {
      const a = Math.random() * Math.PI * 2;
      p.x += Math.cos(a) * 230;
      p.y += Math.sin(a) * 230;
      if (this.arena) {
        const ax = p.x - this.arena.x;
        const ay = p.y - this.arena.y;
        const al = Math.hypot(ax, ay);
        if (al > this.arena.r - 30) (p.x = this.arena.x + (ax / al) * (this.arena.r - 30)), (p.y = this.arena.y + (ay / al) * (this.arena.r - 30));
      }
    }
    this.fx.push([FX.boom, Math.round(p.x), Math.round(p.y), 70, 5]);
    if (b && !b.dead) this.hurtPlayer(p, b.dmg * 0.5, `${this.nameOf(b)} — изхвърля те от чувала`);
    p.invulnT = Math.max(p.invulnT, 0.8);
  }

  /** it missed (a charge / leap that hit nobody): stands dazed and takes double damage */
  private dizzy(e: Enemy, t: number) {
    if (e.invT > 0 || e.dead) return;
    e.stunT = Math.max(e.stunT, t);
    e.dizzyT = Math.max(e.dizzyT, t);
    this.fx.push([FX.text, Math.round(e.x), Math.round(e.y - ENEMIES[e.type].r - 30), "😵 Замаян! ×2 щети", "#ffe27a"]);
  }

  /** a roar: 2 s untouchable, the ground is cleared, it learns more */
  private nextPhase(e: Enemy, ph: number) {
    e.phase = ph;
    e.invT = 2;
    e.pending = null;
    e.ride = false;
    e.jump = null;
    e.z = 0;
    e.hz = [];
    this.clearHazards();
    this.fx.push([FX.boom, Math.round(e.x), Math.round(e.y), 160, 7]);
    const name = ENEMIES[e.type].name;
    if (ph === 2) {
      const own = (BOSS_SPELLS[e.type] ?? []).map((m) => m[0]);
      const next = own.find((m) => !e.moves.includes(m));
      if (next) e.moves.push(next);
      this.fx.push([FX.banner, `⚠️ ${name} — фаза 2!`, 1]);
      if (BOSS_TOTEMS.has(e.type)) {
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * Math.PI * 2 + Math.random();
          const t = this.spawn("totem", e.x + Math.cos(a) * 260, e.y + Math.sin(a) * 260, { hp: e.maxHp * 0.035 });
          t.totemOf = e.id;
          t.stay = true;
          t.speed = 0;
          t.dmg = 0;
        }
        this.fx.push([FX.banner, "🗿 Тотемите го пазят — счупи ги!", 0]);
      }
    } else {
      e.rage = true;
      e.speed *= 1.35;
      e.ultT = 2.3;
      const u = BOSS_ULT[e.type];
      this.fx.push([FX.banner, `😡 ${name} побесня — фаза 3${u ? `: ${u.name}` : ""}!`, 1]);
    }
  }

  /** the bosses' dangers on the ground go away (a phase change) */
  private clearHazards() {
    const kinds = new Set<number>([MK.hail, MK.acid, MK.leap, MK.nova, MK.charge, MK.lane, MK.safe, MK.target, MK.share, MK.tongue, MK.jar, MK.hoe, MK.broom]);
    this.marks = this.marks.filter((m) => !kinds.has(m.kind));
    for (const q of this.projs) if (q.enemy && !q.follow) q.dead = true;
    for (const e of this.enemies) e.coop = null;
  }

  private startUlt(e: Enemy) {
    const def = BOSS_ULT[e.type] ?? { k: "bullethell" as const, name: "💥" };
    const castMax = Math.max(1.6, 2.5 - 0.08 * this.diff);
    e.ult = { k: def.k, cast: castMax, castMax, castDmg: 0, t: 0, s: 0, n: 0, a: Math.random() * Math.PI * 2, pts: [], b: 0 };
    this.fx.push([FX.text, Math.round(e.x), Math.round(e.y - ENEMIES[e.type].r - 70), `🔮 ${def.name} — прекъсни го!`, "#c8a8ff"]);
  }

  /** you hit it hard enough during the cast: the big move fails */
  private interrupt(e: Enemy) {
    e.ult = null;
    e.ultT = 16;
    e.stunT = Math.max(e.stunT, 2.5);
    e.dizzyT = 2.5;
    this.fx.push([FX.banner, `💥 Прекъсна магията на ${ENEMIES[e.type].name}!`, 2]);
    this.fx.push([FX.boom, Math.round(e.x), Math.round(e.y), 140, 2]);
  }

  /** 📦 the real mimic got hit: the fakes vanish, it's dazed */
  private decoyFound(e: Enemy) {
    const u = e.ult;
    if (!u) return;
    u.n = 1;
    u.t = Math.min(u.t, 0.05);
    for (const o of this.enemies) if (o.decoyOf === e.id && !o.dead) {
      o.dead = true;
      this.fx.push([FX.boom, Math.round(o.x), Math.round(o.y), 60, 5]);
    }
    this.fx.push([FX.text, Math.round(e.x), Math.round(e.y - 60), "📦 Намерен!", "#ffe27a"]);
    e.ult = null;
    e.ultT = 20;
    this.dizzy(e, 3);
  }

  /** the third phase's big move: true = busy (no other attacks meanwhile) */
  private stepUlt(e: Enemy, tgt: Player, dt: number): boolean {
    const u = e.ult!;
    const name = `${this.nameOf(e)} — ${BOSS_ULT[e.type]?.name ?? "магия"}`;
    const C = this.arena ?? { x: tgt.x, y: tgt.y };
    if (u.cast > 0) {
      u.cast -= dt;
      if (u.cast <= 0) this.beginUlt(e, u, C);
      return true;
    }
    u.t -= dt;
    u.s -= dt;
    switch (u.k) {
      case "dark": {
        // in the dark it hunts you and throws from the shadows
        this.darkT = Math.max(this.darkT, 0.6);
        const dx = tgt.x - e.x;
        const dy = tgt.y - e.y;
        const l = Math.hypot(dx, dy) || 1;
        e.x += (dx / l) * e.speed * 1.05 * dt;
        e.y += (dy / l) * e.speed * 1.05 * dt;
        if (Math.abs(dx) > 0.15) e.face = dx < 0 ? -1 : 1;
        if (u.s <= 0) {
          u.s = 1.8;
          const base = Math.atan2(dy, dx);
          for (let i = 0; i < 5; i++) {
            const a = base + (i - 2) * 0.2;
            this.enemyShot(e, Math.cos(a), Math.sin(a), 200, PK.ebolt, 12);
          }
        }
        break;
      }
      case "safe": {
        // three rounds: light circles appear, the poison bursts everywhere else
        this.fogT = Math.max(this.fogT, 0.15);
        if (u.b > 0 && (u.b -= dt) <= 0) {
          this.fogT = 0.6;
          for (const p of this.alive) {
            let safe = false;
            for (let i = 0; i + 1 < u.pts.length; i += 2) if (dist2(p.x, p.y, u.pts[i]!, u.pts[i + 1]!) < 125 * 125) safe = true;
            if (safe) continue;
            this.hurtPlayer(p, e.dmg, name);
            this.fx.push([FX.boom, Math.round(p.x), Math.round(p.y), 70, 6]);
          }
        }
        if (u.s <= 0 && u.n < 3) {
          u.s = 3.3;
          u.n++;
          u.pts = [];
          const T = this.tele(2.4);
          for (let k = 0; k < 3; k++) {
            let x = 0;
            let y = 0;
            for (let tries = 0; tries < 12; tries++) {
              const a = Math.random() * Math.PI * 2;
              const r = rand(120, 430);
              x = C.x + Math.cos(a) * r;
              y = C.y + Math.sin(a) * r;
              let far = true;
              for (let i = 0; i + 1 < u.pts.length; i += 2) if (dist2(x, y, u.pts[i]!, u.pts[i + 1]!) < 230 * 230) far = false;
              if (far) break;
            }
            u.pts.push(x, y);
            this.marks.push({ kind: MK.safe, x, y, r: 120, p: 0, t: T, a: T });
          }
          u.b = T;
        }
        if (u.n >= 3 && u.b <= 0) u.t = Math.min(u.t, 0.5);
        break;
      }
      case "rockfall": {
        // three waves of rocks over the whole arena: only a few spots stay clear
        if (u.s <= 0 && u.n < 3) {
          u.s = 1.8;
          u.n++;
          const N = 8;
          const S = 150;
          const T = this.tele(1.4);
          const sx = Math.floor(Math.random() * (N - 1));
          const sy = Math.floor(Math.random() * (N - 1));
          const skip = new Set<number>([sx + sy * N, sx + 1 + sy * N, sx + (sy + 1) * N, sx + 1 + (sy + 1) * N]);
          while (skip.size < 9) skip.add(Math.floor(Math.random() * N * N));
          for (let i = 0; i < N; i++)
            for (let j = 0; j < N; j++) {
              if (skip.has(i + j * N)) continue;
              const x = C.x + (i - (N - 1) / 2) * S;
              const y = C.y + (j - (N - 1) / 2) * S;
              this.marks.push({ kind: e.type === "babakriva" ? MK.jar : MK.hail, x, y, r: 92, p: 0, t: T, a: T });
            }
        }
        break;
      }
      case "bullethell": {
        // two spirals the other way round + a ring with a gap every 2 s
        if (u.s <= 0) {
          u.s = 0.14;
          u.a += 0.21;
          for (let k = 0; k < 3; k++) {
            const a1 = u.a + (k * Math.PI * 2) / 3;
            const a2 = -u.a * 0.8 + (k * Math.PI * 2) / 3 + 0.5;
            this.enemyShot(e, Math.cos(a1), Math.sin(a1), 150, PK.ebolt, 11, 4);
            this.enemyShot(e, Math.cos(a2), Math.sin(a2), 130, PK.ebolt, 11, 4);
          }
        }
        if ((u.b -= dt) <= 0) {
          u.b = 2;
          const n = 18;
          const gap = Math.floor(Math.random() * n);
          for (let i = 0; i < n; i++) {
            if (Math.abs(i - gap) <= 1 || Math.abs(i - gap) >= n - 1) continue;
            const a = (i / n) * Math.PI * 2;
            this.enemyShot(e, Math.cos(a), Math.sin(a), 165, PK.eball, 13, 4.5);
          }
        }
        break;
      }
      case "stampede": {
        // shadows run along red lanes across the arena (3 rounds)
        if (u.s <= 0 && u.n < 3) {
          u.s = 2;
          u.n++;
          const lanes = e.rage ? 4 : 3;
          const T = this.tele(1.1);
          for (let k = 0; k < lanes; k++) {
            const a = Math.random() * Math.PI * 2;
            const off = rand(-320, 320);
            const ux = Math.cos(a);
            const uy = Math.sin(a);
            const x = C.x - ux * 800 - uy * off;
            const y = C.y - uy * 800 + ux * off;
            this.marks.push({ kind: MK.lane, x, y, r: 42, p: 0, t: T, a });
          }
        }
        break;
      }
      case "decoy": {
        // every chest (real or not) spits coins now and then
        if (u.s <= 0) {
          u.s = 1.7;
          const from = [e, ...this.enemies.filter((o) => o.decoyOf === e.id && !o.dead)];
          for (const o of from)
            for (let i = 0; i < 8; i++) {
              const a = (i / 8) * Math.PI * 2 + u.a;
              this.enemyShot({ x: o.x, y: o.y, type: e.type }, Math.cos(a), Math.sin(a), 170, PK.eball, 12);
            }
          u.a += 0.4;
        }
        break;
      }
      case "sweep":
        break;
    }
    if (u.t <= 0) {
      e.ult = null;
      e.ultT = 20;
      for (const o of this.enemies) if (o.decoyOf === e.id && !o.dead) o.dead = true;
    }
    return true;
  }

  private beginUlt(e: Enemy, u: Ult, C: { x: number; y: number }) {
    switch (u.k) {
      case "sweep": {
        // arms of shots from the boss across the whole arena, each with a gap; they turn slowly
        u.t = 8.5;
        const marko = e.type === "kralimarko";
        const arms = marko ? 2 : 3;
        const kind = marko ? PK.mustache : e.type === "hala" ? PK.tornado : e.type === "ledenvelikan" ? PK.ebolt : PK.eball;
        const radii: number[] = [];
        if (marko) for (let r = 125; r <= 690; r += 113) radii.push(r);
        else for (let r = 90; r <= 690; r += 50) radii.push(r);
        // (2026-12-03, owner: far too slow) 0.42 → 0.75 rad/s
        const w = (Math.random() < 0.5 ? -1 : 1) * 0.75;
        for (let k = 0; k < arms; k++) {
          const gap = marko ? 1 + Math.floor(Math.random() * 3) : 2 + Math.floor(Math.random() * (radii.length - 5));
          radii.forEach((R, i) => {
            if (marko ? i === gap : i === gap || i === gap + 1) return;
            this.enemyShot(e, 0, 0, 0, kind, 16, u.t);
            const q = this.projs[this.projs.length - 1]!;
            q.follow = e;
            q.r = marko ? 44 : kind === PK.tornado ? 24 : 16;
            q.d = [u.a + (k / arms) * Math.PI * 2, R, w, 1.1, 1];
            q.a = q.d[0]!;
          });
        }
        break;
      }
      case "dark":
        u.t = 8;
        this.darkT = 0.6;
        break;
      case "safe":
        u.t = 11;
        u.s = 0;
        break;
      case "rockfall":
        u.t = 6;
        u.s = 0;
        break;
      case "bullethell":
        u.t = 7;
        u.b = 1;
        break;
      case "stampede":
        u.t = 6.5;
        u.s = 0;
        break;
      case "decoy": {
        // three chests round you, only one of them is it
        u.t = 9;
        u.s = 1.2;
        const real = Math.floor(Math.random() * 3);
        this.fx.push([FX.boom, Math.round(e.x), Math.round(e.y), 90, 5]);
        for (let k = 0; k < 3; k++) {
          const a = u.a + (k / 3) * Math.PI * 2;
          const x = C.x + Math.cos(a) * 300;
          const y = C.y + Math.sin(a) * 300;
          if (k === real) {
            e.x = x;
            e.y = y;
          } else {
            const o = this.spawn("mimic", x, y, { hp: e.maxHp * 0.02 });
            o.decoyOf = e.id;
            o.stay = true;
            o.speed = 0;
            o.dmg = 0;
            o.xp = 0;
          }
          this.fx.push([FX.boom, Math.round(x), Math.round(y), 70, 5]);
        }
        break;
      }
    }
  }

  /** 🎯 / 🤝 co-op moves: the mark follows its player, then bursts */
  private stepCoop(e: Enemy, dt: number) {
    const c = e.coop;
    if (!c) return;
    const p = this.players[c.pi];
    if (c.k === "mark" && p && !p.dead) {
      c.m.x = p.x;
      c.m.y = p.y;
      c.x = p.x;
      c.y = p.y;
    }
    c.t -= dt;
    if (c.t > 0) return;
    e.coop = null;
    const name = this.nameOf(e);
    if (c.k === "mark") {
      this.fx.push([FX.boom, Math.round(c.x), Math.round(c.y), 170, 7]);
      for (const q of this.alive) {
        if (dist2(q.x, q.y, c.x, c.y) > (170 + PLAYER_R) ** 2) continue;
        this.hurtPlayer(q, q === p ? e.dmg * 0.3 : e.dmg * 1.3, `${name} — белег`);
      }
    } else {
      this.fx.push([FX.boom, Math.round(c.x), Math.round(c.y), 150, 2]);
      const inside = this.alive.filter((q) => dist2(q.x, q.y, c.x, c.y) < (150 + PLAYER_R) ** 2);
      if (inside.length) for (const q of inside) this.hurtPlayer(q, (e.dmg * 2.4) / inside.length, `${name} — общ удар`);
      else for (const q of this.alive) this.hurtPlayer(q, e.dmg * 1.2, `${name} — общ удар (никой не застана)`);
    }
  }

  private bossExtras(e: Enemy, tgt: Player, dt: number): boolean {
    e.shieldT = Math.max(0, e.shieldT - dt);
    const D = this.diff;
    e.fightT += dt;
    // 🗿 its totems stand: it takes 80% less (a beam from them now and then)
    if (e.phase >= 2 && BOSS_TOTEMS.has(e.type)) {
      const tot = this.enemies.filter((o) => o.totemOf === e.id && !o.dead);
      if (tot.length) {
        e.shieldT = Math.max(e.shieldT, 0.25);
        if (Math.random() < dt * 3) {
          const o = pickOne(tot);
          this.fx.push([FX.bolt, Math.round(o.x), Math.round(o.y - 20), Math.round(e.x), Math.round(e.y - 20)]);
        }
      }
    }
    e.shield = e.shieldT > 0 || e.invT > 0;
    this.stepCoop(e, dt);
    if (!(e.mechF & 4) && e.fightT > TIME_RAGE) {
      e.mechF |= 4;
      this.fx.push([FX.banner, `⏳ ${ENEMIES[e.type].name} губи търпение — магиите идват по-често!`, 1]);
    }
    // 💀 phases: 2 at 66% (75% from difficulty 4), 3 at 33% (45%)
    const th = D >= 4 ? [0.75, 0.45] : [0.66, 0.33];
    if (e.phase === 1 && e.hp < e.maxHp * th[0]!) this.nextPhase(e, 2);
    else if (e.phase === 2 && e.hp < e.maxHp * th[1]!) this.nextPhase(e, 3);
    if (e.invT > 0) return true;
    if (e.phase === 3 && !e.ult && !e.pending && (e.ultT -= dt) <= 0) this.startUlt(e);
    if (e.ult) return this.stepUlt(e, tgt, dt);
    // ☠️ difficulty mechanics
    if (D >= 5 && (e.mechT -= dt) <= 0) {
      e.mechT = 15;
      const t = BOSS_SUMMON[e.type] ?? "zombie";
      for (let i = 0; i < 2; i++) this.spawn(t, e.x + rand(-80, 80), e.y + rand(-80, 80), { elite: true });
      this.fx.push([FX.text, Math.round(e.x), Math.round(e.y - e.r - 30), "🛡️ Свита!", "#ff8a6a"]);
    }
    if (D >= 6 && !(e.mechF & 1) && e.hp < e.maxHp * 0.5) {
      e.mechF |= 1;
      e.shieldT = 6;
      this.fx.push([FX.boom, Math.round(e.x), Math.round(e.y), 200, 7]);
      for (const p of this.alive) if (dist2(p.x, p.y, e.x, e.y) < 200 * 200) this.hurtPlayer(p, e.dmg, `${this.nameOf(e)} — щит`);
    }
    if ((D >= 8 || (e.pending?.move === "trail")) && (e.trailT -= dt) <= 0) {
      e.trailT = e.pending?.move === "trail" ? 0.3 : 0.6;
      this.enemyShot(e, 0, 0, 0, PK.poison, 8, e.pending?.move === "trail" ? 3.5 : 2.5);
    }
    // a move being wound up (the warning mark is on the ground)
    if (e.pending) {
      const pm = e.pending;
      pm.t -= dt;
      if (pm.move === "dash3") {
        // three quick charges: aim (0.45 s, a line) → dash (0.3 s), three times
        pm.y -= dt;
        if ((pm.x >= 6 && pm.y <= 0) || pm.t < -1) {
          e.pending = null;
          if (e.hitT < e.chargeT0) this.dizzy(e, 1.5);
          return false;
        }
        if (pm.y <= 0) {
          if (pm.x % 2 === 0) {
            const dx = tgt.x - e.x;
            const dy = tgt.y - e.y;
            const l = Math.hypot(dx, dy) || 1;
            e.tx = dx / l;
            e.ty = dy / l;
            const aim = this.tele(0.75);
            this.marks.push({ kind: MK.charge, x: e.x, y: e.y, r: e.r, p: 0, t: aim, a: Math.atan2(dy, dx) });
            pm.y = aim;
          } else pm.y = 0.3;
          pm.x++;
        }
        if (pm.x % 2 === 0 && pm.x > 0) {
          e.x += e.tx * 720 * dt;
          e.y += e.ty * 720 * dt;
        }
        return true;
      }
      if (pm.move === "broom") {
        // 🧹 aim (a strip on the ground) → she flies down it on the broom; 2 flights (enraged: 3)
        pm.y -= dt;
        const n = e.rage ? 6 : 4;
        if ((pm.x >= n && pm.y <= 0) || pm.t < -1) {
          e.pending = null;
          e.ride = false;
          if (e.hitT < e.chargeT0) this.dizzy(e, 1.5);
          return false;
        }
        if (pm.y <= 0) {
          if (pm.x % 2 === 0) {
            const dx = tgt.x - e.x;
            const dy = tgt.y - e.y;
            const l = Math.hypot(dx, dy) || 1;
            e.tx = dx / l;
            e.ty = dy / l;
            if (Math.abs(dx) > 0.15) e.face = dx < 0 ? -1 : 1;
            const aim = this.tele(0.95);
            this.marks.push({ kind: MK.broom, x: e.x, y: e.y, r: e.r + 6, p: 0, t: aim, a: Math.atan2(dy, dx), d: aim });
            pm.y = aim;
            e.ride = true;
          } else pm.y = BROOM_LEN / 1150;
          pm.x++;
        }
        if (pm.x % 2 === 0 && pm.x > 0) {
          e.x += e.tx * 1150 * dt;
          e.y += e.ty * 1150 * dt;
          // a puff of dust behind the broom
          if (Math.random() < dt * 30) this.fx.push([FX.boom, Math.round(e.x - e.tx * 40), Math.round(e.y - e.ty * 40 + 20), 22, 5]);
        }
        return true;
      }
      if (pm.move === "hoe") {
        // ⛏️ stands with the hoe up while the strip warns; the mark itself hits
        if (pm.t > 0) return true;
        e.pending = null;
        return false;
      }
      if (pm.move === "sack") {
        // 🎒 the sack opens in front of him; whoever stands in the circle goes in
        if (pm.t > 0) return true;
        e.pending = null;
        this.fx.push([FX.boom, Math.round(pm.x), Math.round(pm.y), 115, 5]);
        let got = false;
        for (const p of this.alive) {
          if (p.bagT > 0 || dist2(p.x, p.y, pm.x, pm.y) > (115 + PLAYER_R) ** 2) continue;
          got = true;
          e.hitT = this.t;
          this.hurtPlayer(p, e.dmg * 0.6, `${this.nameOf(e)} — чувалът`);
          if (p.dead || (p.skillT > 0 && p.hero === "mitko")) continue;
          p.bagT = e.rage ? 1.8 : 1.4;
          p.bagE = e;
          p.invulnT = Math.max(p.invulnT, p.bagT);
          this.fx.push([FX.text, Math.round(p.x), Math.round(p.y - 46), "🎒 В чувала!", "#ffcf6a"]);
        }
        if (!got) this.dizzy(e, 1.3);
        return false;
      }
      if (pm.move === "hops") {
        // 🦶 three big jumps one after another (the landing circles show first)
        if (e.jump) {
          this.stepJump(e, dt);
          return true;
        }
        if (pm.x >= 3 || pm.t < -2) {
          e.pending = null;
          if (e.hitT < e.chargeT0) this.dizzy(e, 1.5);
          return false;
        }
        pm.x++;
        this.startJump(e, tgt, 380, this.tele(0.85), 125, true);
        return true;
      }
      if (pm.move === "pull") {
        // the warning circle first (0.9 s), then it drags you in — only inside that circle; run out of it
        if (pm.t > 1.7) return false;
        for (const p of this.alive) {
          const d = Math.hypot(e.x - p.x, e.y - p.y);
          if (p.remote || d > PULL_R || d < e.r + 20 || (p.skillT > 0 && p.hero === "mitko")) continue;
          p.x += ((e.x - p.x) / d) * 150 * dt;
          p.y += ((e.y - p.y) / d) * 150 * dt;
        }
        if (Math.random() < dt * 12) this.fx.push([FX.boom, Math.round(e.x), Math.round(e.y), 90, 6]);
        if (pm.t > 0) return false;
        e.pending = null;
        return false;
      }
      if (pm.move === "mustache") {
        // spins and walks after you (the halves move themselves in stepProjs)
        if (pm.t <= 0) {
          e.pending = null;
          return false;
        }
        const dx = tgt.x - e.x;
        const dy = tgt.y - e.y;
        const l = Math.hypot(dx, dy) || 1;
        const k = (pm.t > (e.rage ? 4.5 : 3.5) - MUSTACHE_WIND ? 0.15 : 0.62) * (e.slowT > 0 ? 0.6 : 1) * (1 - e.chronoK);
        e.x += (dx / l) * e.speed * k * dt;
        e.y += (dy / l) * e.speed * k * dt;
        if (Math.abs(dx) > 0.15) e.face = dx < 0 ? -1 : 1;
        return true;
      }
      if (pm.move === "trail") {
        if (pm.t > 0) return false;
        e.pending = null;
        return false;
      }
      if (pm.move === "root") {
        if (pm.t > 0) return false;
        e.pending = null;
        this.fx.push([FX.boom, Math.round(pm.x), Math.round(pm.y), 75, 6]);
        for (const p of this.alive) {
          if (dist2(p.x, p.y, pm.x, pm.y) > (75 + PLAYER_R) ** 2) continue;
          if (!(p.skillT > 0 && p.hero === "mitko")) p.rootT = 2;
          this.hurtPlayer(p, e.dmg * 0.5, `${this.nameOf(e)} — вкопаване`);
          this.fx.push([FX.text, Math.round(p.x), Math.round(p.y - 40), "🕸️", "#c8a8ff"]);
        }
        return false;
      }
      if (pm.move === "spiral") {
        // stands and spins arms of shots (x = angle, y = shot timer)
        pm.y -= dt;
        if (pm.y <= 0) {
          pm.y = e.rage ? 0.07 : 0.09;
          pm.x += 0.23;
          const arms = e.rage ? 4 : 3;
          for (let k = 0; k < arms; k++) {
            const a = pm.x + (k * Math.PI * 2) / arms;
            this.enemyShot(e, Math.cos(a), Math.sin(a), 175, PK.ebolt, 11, 4);
          }
        }
        if (pm.t > 0) return true;
        e.pending = null;
        return false;
      }
      if (pm.t > 0) return pm.move === "leap" || pm.move === "nova";
      e.pending = null;
      if (pm.move === "leap") {
        e.x = pm.x;
        e.y = pm.y;
        this.fx.push([FX.boom, Math.round(pm.x), Math.round(pm.y), 110, 5]);
        let hit = false;
        for (const p of this.alive)
          if (dist2(p.x, p.y, pm.x, pm.y) < (110 + PLAYER_R) ** 2) {
            hit = true;
            this.hurtPlayer(p, e.dmg * (this.wave <= 10 ? 1 : 1.3), `${this.nameOf(e)} — скок`);
          }
        if (!hit) this.dizzy(e, 1.2);
      } else if (pm.move === "nova") {
        this.fx.push([FX.boom, Math.round(e.x), Math.round(e.y), 210, 3]);
        for (const p of this.alive) if (dist2(p.x, p.y, e.x, e.y) < (210 + PLAYER_R) ** 2) this.hurtPlayer(p, e.dmg * 1.5, `${this.nameOf(e)} — взрив`);
      } else if (pm.move === "blink") {
        this.fx.push([FX.boom, Math.round(e.x), Math.round(e.y), 70, 7]);
        e.x = pm.x;
        e.y = pm.y;
        this.fx.push([FX.boom, Math.round(e.x), Math.round(e.y), 80, 7]);
        for (const p of this.alive) if (dist2(p.x, p.y, e.x, e.y) < (80 + PLAYER_R) ** 2) this.hurtPlayer(p, e.dmg, `${this.nameOf(e)} — изскочи до теб`);
        const n = e.rage ? 20 : 14;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2;
          this.enemyShot(e, Math.cos(a), Math.sin(a), 200, PK.ebolt, 11);
        }
      }
      return false;
    }
    e.exT -= dt;
    if (e.exT > 0) return false;
    // never two spells too close together, never more than two dangers of its own at once
    e.hz = e.hz.filter((h) => h > this.t);
    if (this.t - e.lastCast < SPELL_GAP || e.hz.length >= 2) {
      e.exT = 0.3;
      return false;
    }
    // the first bosses cast less often (you learn them first)
    e.exT = ((e.rage ? 4 : 6.5) + rand(0, 1.5) + (this.wave <= 10 ? 2.5 : 0)) * (D >= 7 ? 0.5 : 1) * (D >= 10 ? 0.7 : 1) * (e.fightT > TIME_RAGE ? 0.6 : 1);
    const spells = BOSS_SPELLS[e.type] ?? [];
    const coop = this.alive.length >= 2 && e.phase >= 2 && !e.coop && Math.random() < 0.3;
    const move: BossMove = coop ? pickOne(["mark", "share"] as BossMove[]) : pickOne(e.moves);
    e.lastCast = this.t;
    if (HAZ[move]) e.hz.push(this.t + HAZ[move]);
    const name = spells.find((m) => m[0] === move)?.[1] || DIFF_SPELL_NAMES[move] || "💥";
    this.fx.push([FX.text, Math.round(e.x), Math.round(e.y - e.r - 24), `${name}!`, "#ff8a6a"]);
    switch (move) {
      case "spiral":
        e.pending = { move, t: e.rage ? 3 : 2.4, x: Math.random() * 6, y: 0 };
        return true;
      case "blink": {
        const a = Math.random() * Math.PI * 2;
        const x = tgt.x + Math.cos(a) * 200;
        const y = tgt.y + Math.sin(a) * 200;
        const T = this.tele(0.9);
        e.pending = { move, t: T, x, y };
        this.marks.push({ kind: MK.leap, x, y, r: 80, p: 0, t: T, a: T });
        return false;
      }
      case "wall": {
        // a row of shots across your way with one gap — find it
        const ddx = tgt.x - e.x;
        const ddy = tgt.y - e.y;
        const dl = Math.hypot(ddx, ddy) || 1;
        const ux = ddx / dl;
        const uy = ddy / dl;
        const cx = tgt.x - ux * 420;
        const cy = tgt.y - uy * 420;
        const n = 19;
        const gap = Math.floor(rand(3, n - 5));
        const walls = e.rage ? 2 : 1;
        for (let w = 0; w < walls; w++) {
          for (let i = 0; i < n; i++) {
            if (i >= gap + w * 3 - 1 && i <= gap + w * 3 + 1) continue;
            const off = (i - (n - 1) / 2) * 42;
            this.enemyShot({ x: cx - uy * off - ux * w * 160, y: cy + ux * off - uy * w * 160 }, ux, uy, 170, PK.eball, 13, 5.5);
          }
        }
        return false;
      }
      case "acid":
        for (let i = 0; i < (e.rage ? 9 : 6); i++) {
          const t = 1.2 + i * 0.12;
          this.marks.push({ kind: MK.acid, x: tgt.x + rand(-200, 200), y: tgt.y + rand(-160, 160), r: 58, p: 0, t, a: t });
        }
        return false;
      case "leap": {
        const T = this.tele(1.1);
        e.pending = { move, t: T, x: tgt.x, y: tgt.y };
        this.marks.push({ kind: MK.leap, x: tgt.x, y: tgt.y, r: 110, p: 0, t: T, a: T });
        return true;
      }
      case "nova": {
        const T = this.tele(1.3);
        e.pending = { move, t: T, x: e.x, y: e.y };
        this.marks.push({ kind: MK.nova, x: e.x, y: e.y, r: 210, p: 0, t: T, a: T });
        return true;
      }
      case "mark":
      case "share": {
        // 🎯 co-op: one of you is marked (get away from the others) / 🤝 a shared circle (stand in it together)
        const ps = this.alive;
        const pi = this.players.indexOf(pickOne(ps));
        const p = this.players[pi]!;
        const T = 3;
        const m: Mark = { kind: move === "mark" ? MK.target : MK.share, x: p.x, y: p.y, r: move === "mark" ? 170 : 150, p: 0, t: T, a: T };
        this.marks.push(m);
        e.coop = { k: move, t: T, pi, x: p.x, y: p.y, m };
        this.fx.push([FX.text, Math.round(p.x), Math.round(p.y - 50), move === "mark" ? "🎯 Бягай от другите!" : "🤝 Застанете тук заедно!", "#ffcf6a"]);
        return false;
      }
      case "firering": {
        // a ring of fire that closes in on you — dash through it
        const n = e.rage ? 30 : 24;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2;
          const sx = tgt.x + Math.cos(a) * 430;
          const sy = tgt.y + Math.sin(a) * 430;
          this.enemyShot({ x: sx, y: sy }, -Math.cos(a), -Math.sin(a), 150, PK.eball, 13, 4.2);
        }
        return false;
      }
      case "meteors":
        for (let i = 0; i < (e.rage ? 12 : 8); i++) this.marks.push({ kind: MK.hail, x: tgt.x + rand(-220, 220), y: tgt.y + rand(-170, 170), r: 48, p: 0, t: 1 + i * 0.1, a: 1 + i * 0.1 });
        return false;
      case "shield":
        e.shieldT = e.rage ? 5 : 4;
        return false;
      case "summon": {
        // its own kind of helpers (wolves for the wolf king, rats for the plague…)
        const own = BOSS_SUMMON[e.type];
        const mix = own ? [own] : this.waveMix.length ? this.waveMix : (["zombie"] as EnemyId[]);
        const n = Math.round((6 + this.wave * 0.3) * (1 + 0.4 * (this.pf - 1)));
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2;
          this.spawn(pickOne(mix), tgt.x + Math.cos(a) * 340, tgt.y + Math.sin(a) * 340);
        }
        return false;
      }
      case "barrage": {
        // a fan of its own shots straight at you
        const kind = BOSS_SHOT[e.type] ?? PK.eball;
        const n = e.rage ? 9 : 7;
        const base = Math.atan2(tgt.y - e.y, tgt.x - e.x);
        for (let i = 0; i < n; i++) {
          const a = base + (i - (n - 1) / 2) * 0.13;
          this.enemyShot(e, Math.cos(a), Math.sin(a), (kind === PK.tornado ? 150 : 250) * (D >= 10 ? 1.25 : 1), kind, kind === PK.rock ? 16 : 13);
        }
        return false;
      }
      case "dash3":
        e.pending = { move, t: 4.2, x: 0, y: 0 };
        e.chargeT0 = this.t;
        return true;
      case "mustache": {
        // 🥨 the two halves of the mustache spread out and spin round him (rage: 3 of them, faster, longer)
        const t = e.rage ? 4.5 : 3.5;
        e.pending = { move, t, x: 0, y: 0 };
        this.marks.push({ kind: MK.nova, x: e.x, y: e.y, r: MUSTACHE_R + 45, p: 0, t: MUSTACHE_WIND, a: MUSTACHE_WIND });
        const n = e.rage ? 3 : 2;
        const a0 = Math.random() * Math.PI * 2;
        for (let i = 0; i < n; i++) {
          this.enemyShot(e, 0, 0, 0, PK.mustache, 16, t);
          const q = this.projs[this.projs.length - 1]!;
          q.r = 44;
          q.follow = e;
          q.d = [a0 + (i / n) * Math.PI * 2, MUSTACHE_R + (e.rage ? 30 : 0), e.rage ? 7.5 : 6, MUSTACHE_WIND, 0];
          q.a = q.d[0]!;
        }
        return true;
      }
      case "broom":
        e.pending = { move, t: 9, x: 0, y: 0 };
        e.chargeT0 = this.t;
        return true;
      case "jars": {
        // 🫙 jars at you and where you're going
        const n = e.rage ? 7 : 5;
        for (let i = 0; i < n; i++) {
          const t = 1 + i * 0.16;
          const lead = i === 0 ? 0 : 1;
          const x = tgt.x + tgt.dirX * 160 * lead * Math.random() + rand(-150, 150) * (i ? 1 : 0.2);
          const y = tgt.y + tgt.dirY * 160 * lead * Math.random() + rand(-120, 120) * (i ? 1 : 0.2);
          this.marks.push({ kind: MK.jar, x, y, r: 54, p: 0, t, a: t, dmg: e.dmg * 0.7 });
        }
        return false;
      }
      case "hoe": {
        // ⛏️ a long strip in front of her (enraged: a fan of three), then she slams it down
        const T = this.tele(1.05);
        const base = Math.atan2(tgt.y - e.y, tgt.x - e.x);
        const lines = e.rage ? [-0.5, 0, 0.5] : [0];
        for (const o of lines) this.marks.push({ kind: MK.hoe, x: e.x, y: e.y, r: 40, p: 0, t: T, a: base + o, d: T, dmg: e.dmg * 1.25 });
        e.pending = { move, t: T, x: 0, y: 0 };
        return true;
      }
      case "sack": {
        const dx = tgt.x - e.x;
        const dy = tgt.y - e.y;
        const l = Math.hypot(dx, dy) || 1;
        const reach = Math.min(l, 150);
        const x = e.x + (dx / l) * reach;
        const y = e.y + (dy / l) * reach;
        const T = this.tele(1);
        e.pending = { move, t: T, x, y };
        this.marks.push({ kind: MK.leap, x, y, r: 115, p: 0, t: T, a: T });
        return true;
      }
      case "hops":
        e.pending = { move, t: 7, x: 0, y: 0 };
        e.chargeT0 = this.t;
        return true;
      case "pull":
        e.pending = { move, t: 2.6, x: 0, y: 0 };
        this.marks.push({ kind: MK.nova, x: e.x, y: e.y, r: PULL_R, p: 0, t: 0.9, a: 0.9 });
        return false;
      case "root": {
        const T = this.tele(0.95);
        e.pending = { move, t: T, x: tgt.x, y: tgt.y };
        this.marks.push({ kind: MK.leap, x: tgt.x, y: tgt.y, r: 75, p: 0, t: T, a: T });
        return false;
      }
      case "drain": {
        // a red beam: hurts you (2026-12-06, owner: it no longer heals the boss)
        let best: Player | null = null;
        for (const p of this.alive) if (dist2(p.x, p.y, e.x, e.y) < 460 * 460 && (!best || dist2(p.x, p.y, e.x, e.y) < dist2(best.x, best.y, e.x, e.y))) best = p;
        if (!best) return false;
        this.fx.push([FX.bolt, Math.round(e.x), Math.round(e.y), Math.round(best.x), Math.round(best.y)]);
        this.fx.push([FX.boom, Math.round(best.x), Math.round(best.y), 50, 7]);
        this.hurtPlayer(best, e.dmg * 0.9, `${this.nameOf(e)} — изсмукване`);
        return false;
      }
      case "trail":
        e.pending = { move, t: 4, x: 0, y: 0 };
        return false;
      case "clones": {
        const t = BOSS_CLONE[e.type] ?? BOSS_SUMMON[e.type] ?? "ghost";
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * Math.PI * 2;
          this.spawn(t, e.x + Math.cos(a) * 90, e.y + Math.sin(a) * 90, { elite: true });
        }
        this.fx.push([FX.boom, Math.round(e.x), Math.round(e.y), 110, 7]);
        return false;
      }
      case "quake":
        // three rings of falling rocks around it, one after another
        for (let k = 0; k < 3; k++) {
          const R = 130 + k * 120;
          const n = 8 + k * 4;
          for (let i = 0; i < n; i++) {
            const a = (i / n) * Math.PI * 2 + k * 0.3;
            const t = 0.9 + k * 0.45;
            this.marks.push({ kind: MK.hail, x: e.x + Math.cos(a) * R, y: e.y + Math.sin(a) * R, r: 44, p: 0, t, a: t });
          }
        }
        return false;
    }
    return false;
  }

  private bossAI(e: Enemy, tgt: Player, dx: number, dy: number, dist: number, dt: number) {
    if (this.bossExtras(e, tgt, dt)) return;
    if (e.rage) {
      // enraged: its own attacks come faster too
      e.ai -= dt * 0.5;
      e.ai2 -= dt * 0.5;
    }
    const sp = e.speed * (e.slowT > 0 ? 0.6 : 1) * (1 - e.chronoK);
    if (Math.abs(dx) > 0.15) e.face = dx < 0 ? -1 : 1;
    const walk = (k = 1) => {
      e.x += dx * sp * k * dt;
      e.y += dy * sp * k * dt;
    };
    const charge = (every: number, speed = 560) => {
      // 0 walk → 1 aim (a warning line) → 2 charge
      if (e.state === 0 && e.ai <= 0) {
        e.state = 1;
        e.ai = 0.8;
        e.chargeT0 = dist < 650 ? this.t : -1;
        e.tx = dx;
        e.ty = dy;
        this.marks.push({ kind: MK.charge, x: e.x, y: e.y, r: e.r, p: 0, t: 0.8, a: Math.atan2(dy, dx) });
        return true;
      }
      if (e.state === 1) {
        if (e.ai <= 0) {
          e.state = 2;
          e.ai = 0.75;
        }
        return true;
      }
      if (e.state === 2) {
        e.x += e.tx * speed * dt;
        e.y += e.ty * speed * dt;
        if (e.ai <= 0) {
          e.state = 0;
          e.ai = every;
          if (e.chargeT0 >= 0 && e.hitT < e.chargeT0) this.dizzy(e, 1.5);
        }
        return true;
      }
      return false;
    };
    const ring = (n: number, speed: number, kind: number, dmg: number, off = 0) => {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + off;
        this.enemyShot(e, Math.cos(a), Math.sin(a), speed, kind, dmg);
      }
    };
    const fan = (n: number, spread: number, speed: number, kind: number, dmg: number) => {
      const base = Math.atan2(dy, dx);
      for (let i = 0; i < n; i++) {
        const a = base + (i - (n - 1) / 2) * spread;
        this.enemyShot(e, Math.cos(a), Math.sin(a), speed, kind, dmg);
      }
    };
    e.ai2 -= dt;
    switch (e.type) {
      case "mimic": {
        // hops at you; its tongue lashes out and pulls you in; spits fake coins
        if (e.state === 1) {
          if (e.ai <= 0) {
            e.state = 0;
            e.ai = e.rage ? 2.2 : 3.2;
            // hits only along the line it showed: within the tongue's length and ~40 px of it
            const rx = tgt.x - e.x;
            const ry = tgt.y - e.y;
            const along = rx * e.tx + ry * e.ty;
            const side = Math.abs(rx * e.ty - ry * e.tx);
            this.fx.push([FX.bolt, Math.round(e.x), Math.round(e.y), Math.round(e.x + e.tx * TONGUE), Math.round(e.y + e.ty * TONGUE)]);
            if (along > 0 && along < TONGUE + PLAYER_R && side < 38) {
              this.hurtPlayer(tgt, e.dmg * 0.7, "Мимикът — езикът");
              if (!tgt.remote && !tgt.dead) {
                tgt.x += (e.x - tgt.x) * 0.45;
                tgt.y += (e.y - tgt.y) * 0.45;
              }
              this.fx.push([FX.text, Math.round(tgt.x), Math.round(tgt.y - 40), "👅", "#ff6a8a"]);
            }
          }
          return;
        }
        const hop = Math.max(0, Math.sin(this.t * 5 + e.id));
        walk(0.4 + hop * 1.4);
        if (e.ai <= 0 && dist < TONGUE - 30) {
          e.state = 1;
          e.ai = 0.6;
          e.tx = dx;
          e.ty = dy;
          this.marks.push({ kind: MK.tongue, x: e.x, y: e.y, r: 38, p: 0, t: 0.6, a: Math.atan2(dy, dx) });
          this.fx.push([FX.text, Math.round(e.x), Math.round(e.y - e.r - 20), "👅!", "#ff6a8a"]);
        }
        if (e.ai2 <= 0) {
          e.ai2 = e.rage ? 3.5 : 5;
          ring(12, 190, PK.eball, 12, Math.random());
        }
        return;
      }
      case "karak":
        if (charge(3.8)) return;
        walk();
        return;
      case "mora": {
        if (dist < 240) walk(-1);
        else if (dist > 320) walk();
        else {
          e.x += -dy * sp * 0.6 * dt;
          e.y += dx * sp * 0.6 * dt;
        }
        if (e.ai <= 0) {
          e.ai = 2.3;
          e.state = (e.state + 1) % 4;
          ring(16, 170, PK.ebolt, 10, e.state * 0.2);
          if (e.state === 0) for (let i = 0; i < 6; i++) this.spawn("bat", e.x + rand(-60, 60), e.y + rand(-60, 60));
        }
        return;
      }
      case "lamia":
        walk();
        if (e.ai <= 0) {
          e.ai = 2;
          fan(5, 0.22, 230, PK.eball, 14);
        }
        return;
      case "zmey": {
        if (charge(5.5)) return;
        // circles around its target and spits fire
        const ang = Math.atan2(e.y - tgt.y, e.x - tgt.x) + dt * 0.9;
        const r = dist + (300 - dist) * Math.min(1, dt * 1.5);
        const mx = tgt.x + Math.cos(ang) * r - e.x;
        const my = tgt.y + Math.sin(ang) * r - e.y;
        const ml = Math.hypot(mx, my) || 1;
        const step = Math.min(ml, sp * 2.2 * dt);
        e.x += (mx / ml) * step;
        e.y += (my / ml) * step;
        if (e.ai2 <= 0) {
          e.ai2 = 2.2;
          fan(3, 0.18, 260, PK.eball, 16);
        }
        return;
      }
      case "hala":
        // a storm: drifts after you, sends whirlwinds and hail
        walk(0.8);
        if (e.ai <= 0) {
          e.ai = 1.6;
          this.enemyShot(e, dx, dy, 90, PK.tornado, 12, 6);
        }
        if (e.ai2 <= 0) {
          e.ai2 = 4;
          for (let i = 0; i < 7; i++) this.marks.push({ kind: MK.hail, x: tgt.x + rand(-220, 220), y: tgt.y + rand(-180, 180), r: 44, p: 0, t: 1.1 + i * 0.08, a: 1.1 + i * 0.08 });
        }
        return;
      case "chuma":
        // the plague: slow, leaves poison, brings rats
        walk(0.9);
        if (e.ai <= 0) {
          e.ai = 1.8;
          this.enemyShot(e, 0, 0, 0, PK.poison, 8, 7);
          fan(3, 0.3, 190, PK.ebolt, 10);
        }
        if (e.ai2 <= 0) {
          e.ai2 = 6;
          for (let i = 0; i < 8; i++) this.spawn("rat", e.x + rand(-80, 80), e.y + rand(-80, 80));
        }
        return;
      case "wolfking":
        if (e.ai2 <= 0) {
          e.ai2 = 7;
          for (let i = 0; i < 6; i++) {
            const a = (i / 6) * Math.PI * 2;
            this.spawn("wolf", tgt.x + Math.cos(a) * 420, tgt.y + Math.sin(a) * 420);
          }
          this.fx.push([FX.text, Math.round(e.x), Math.round(e.y - 50), "🐺 Ауууу!", "#ff8a6a"]);
        }
        if (charge(3, 640)) return;
        walk();
        return;
      case "vampking":
        // blinks next to you, then a fan of bats
        if (e.ai <= 0) {
          e.ai = 4.2;
          this.fx.push([FX.boom, Math.round(e.x), Math.round(e.y), 60, 7]);
          const a = Math.random() * Math.PI * 2;
          e.x = tgt.x + Math.cos(a) * 260;
          e.y = tgt.y + Math.sin(a) * 260;
          this.fx.push([FX.boom, Math.round(e.x), Math.round(e.y), 60, 7]);
          e.ai2 = 0.6;
          e.state = 1;
        }
        if (e.state === 1 && e.ai2 <= 0) {
          e.state = 0;
          fan(9, 0.16, 250, PK.batshot, 14);
        }
        walk(0.7);
        return;
      case "ispolin":
        // the giant: slow, stamps the ground (a ring of rocks) and throws boulders at you
        walk(0.9);
        if (e.ai <= 0) {
          e.ai = 3.4;
          this.fx.push([FX.boom, Math.round(e.x), Math.round(e.y + 20), 140, 5]);
          ring(14, 210, PK.rock, 16, Math.random());
        }
        if (e.ai2 <= 0) {
          e.ai2 = 5;
          for (let i = 0; i < 5; i++) this.marks.push({ kind: MK.hail, x: tgt.x + rand(-150, 150), y: tgt.y + rand(-120, 120), r: 50, p: 0, t: 1.2 + i * 0.12, a: 1.2 + i * 0.12 });
        }
        return;
      case "samqueen":
        // the samodiva queen: dances around, blinks, a ring of thorns, calls the юди
        e.x += -dy * sp * dt + dx * sp * 0.3 * dt;
        e.y += dx * sp * dt + dy * sp * 0.3 * dt;
        if (e.ai <= 0) {
          e.ai = 2.6;
          ring(18, 180, PK.ebolt, 11, this.t);
        }
        if (e.ai2 <= 0) {
          e.ai2 = 8;
          this.fx.push([FX.boom, Math.round(e.x), Math.round(e.y), 60, 4]);
          const a = Math.random() * Math.PI * 2;
          e.x = tgt.x + Math.cos(a) * 300;
          e.y = tgt.y + Math.sin(a) * 300;
          for (let i = 0; i < 4; i++) this.spawn("yuda", e.x + rand(-60, 60), e.y + rand(-60, 60));
        }
        return;
      case "swampking":
        walk(0.8);
        if (e.ai <= 0) {
          e.ai = 1.6;
          this.enemyShot({ x: e.x + rand(-60, 60), y: e.y + rand(-40, 40) }, 0, 0, 0, PK.poison, 9, 8);
          fan(7, 0.15, 200, PK.ebolt, 11);
        }
        if (e.ai2 <= 0) {
          e.ai2 = 10;
          for (let i = 0; i < 3; i++) this.spawn("blatnik", e.x + rand(-80, 80), e.y + rand(-80, 80));
        }
        return;
      case "kukerchief":
        if (e.ai2 <= 0) {
          e.ai2 = 9;
          const n = 10;
          for (let i = 0; i < n; i++) {
            const a = (i / n) * Math.PI * 2;
            this.spawn("kuker", tgt.x + Math.cos(a) * 380, tgt.y + Math.sin(a) * 380);
          }
          // the bells: a shock wave of fire balls
          ring(20, 170, PK.eball, 12, 0);
        }
        if (charge(3.2, 600)) return;
        walk();
        return;
      case "ghostking": {
        // drifts through everything and spins a spiral of ghost bolts
        walk(0.7);
        e.tx += dt;
        if (e.tx > 0.22 && Math.sin(this.t * 0.8) > -0.2) {
          e.tx = 0;
          const a = this.t * 3.1;
          for (let k = 0; k < 3; k++) this.enemyShot(e, Math.cos(a + (k * Math.PI * 2) / 3), Math.sin(a + (k * Math.PI * 2) / 3), 170, PK.ebolt, 10);
        }
        if (e.ai2 <= 0) {
          e.ai2 = 7;
          for (let i = 0; i < 6; i++) this.spawn("ghost", e.x + rand(-80, 80), e.y + rand(-80, 80));
        }
        return;
      }
      case "babakriva": {
        // 🧹 Баба Кукуруз: waddles after you and lobs jars of pickles
        walk(0.85);
        if (e.ai2 <= 0) {
          e.ai2 = e.rage ? 2.2 : 3.2;
          const n = e.rage ? 3 : 2;
          for (let i = 0; i < n; i++) {
            const t = 0.95 + i * 0.2;
            this.marks.push({ kind: MK.jar, x: tgt.x + rand(-90, 90) + tgt.dirX * 70, y: tgt.y + rand(-70, 70) + tgt.dirY * 70, r: 46, p: 0, t, a: t, dmg: e.dmg * 0.55 });
          }
          if (Math.random() < 0.35) this.fx.push([FX.text, Math.round(e.x), Math.round(e.y - e.r - 20), pickOne(["🫙 На ти туршийка!", "👵 Ела при баба!", "🫙 Зимнина!"]), "#ffcf6a"]);
        }
        return;
      }
      case "torbalan": {
        // 🎒 Торбалан: gets around in short hops (the landing circle shows), throws rocks from his sack
        if (e.jump) {
          this.stepJump(e, dt);
          return;
        }
        if (e.ai2 <= 0) {
          e.ai2 = e.rage ? 5 : 7;
          fan(e.rage ? 7 : 5, 0.2, 240, PK.rock, 15);
          this.fx.push([FX.text, Math.round(e.x), Math.round(e.y - e.r - 20), pickOne(["🎒 Кой не слуша?!", "🎒 Хоп в чувала!", "👹 Хъррр!"]), "#ffcf6a"]);
        }
        if (e.ai <= 0) {
          e.ai = e.rage ? 0.35 : 0.6;
          this.startJump(e, tgt, 240, e.rage ? 0.5 : 0.62, 80, false);
          return;
        }
        return;
      }
      case "poludnitsa":
        // ☀️ Полудницата: glides after you, swings her sickle in an arc of blades, rings of sun fire
        walk(1);
        if (e.ai2 <= 0) {
          e.ai2 = e.rage ? 2.2 : 3.2;
          fan(e.rage ? 9 : 7, 0.16, 280, PK.ebolt, 13);
          if (Math.random() < 0.3) this.fx.push([FX.text, Math.round(e.x), Math.round(e.y - e.r - 20), pickOne(["🌾 Кой жъне по пладне?!", "☀️ Пече, а?", "🌾 Ще те ожъна!"]), "#ffe27a"]);
        }
        if (e.ai <= 0) {
          e.ai = 4.5;
          ring(12, 200, PK.eball, 12, this.t);
        }
        if (e.rage && charge(5, 620)) return;
        return;
      case "goryanin":
        // 🌳 Горянинът: slow; rolls logs at you (a fan of big rocks), stamps, sends boars and bears
        walk(0.75);
        if (e.ai2 <= 0) {
          e.ai2 = e.rage ? 3 : 4.2;
          fan(e.rage ? 5 : 3, 0.24, 200, PK.rock, 18);
          this.fx.push([FX.text, Math.round(e.x), Math.round(e.y - e.r - 20), "🪵 Дървооо!", "#9ad07a"]);
        }
        if (e.ai <= 0) {
          e.ai = 6;
          this.fx.push([FX.boom, Math.round(e.x), Math.round(e.y + 20), 200, 5]);
          for (const pl of this.alive) if (dist2(pl.x, pl.y, e.x, e.y) < 200 * 200) this.hurtPlayer(pl, e.dmg * 0.8, `${this.nameOf(e)} — тропот`);
          if (Math.random() < 0.5) for (let i = 0; i < 2; i++) this.spawn("bear", e.x + rand(-100, 100), e.y + rand(-100, 100));
        }
        return;
      case "noshtnitsa":
        // 🌑 Нощницата: fast, throws shadow bolts, every few seconds vanishes and comes out right next to you
        walk(1.05);
        if (e.ai2 <= 0) {
          e.ai2 = e.rage ? 1.8 : 2.6;
          fan(5, 0.18, 250, PK.batshot, 11);
        }
        if (e.ai <= 0) {
          e.ai = e.rage ? 4 : 5.5;
          // telegraphed: a dark circle where she will be, 0.8 s
          const a = Math.random() * Math.PI * 2;
          const x = tgt.x + Math.cos(a) * 150;
          const y = tgt.y + Math.sin(a) * 150;
          this.marks.push({ kind: MK.nova, x, y, r: 110, p: 0, t: 0.8, a: 0.8 });
          e.tx = x;
          e.ty = y;
          e.vy = 0.8;
        }
        if (e.vy > 0) {
          e.vy -= dt;
          if (e.vy <= 0) {
            e.x = e.tx;
            e.y = e.ty;
            this.fx.push([FX.boom, Math.round(e.x), Math.round(e.y), 110, 7]);
            for (const pl of this.alive) if (dist2(pl.x, pl.y, e.x, e.y) < 110 * 110) this.hurtPlayer(pl, e.dmg, `${this.nameOf(e)} — изскача от мрака`);
          }
        }
        return;
      case "pesoglavets":
        // 🐕 Песоглавецът: howls for wolves, charges, throws bones
        if (e.ai2 <= 0) {
          e.ai2 = e.rage ? 6 : 8;
          this.fx.push([FX.text, Math.round(e.x), Math.round(e.y - e.r - 20), "🐕 АУУУУУ!", "#ff8a6a"]);
          for (let i = 0; i < 3 + this.pf; i++) this.spawn("wolf", e.x + rand(-120, 120), e.y + rand(-120, 120));
        }
        if (e.ai <= 0) {
          e.ai = 3.4;
          fan(e.rage ? 5 : 3, 0.2, 260, PK.rock, 14);
        }
        if (charge(e.rage ? 3.5 : 4.5, 600)) return;
        walk();
        return;
      case "kralimarko":
        // 🥨 Крали Марко: throws his mace (боздуган) at you, every now and then a hero's charge
        if (e.ai2 <= 0) {
          e.ai2 = e.rage ? 3 : 4.5;
          fan(e.rage ? 5 : 3, 0.22, 260, PK.rock, 16);
          this.fx.push([FX.text, Math.round(e.x), Math.round(e.y - e.r - 20), "🔨 Дръж!", "#ffcf6a"]);
        }
        if (charge(5, 540)) return;
        walk();
        return;
      case "bearking":
        if (e.ai2 <= 0) {
          e.ai2 = 6;
          // the roar: pushes and hurts everyone close
          this.fx.push([FX.boom, Math.round(e.x), Math.round(e.y), 220, 5]);
          this.fx.push([FX.text, Math.round(e.x), Math.round(e.y - 60), "🐻 РРРРААА!", "#ff8a6a"]);
          for (const pl of this.alive) if (dist2(pl.x, pl.y, e.x, e.y) < 220 * 220) this.hurtPlayer(pl, e.dmg * 0.8, `${this.nameOf(e)} — рев`);
          if (Math.random() < 0.5) for (let i = 0; i < 2; i++) this.spawn("bear", e.x + rand(-100, 100), e.y + rand(-100, 100));
        }
        if (charge(4, 520)) return;
        walk();
        return;
      // ── the missions' giants ──
      case "velikan":
        // the Balkan giant: stamps (a ring of rocks), boulders from the sky, charges when enraged
        if (e.rage && charge(5, 480)) return;
        walk(0.9);
        if (e.ai <= 0) {
          e.ai = 3;
          this.fx.push([FX.boom, Math.round(e.x), Math.round(e.y + 20), 170, 5]);
          ring(18, 220, PK.rock, 18, Math.random());
        }
        if (e.ai2 <= 0) {
          e.ai2 = 4.5;
          for (let i = 0; i < 7; i++) this.marks.push({ kind: MK.hail, x: tgt.x + rand(-170, 170), y: tgt.y + rand(-130, 130), r: 56, p: 0, t: 1.2 + i * 0.12, a: 1.2 + i * 0.12 });
        }
        return;
      case "gorskicar":
        // the forest king: charges through the trees, thorns, his wolves
        if (e.ai2 <= 0) {
          e.ai2 = 6;
          for (let i = 0; i < 4 + this.pf; i++) this.spawn("wolf", e.x + rand(-90, 90), e.y + rand(-90, 90));
          fan(11, 0.13, 260, PK.ebolt, 13);
        }
        if (charge(3.4, 620)) return;
        walk();
        return;
      case "blatnamaika":
        // the swamp mother: poison everywhere, a fan of slime, her children
        walk(0.6);
        if (e.ai <= 0) {
          e.ai = 1.4;
          for (let i = 0; i < 2; i++) this.enemyShot({ x: tgt.x + rand(-160, 160), y: tgt.y + rand(-120, 120) }, 0, 0, 0, PK.poison, 10, 7);
          fan(9, 0.14, 210, PK.ebolt, 12);
        }
        if (e.ai2 <= 0) {
          e.ai2 = 9;
          for (let i = 0; i < 3; i++) this.spawn("blatnik", e.x + rand(-100, 100), e.y + rand(-100, 100));
          for (let i = 0; i < 6; i++) this.spawn("zombie", e.x + rand(-140, 140), e.y + rand(-140, 140));
        }
        return;
      case "ognenzmey":
        // 🔥 Странджа: rings of fire balls, burning stones from the sky, fire spirits; charges when enraged
        if (e.rage && charge(4.5, 560)) return;
        walk(0.9);
        if (e.ai <= 0) {
          e.ai = 2.2;
          ring(16, 210, PK.eball, 13, this.t * 0.9);
        }
        if (e.ai2 <= 0) {
          e.ai2 = 5;
          for (let i = 0; i < 6; i++) this.marks.push({ kind: MK.hail, x: tgt.x + rand(-170, 170), y: tgt.y + rand(-130, 130), r: 52, p: 0, t: 1.15 + i * 0.12, a: 1.15 + i * 0.12 });
          if (Math.random() < 0.5) for (let i = 0; i < 2 + this.pf; i++) this.spawn("firespirit", e.x + rand(-100, 100), e.y + rand(-100, 100));
        }
        return;
      case "peshtenkral":
        // 🕯️ Родопите: rock rings, stalactites falling round you, spiders and bats from the dark
        walk(0.8);
        if (e.ai <= 0) {
          e.ai = 3;
          this.fx.push([FX.boom, Math.round(e.x), Math.round(e.y + 20), 180, 5]);
          ring(14, 230, PK.rock, 16, Math.random());
        }
        if (e.ai2 <= 0) {
          e.ai2 = 4.2;
          for (let i = 0; i < 8; i++) this.marks.push({ kind: MK.hail, x: tgt.x + rand(-190, 190), y: tgt.y + rand(-150, 150), r: 46, p: 0, t: 1.0 + i * 0.1, a: 1.0 + i * 0.1 });
        }
        e.tx += dt;
        if (e.tx > 9) {
          e.tx = 0;
          for (let i = 0; i < 3; i++) this.spawn("spider", e.x + rand(-120, 120), e.y + rand(-120, 120));
          for (let i = 0; i < 6 + this.pf * 2; i++) this.spawn("bat", e.x + rand(-160, 160), e.y + rand(-160, 160));
        }
        return;
      case "morskicar":
        // 🌊 Черноморието: fans of sea water, whirlpools round you, the drowned come out of the sea
        walk(0.9);
        if (e.ai <= 0) {
          e.ai = 1.8;
          fan(9, 0.14, 240, PK.ebolt, 12);
        }
        if (e.ai2 <= 0) {
          e.ai2 = 6;
          for (const pl of this.alive) this.enemyShot({ x: pl.x + rand(-140, 140), y: pl.y + rand(-110, 110), type: e.type }, 0, 0, 0, PK.tornado, 12, 6);
        }
        e.tx += dt;
        if (e.tx > 9) {
          e.tx = 0;
          for (let i = 0; i < 3; i++) this.spawn("blatnik", e.x + rand(-140, 140), e.y + rand(-140, 140));
          for (let i = 0; i < 4; i++) this.spawn("zombie", e.x + rand(-160, 160), e.y + rand(-160, 160));
        }
        return;
      case "ledenvelikan":
        // the ice giant: rings of ice, ice blocks from the sky, a freezing blast
        walk(0.8);
        if (e.ai <= 0) {
          e.ai = 2.4;
          ring(22, 190, PK.ebolt, 13, this.t * 0.7);
        }
        if (e.ai2 <= 0) {
          e.ai2 = 4;
          for (let i = 0; i < 6; i++) this.marks.push({ kind: MK.hail, x: tgt.x + rand(-160, 160), y: tgt.y + rand(-120, 120), r: 50, p: 0, t: 1.1 + i * 0.1, a: 1.1 + i * 0.1 });
        }
        e.tx += dt;
        if (e.tx > 8) {
          e.tx = 0;
          e.vy = 1.4;
          this.marks.push({ kind: MK.nova, x: e.x, y: e.y, r: 260, p: 0, t: 1.4, a: 1.4 });
        }
        if (e.vy > 0) {
          e.vy -= dt;
          if (e.vy <= 0) {
            this.fx.push([FX.boom, Math.round(e.x), Math.round(e.y), 260, 4]);
            for (const pl of this.alive) if (dist2(pl.x, pl.y, e.x, e.y) < 260 * 260) this.hurtPlayer(pl, e.dmg * 1.1, `${this.nameOf(e)} — ледена вълна`);
          }
        }
        return;
    }
  }

  /* ───────── weapons ───────── */

  private nearest(x: number, y: number, maxR: number, skip?: { has(id: number): boolean }): Enemy | null {
    let best: Enemy | null = null;
    let bd = maxR * maxR;
    for (const e of this.enemies) {
      if (e.dead || e.type === "pot" || skip?.has(e.id)) continue;
      const d = dist2(e.x, e.y, x, y);
      if (d < bd) {
        bd = d;
        best = e;
      }
    }
    return best;
  }

  private within(x: number, y: number, r: number): Enemy[] {
    return this.enemies.filter((e) => !e.dead && e.type !== "pot" && dist2(e.x, e.y, x, y) < r * r);
  }

  private addProj(p: Player, kind: number, x: number, y: number, vx: number, vy: number, o: Partial<Proj> & { dmg: number; life: number; r: number }): Proj {
    const q: Proj = {
      id: this.nextId++,
      kind,
      x,
      y,
      a: Math.atan2(vy, vx),
      owner: this.players.indexOf(p),
      vx,
      vy,
      pierce: 1,
      maxLife: o.life,
      hits: new Map(),
      hitCd: 999,
      enemy: false,
      knock: 0,
      stun: 0,
      slow: 0,
      crit: 2,
      d: [],
      weapon: -1,
      dead: false,
      ...o,
    };
    this.projs.push(q);
    return q;
  }

  /** persistent things that circle the player (кобилица, пчели): keep exactly n of them */
  private keepCount(p: Player, kind: number, n: number, make: (i: number) => void) {
    const pi = this.players.indexOf(p);
    const mine = this.projs.filter((q) => !q.dead && q.owner === pi && q.kind === kind);
    if (mine.length === n) return;
    for (const q of mine) q.dead = true;
    for (let i = 0; i < n; i++) make(i);
  }

  private stepWeapons(p: Player, dt: number) {
    const pi = this.players.indexOf(p);
    for (const w of p.weapons) {
      w.t -= dt;
      const s = this.setWeapon(p, w.id, weaponStats(w.id, w.lvl));
      const cd = s.cd * Math.max(0.35, 1 - p.st.cooldown);
      const amount = s.amount + p.st.amount;
      const dmg = s.dmg * p.st.might * (w.id === HEROES[p.hero].weapon ? 1 + (p.gear.heroWeapon ?? 0) / 100 : 1);
      // the weapon's own levels × the hero's area: never more than ×2.2
      const area = Math.min(2.2, s.area * p.st.area);
      const wi = WEAPON_IDS.indexOf(w.id);
      const face = Math.atan2(p.dirY, p.dirX);

      // Тесла's evolution: a bolt from the sky every 0.5 s on top of the chains
      if (w.id === "tesla" && w.evo) {
        w.t2 -= dt;
        if (w.t2 <= 0) {
          w.t2 = 0.5;
          const near = this.within(p.x, p.y, 600);
          if (near.length) {
            const e = pickOne(near);
            this.fx.push([FX.bolt, Math.round(e.x + rand(-30, 30)), Math.round(e.y - 420), Math.round(e.x), Math.round(e.y)]);
            this.hurt(e, dmg * 1.2, p, 0, 0, 0, 2, wi);
            this.stun(e, 0.3);
          }
        }
      }
      // Кобилица: spinning while "on"; its evolution never stops
      if (w.id === "kobilitsa") {
        const n = amount + (w.evo ? 2 : 0);
        if (w.evo) this.keepCount(p, PK.kob, n, (i) => this.kob(p, i, n, s, dmg * 1.4, area * 1.2, Infinity, wi));
        if (w.evo || w.t > 0) continue;
        w.t = cd + s.dur * p.st.duration;
        for (const q of this.projs) if (q.owner === pi && q.kind === PK.kob) q.dead = true;
        for (let i = 0; i < n; i++) this.kob(p, i, n, s, dmg, area, s.dur * p.st.duration, wi);
        this.fx.push([FX.fire, pi, wi]);
        continue;
      }
      // Кошер: the bees are always out
      if (w.id === "kosher") {
        const n = Math.min(24, amount * (w.evo ? 2 : 1));
        const sp = s.speed * p.st.projSpeed;
        this.keepCount(p, PK.bee, n, (i) =>
          this.addProj(p, PK.bee, p.x, p.y, 0, 0, { dmg, pierce: 999, life: Infinity, r: 9 * area, hitCd: s.cd, slow: w.evo ? 1.5 : 0, d: [(i / n) * Math.PI * 2, sp, -1], weapon: wi }),
        );
        // keep their damage up to date (levels / might)
        for (const q of this.projs) if (q.owner === pi && q.kind === PK.bee) q.dmg = dmg;
        continue;
      }
      if (w.t > 0) continue;
      w.t = cd;
      this.fx.push([FX.fire, pi, wi]);

      switch (w.id) {
        case "tsarvul": {
          const n = amount + (w.evo ? 2 : 0);
          const tgt = this.nearest(p.x, p.y, 650);
          const base = tgt ? Math.atan2(tgt.y - p.y, tgt.x - p.x) : face;
          for (let i = 0; i < n; i++) {
            const a = w.evo ? base + (i / n) * Math.PI * 2 : base + (i - (n - 1) / 2) * 0.35;
            const sp = s.speed * p.st.projSpeed;
            this.addProj(p, w.evo ? PK.bigTsarvul : PK.tsarvul, p.x, p.y, Math.cos(a) * sp, Math.sin(a) * sp, {
              dmg: dmg * (w.evo ? 1.5 : 1),
              pierce: 999,
              life: 5.5,
              r: 13 * area * (w.evo ? 1.5 : 1),
              hitCd: 0.5,
              knock: 60,
              // flies out ~1.1 s (about twice as far as before 2026-11-27), then comes back
              d: [0, 1.1 * s.dur * p.st.duration, sp],
              weapon: wi,
            });
          }
          break;
        }
        case "prase": {
          for (let i = 0; i < amount; i++) {
            const tgt = this.nearest(p.x, p.y, 600);
            const base = tgt && i === 0 ? Math.atan2(tgt.y - p.y, tgt.x - p.x) : Math.random() * Math.PI * 2;
            const sp = s.speed * p.st.projSpeed;
            this.addProj(p, w.evo ? PK.boar : PK.pig, p.x, p.y, Math.cos(base) * sp, Math.sin(base) * sp, {
              dmg: dmg * (w.evo ? 2 : 1),
              pierce: 999,
              life: s.dur * p.st.duration,
              r: 18 * area * (w.evo ? 1.6 : 1),
              hitCd: 0.6,
              knock: w.evo ? 380 : 260,
              stun: w.evo ? 0.6 : 0,
              weapon: wi,
            });
          }
          break;
        }
        case "tesla": {
          const n = amount + (w.evo ? 2 : 0);
          const jumps = Math.round(s.pierce * (w.evo ? 1.5 : 1));
          const used = new Set<number>();
          for (let i = 0; i < n; i++) {
            const near = this.within(p.x, p.y, 430 * area).filter((e) => !used.has(e.id));
            if (!near.length) break;
            near.sort((a, b) => dist2(a.x, a.y, p.x, p.y) - dist2(b.x, b.y, p.x, p.y));
            let cur = near[Math.floor(Math.random() * Math.min(4, near.length))]!;
            const pts: number[] = [Math.round(p.x), Math.round(p.y - 10)];
            for (let j = 0; j <= jumps; j++) {
              used.add(cur.id);
              pts.push(Math.round(cur.x), Math.round(cur.y));
              this.hurt(cur, dmg, p, 0, 0, 0, 2, wi);
              if (w.evo) this.stun(cur, 0.3);
              const next = this.nearest(cur.x, cur.y, 170 * area, used);
              if (!next) break;
              cur = next;
            }
            this.fx.push([FX.bolt, ...pts]);
          }
          break;
        }
        case "gaida": {
          const big = w.evo;
          this.addProj(p, big ? PK.bigRing : PK.ring, p.x, p.y, 0, 0, {
            dmg: dmg * (big ? 1.5 : 1),
            pierce: 999,
            life: s.dur,
            r: 10,
            knock: 240,
            slow: big ? 2 : 0,
            d: [150 * area * (big ? 1.5 : 1)],
            weapon: wi,
          });
          if (p.hero === "gosho" && this.setOn(p, 4)) this.sparks(p, p.x, p.y, 8, dmg * 0.6);
          break;
        }
        case "banitsa": {
          for (let i = 0; i < amount; i++) {
            const near = this.within(p.x, p.y, 420);
            const t = near.length ? pickOne(near) : null;
            const tx = t ? t.x : p.x + rand(-250, 250);
            const ty = t ? t.y : p.y + rand(-250, 250);
            this.addProj(p, PK.banitsa, p.x, p.y, 0, 0, { dmg, pierce: 999, life: s.dur, r: 14, d: [p.x, p.y, tx, ty, 70 * area, w.evo ? 1 : 0], weapon: wi });
          }
          break;
        }
        case "chesan": {
          let hit = 0;
          const r = p.auraR;
          this.grid.each(p.x, p.y, r + 20, (e) => {
            if (dist2(e.x, e.y, p.x, p.y) < (r + e.r) ** 2) {
              hit++;
              this.hurt(e, dmg, p, e.x - p.x, e.y - p.y, 40, 2, wi);
              if (p.hero === "stana" && this.setOn(p, 4) && !e.dead) {
                e.poisonT = Math.max(e.poisonT, 3);
                e.poisonD = Math.max(e.poisonD, dmg * 0.5);
                e.poisonBy = pi;
              }
            }
          });
          if (w.evo && hit) this.heal(p, 1);
          break;
        }
        case "rakia": {
          const n = amount + (w.evo ? 1 : 0);
          for (let i = 0; i < n; i++) {
            const near = this.within(p.x, p.y, 360);
            const t = near.length ? pickOne(near) : null;
            const tx = t ? t.x + rand(-20, 20) : p.x + rand(-260, 260);
            const ty = t ? t.y + rand(-20, 20) : p.y + rand(-260, 260);
            this.addProj(p, PK.bottle, p.x, p.y, 0, 0, {
              dmg,
              pierce: 999,
              life: 0.6,
              r: 8,
              d: [p.x, p.y, tx, ty, 55 * area * (w.evo ? 1.6 : 1), (s.dur + (w.evo ? 2 : 0)) * p.st.duration, w.evo ? 1 : 0],
              weapon: wi,
            });
          }
          break;
        }
        case "martenitsa": {
          const n = amount + (w.evo ? 3 : 0);
          for (let i = 0; i < n; i++) {
            const a = Math.random() * Math.PI * 2;
            const sp = s.speed * p.st.projSpeed;
            this.addProj(p, PK.mart, p.x, p.y, Math.cos(a) * sp, Math.sin(a) * sp, {
              dmg,
              pierce: s.pierce + (w.evo ? 2 : 0),
              life: s.dur * p.st.duration,
              r: 9 * area,
              crit: w.evo ? 3 : 2,
              slow: p.hero === "vela" && this.setOn(p, 2) ? 1.5 : 0,
              d: [sp, 0],
              weapon: wi,
            });
          }
          break;
        }
        case "tebeshir": {
          // thrown at the nearest enemy; bounces on to the next ones (see the hit code)
          const sp = s.speed * p.st.projSpeed;
          if (p.hero === "nikola" && this.setOn(p, 4) && ++p.ss.chalk % 5 === 0) this.setBolt(p, dmg * 2.5);
          const used = new Set<number>();
          for (let i = 0; i < amount; i++) {
            const t = this.nearest(p.x, p.y, 620, used);
            if (t) used.add(t.id);
            const a = t ? Math.atan2(t.y - p.y, t.x - p.x) : face + (i - (amount - 1) / 2) * 0.3;
            this.addProj(p, PK.chalk, p.x, p.y - 10, Math.cos(a) * sp, Math.sin(a) * sp, {
              dmg,
              pierce: s.pierce + (w.evo ? 3 : 0),
              life: s.dur * p.st.duration,
              r: 8 * area,
              knock: 40,
              d: [w.evo ? 1 : 0],
              weapon: wi,
            });
          }
          break;
        }
        case "cherpak": {
          // 🥄 thrown straight at the nearest enemies, spinning through everyone on the way
          const sp = s.speed * p.st.projSpeed;
          const used = new Set<number>();
          for (let i = 0; i < amount; i++) {
            const t = this.nearest(p.x, p.y, 640, used);
            if (t) used.add(t.id);
            const a = t ? Math.atan2(t.y - p.y, t.x - p.x) : face + (i - (amount - 1) / 2) * 0.35;
            this.addProj(p, PK.ladle, p.x, p.y - 8, Math.cos(a) * sp, Math.sin(a) * sp, {
              dmg: dmg * (w.evo ? 1.3 : 1),
              pierce: w.evo ? 999 : s.pierce,
              life: s.dur * p.st.duration,
              r: (w.evo ? 19 : 13) * area,
              knock: 55,
              d: [w.evo ? 1 : 0],
              weapon: wi,
            });
          }
          break;
        }
        case "pishtov": {
          // aims at the nearest enemy (it used to shoot only where you walk); several bullets go to the next nearest ones
          const dirs = w.evo ? 8 : 1;
          const sp = s.speed * p.st.projSpeed;
          const aimed: number[] = [];
          const used = new Set<number>();
          for (let i = 0; i < amount; i++) {
            const t = this.nearest(p.x, p.y, 650, used);
            if (t) used.add(t.id);
            aimed.push(t ? Math.atan2(t.y - p.y, t.x - p.x) : face + (i - (amount - 1) / 2) * 0.12);
          }
          for (let d = 0; d < dirs; d++) {
            for (let i = 0; i < amount; i++) {
              const a = aimed[i]! + (d / dirs) * Math.PI * 2;
              this.addProj(p, PK.bullet, p.x, p.y, Math.cos(a) * sp, Math.sin(a) * sp, { dmg, pierce: s.pierce + (w.evo ? 3 : 0), life: s.dur * p.st.duration, r: 6 * area, knock: 30, weapon: wi });
            }
          }
          break;
        }
        case "sarp": {
          // a slash in front (more of them: behind, then the sides); the scythe goes all the way round
          const n = w.evo ? 1 : amount;
          for (let i = 0; i < n; i++) {
            const a = face + (i % 2 ? Math.PI : 0) + (i >= 2 ? Math.PI / 2 : 0);
            this.addProj(p, w.evo ? PK.bigSlash : PK.slash, p.x, p.y, 0, 0, {
              dmg: dmg * (w.evo ? 1.6 : 1),
              pierce: 999,
              life: s.dur,
              r: 95 * area * (w.evo ? 1.4 : 1),
              knock: 150,
              d: [a, w.evo ? 1 : 0],
              weapon: wi,
            });
          }
          break;
        }
        case "bradva": {
          // big two-handed axes hurled at the enemies: low through the crowd, curving, spinning
          const near = this.within(p.x, p.y, 520).sort((a, b) => dist2(a.x, a.y, p.x, p.y) - dist2(b.x, b.y, p.x, p.y));
          const sp = s.speed * p.st.projSpeed;
          for (let i = 0; i < amount; i++) {
            const t = near.length ? near[Math.min(near.length - 1, i * 2 + Math.floor(Math.random() * 2))]! : null;
            const base = t ? Math.atan2(t.y - p.y, t.x - p.x) : face + (i - (amount - 1) / 2) * 0.5;
            const curve = i % 2 ? -1 : 1;
            const a = base - curve * 0.35;
            const d = t ? Math.hypot(t.x - p.x, t.y - p.y) : 300;
            this.addProj(p, w.evo ? PK.bigAxe : PK.axe, p.x, p.y - 8, Math.cos(a) * sp, Math.sin(a) * sp, {
              dmg: dmg * (w.evo ? 2 : 1),
              pierce: 999,
              life: Math.min(1.4, d / sp + 0.55),
              r: 20 * area * (w.evo ? 1.8 : 1),
              hitCd: w.evo ? 0.4 : 999,
              knock: 170,
              stun: 0.25,
              d: [curve, curve],
              weapon: wi,
            });
          }
          break;
        }
        case "kaval": {
          const spirals = w.evo ? 2 : 1;
          const sp = s.speed * p.st.projSpeed;
          for (let k = 0; k < spirals; k++) {
            for (let i = 0; i < amount; i++) {
              const a = w.t2 + k * Math.PI + (i / amount) * Math.PI * 2;
              this.addProj(p, PK.note, p.x, p.y, Math.cos(a) * sp, Math.sin(a) * sp, { dmg, pierce: s.pierce + (w.evo ? 2 : 0), life: s.dur * p.st.duration, r: 11 * area, weapon: wi });
            }
          }
          w.t2 += 0.55;
          break;
        }
        case "kazan": {
          for (let i = 0; i < amount; i++) {
            const a = (i / amount) * Math.PI * 2 + rand(-0.4, 0.4);
            this.addProj(p, PK.cauldron, p.x + Math.cos(a) * 50, p.y + Math.sin(a) * 50, 0, 0, {
              dmg,
              pierce: s.pierce,
              life: s.dur * p.st.duration,
              r: 18,
              d: [0, s.speed * p.st.projSpeed, w.evo ? 1 : 0],
              weapon: wi,
            });
          }
          break;
        }
        case "krik": {
          // 🏋️ dumbbells: thrown in an arc at an enemy, slam where they land, hop on to the next one (up to 3 times)
          const n = amount * (w.evo ? 2 : 1);
          const pump = p.skillT > 0 && p.hero === "mitko" ? 1.7 : 1;
          const near = this.within(p.x, p.y, 420).sort((a, b) => dist2(a.x, a.y, p.x, p.y) - dist2(b.x, b.y, p.x, p.y));
          for (let i = 0; i < n; i++) {
            const t = near.length ? near[Math.min(near.length - 1, i * 2 + Math.floor(Math.random() * 2))]! : null;
            const a = Math.random() * Math.PI * 2;
            const tx = t ? t.x : p.x + Math.cos(a) * 160;
            const ty = t ? t.y : p.y + Math.sin(a) * 160;
            const fly = Math.min(0.6, 0.3 + Math.hypot(tx - p.x, ty - p.y) / 1400);
            this.addProj(p, PK.dumbbell, p.x, p.y - 10, 0, 0, {
              dmg,
              pierce: 999,
              life: fly,
              r: 12 * area * (w.evo ? 1.35 : 1) * pump,
              stun: s.dur * (w.evo ? 1.6 : 1),
              // sx sy tx ty · slam radius · hops left · arc height
              d: [p.x, p.y - 10, tx, ty, 62 * area * (w.evo ? 1.45 : 1) * pump, Math.min(3, s.pierce), 90],
              weapon: wi,
            });
          }
          break;
        }
        case "plashilo": {
          for (let i = 0; i < amount; i++) {
            const a = face + (i - (amount - 1) / 2) * 1.2;
            this.addProj(p, PK.scarecrow, p.x + Math.cos(a) * 90, p.y + Math.sin(a) * 90, 0, 0, {
              dmg,
              pierce: 999,
              life: s.dur * p.st.duration,
              r: 55 * area * (w.evo ? 1.5 : 1),
              d: [0, w.evo ? 1 : 0],
              weapon: wi,
            });
          }
          break;
        }
      }
    }
  }

  private kob(p: Player, i: number, n: number, s: ReturnType<typeof weaponStats>, dmg: number, area: number, life: number, wi: number) {
    this.addProj(p, PK.kob, p.x, p.y, 0, 0, { dmg, pierce: 999, life, r: 26 * area, hitCd: 0.35, knock: 140, d: [(i / n) * Math.PI * 2, 150 * area, s.speed], weapon: wi });
  }

  /** 💣🧪❄️ use the first carried thing */
  useCons(p: Player) {
    if (p.dead) return;
    const k = p.bag.shift();
    if (k === undefined) return;
    const pi = this.players.indexOf(p);
    this.fx.push([FX.text, Math.round(p.x), Math.round(p.y - 46), `${CONS[k]!.icon} ${CONS[k]!.name}!`, "#ffe27a"]);
    if (k === 0) {
      this.explode(p, p.x, p.y, 260, this.skillDmg(p, 150), 0, -1, 1.2);
    } else if (k === 1) {
      this.heal(p, p.maxHp * 0.4);
      p.invulnT = Math.max(p.invulnT, 2);
      this.fx.push([FX.boom, Math.round(p.x), Math.round(p.y), 120, 6]);
    } else {
      this.fx.push([FX.boom, Math.round(p.x), Math.round(p.y), 340, 1]);
      for (const e of this.within(p.x, p.y, 340)) if (e.type !== "pot" && e.type !== "altar") e.frozenT = Math.max(e.frozenT, e.boss ? 1 : 3);
    }
    void pi;
  }

  /** 🔥💧⚡☣️ a hit of element el on e: put the status on, or set off a reaction (returns the hit's damage) */
  private react(e: Enemy, el: Element, d: number, p: Player, wi: number): number {
    const pi = this.players.indexOf(p);
    const ready = (e.reactT ?? 0) <= 0;
    const say = (t: string, col: string) => {
      if (this.fx.length < 400) this.fx.push([FX.text, Math.round(e.x), Math.round(e.y - e.r - 14), t, col]);
    };
    if (el === "fire") {
      if (e.poisonT > 0 && ready) {
        // ☣️💥 a poisoned enemy blows up
        e.reactT = 0.6;
        const pd = Math.max(e.poisonD * 3, d);
        e.poisonT = 0;
        say("☣️💥", "#b6ff5a");
        this.explode(p, e.x, e.y, 95, pd, 3, -7);
        return d;
      }
      if ((e.wetT ?? 0) > 0 && ready) {
        // 💨 steam
        e.reactT = 0.6;
        e.wetT = 0;
        if (!e.boss) e.slowT = Math.max(e.slowT, 2);
        say("💨", "#e0f0ff");
        return d * 1.5;
      }
    } else if (el === "water") {
      e.wetT = 3;
    } else if (el === "poison") {
      e.poisonT = Math.max(e.poisonT, 2.5);
      e.poisonD = Math.max(e.poisonD, d * 0.15);
      e.poisonBy = pi;
    } else if (el === "lightning" && ready) {
      if (e.frozenT > 0) {
        // ❄️⚡ shatter
        e.reactT = 0.5;
        e.frozenT = 0;
        say("❄️⚡", "#9fe8ff");
        return d * 3;
      }
      if ((e.wetT ?? 0) > 0) {
        // ⚡💧 the current runs through the wet ones next to it (🟢 Никола's set 6: ×2)
        const wetK = p.hero === "nikola" && this.setOn(p, 6) ? 2 : 1.6;
        e.reactT = 0.5;
        say("⚡💧", "#9fd0ff");
        let n = 0;
        this.grid.each(e.x, e.y, 170, (o) => {
          if (n >= 2 || o === e || o.dead || dist2(o.x, o.y, e.x, e.y) > 170 * 170) return;
          n++;
          o.reactT = 0.5;
          this.fx.push([FX.bolt, Math.round(e.x), Math.round(e.y), Math.round(o.x), Math.round(o.y)]);
          this.hurt(o, d * 0.8, p, 0, 0, 0, 2, -7);
        });
        return d * wetK;
      }
    }
    return d;
  }

  private explode(p: Player | null, x: number, y: number, r: number, dmg: number, kind: number, wi = -1, stun = 0) {
    this.fx.push([FX.boom, Math.round(x), Math.round(y), Math.round(r), kind]);
    this.grid.each(x, y, r + 30, (e) => {
      if (dist2(e.x, e.y, x, y) < (r + e.r) ** 2) {
        this.hurt(e, dmg, p, e.x - x, e.y - y, 90, 2, wi);
        if (stun) this.stun(e, e.boss ? stun * 0.3 : stun);
      }
    });
  }

  private stepProjs(dt: number) {
    for (const q of this.projs) {
      if (q.dead) continue;
      q.life -= dt;
      const p = q.owner >= 0 ? this.players[q.owner] : undefined;
      if (q.life <= 0 || (p && (p.gone || (p.dead && (q.kind === PK.kob || q.kind === PK.bee || q.kind === PK.ghostDog || (q.kind === PK.bigBanitsa && q.d[4] === 1)))))) {
        // the evolved scarecrow goes out with a bang
        if (q.kind === PK.scarecrow && q.d[1] === 1 && p && q.life <= 0) this.explode(p, q.x, q.y, 170, q.dmg * 14, 2, q.weapon);
        q.dead = true;
        continue;
      }

      if (q.follow) {
        // turns round its boss: d = [angle, radius, turn speed, spin-up seconds, 1 = the sweep ult]
        const f = q.follow;
        const ok = q.d[4] === 1 ? f.ult?.k === "sweep" && f.ult.cast <= 0 : f.pending?.move === "mustache";
        if (f.dead || !ok) {
          q.dead = true;
          continue;
        }
        q.d[0] = q.d[0]! + dt * q.d[2]!;
        const grow = Math.min(1, (q.maxLife - q.life) / q.d[3]!);
        const R = q.d[1]! * (0.35 + 0.65 * grow);
        q.x = f.x + Math.cos(q.d[0]!) * R;
        q.y = f.y + Math.sin(q.d[0]!) * R;
        if (q.kind === PK.mustache) q.a = q.d[0]!;
      } else
      switch (q.kind) {
        case PK.tsarvul:
        case PK.bigTsarvul: {
          // out, then back to the owner
          q.d[0]! += dt;
          q.a += dt * 14;
          if (q.d[0]! > q.d[1]! && p) {
            const dx = p.x - q.x;
            const dy = p.y - q.y;
            const l = Math.hypot(dx, dy) || 1;
            const sp = q.d[2]! * 1.25;
            q.vx += ((dx / l) * sp - q.vx) * Math.min(1, dt * 6);
            q.vy += ((dy / l) * sp - q.vy) * Math.min(1, dt * 6);
            if (l < 22) q.dead = true;
          } else {
            q.vx *= 1 - dt * 0.9;
            q.vy *= 1 - dt * 0.9;
          }
          q.x += q.vx * dt;
          q.y += q.vy * dt;
          break;
        }
        case PK.pig:
        case PK.boar:
          q.x += q.vx * dt;
          q.y += q.vy * dt;
          if (p) {
            if (q.x < p.x - BOX_W && q.vx < 0) q.vx = -q.vx;
            if (q.x > p.x + BOX_W && q.vx > 0) q.vx = -q.vx;
            if (q.y < p.y - BOX_H && q.vy < 0) q.vy = -q.vy;
            if (q.y > p.y + BOX_H && q.vy > 0) q.vy = -q.vy;
          }
          q.a = q.vx < 0 ? Math.PI : 0;
          break;
        case PK.kob:
          if (p) {
            q.d[0]! += q.d[2]! * dt;
            q.x = p.x + Math.cos(q.d[0]!) * q.d[1]!;
            q.y = p.y + Math.sin(q.d[0]!) * q.d[1]!;
            q.a = q.d[0]! + Math.PI / 2;
          }
          break;
        case PK.ring:
        case PK.bigRing:
          if (p) {
            q.x = p.x;
            q.y = p.y;
          }
          q.r = 10 + (q.d[0]! - 10) * (1 - q.life / q.maxLife);
          break;
        case PK.slash:
        case PK.bigSlash:
          if (p) {
            q.x = p.x;
            q.y = p.y;
          }
          q.a = q.d[0]! + (q.kind === PK.bigSlash ? (1 - q.life / q.maxLife) * Math.PI * 2 : 0);
          break;
        case PK.axe:
        case PK.bigAxe: {
          // curve a little to the side, slow down at the end of the throw
          const turn = (q.d[0] ?? 1) * 0.9 * dt;
          const c0 = Math.cos(turn);
          const s0 = Math.sin(turn);
          const vx = q.vx * c0 - q.vy * s0;
          q.vy = q.vx * s0 + q.vy * c0;
          q.vx = vx;
          if (q.life < 0.35) {
            q.vx *= 1 - dt * 4;
            q.vy *= 1 - dt * 4;
          }
          q.x += q.vx * dt;
          q.y += q.vy * dt;
          q.a += dt * 19 * (q.d[1] ?? 1);
          break;
        }
        case PK.bee: {
          if (!p) break;
          // fly at the nearest enemy around the owner, otherwise buzz around them
          const t = this.nearest(p.x, p.y, 480);
          const sp = q.d[1]!;
          let tx: number;
          let ty: number;
          if (t) {
            tx = t.x + Math.cos(this.t * 9 + q.id) * 10;
            ty = t.y + Math.sin(this.t * 9 + q.id) * 10;
          } else {
            q.d[0]! += dt * 3;
            tx = p.x + Math.cos(q.d[0]!) * 95;
            ty = p.y + Math.sin(q.d[0]!) * 95;
          }
          const dx = tx - q.x;
          const dy = ty - q.y;
          const l = Math.hypot(dx, dy) || 1;
          const step = Math.min(l, sp * dt * (t ? 1.4 : 1.8));
          q.x += (dx / l) * step;
          q.y += (dy / l) * step;
          q.a = Math.atan2(dy, dx);
          break;
        }
        case PK.cauldron: {
          // shoots beans at the nearest enemy; the evolved one heals everyone around
          q.d[0]! -= dt;
          if (q.d[0]! <= 0 && p) {
            q.d[0] = 0.45;
            const t = this.nearest(q.x, q.y, 400);
            if (t) {
              const base = Math.atan2(t.y - q.y, t.x - q.x);
              const n = q.d[2] === 1 ? 3 : 1;
              for (let i = 0; i < n; i++) {
                const a = base + (i - (n - 1) / 2) * 0.2;
                this.addProj(p, PK.bean, q.x, q.y - 14, Math.cos(a) * q.d[1]!, Math.sin(a) * q.d[1]!, { dmg: q.dmg, pierce: q.pierce, life: 1.2, r: 6, knock: 40, weapon: q.weapon });
              }
            }
          }
          if (q.d[2] === 1) for (const pl of this.alive) if (dist2(pl.x, pl.y, q.x, q.y) < 130 * 130) this.heal(pl, 3 * dt);
          continue;
        }
        case PK.jack: {
          // waits, then slams
          q.d[0]! -= dt;
          if (q.d[0]! <= 0 && q.d[1] === 0) {
            q.d[1] = 1;
            this.explode(p ?? null, q.x, q.y, q.r, q.dmg, 5, q.weapon, q.stun);
          }
          continue;
        }
        case PK.scarecrow: {
          q.d[0]! -= dt;
          if (q.d[0]! <= 0) {
            q.d[0] = 0.5;
            this.grid.each(q.x, q.y, q.r + 20, (e) => {
              if (dist2(e.x, e.y, q.x, q.y) < (q.r + e.r) ** 2) this.hurt(e, q.dmg, p ?? null, 0, 0, 0, 2, q.weapon);
            });
          }
          continue;
        }
        case PK.dumbbell: {
          const k = 1 - q.life / q.maxLife;
          const [sx, sy, tx, ty] = q.d as [number, number, number, number];
          q.x = sx + (tx - sx) * k;
          q.y = sy + (ty - sy) * k - Math.sin(k * Math.PI) * q.d[6]!;
          q.a += dt * 11;
          if (q.life <= dt) {
            this.explode(p ?? null, tx, ty, q.d[4]!, q.dmg, 5, q.weapon, q.stun);
            if (q.d[5]! > 0) {
              // hop on: an enemy a little way off (not the ones it just squashed), else a random spot
              q.d[5]!--;
              const R = q.d[4]!;
              const next = this.within(tx, ty, 330).filter((e) => dist2(e.x, e.y, tx, ty) > (R * 0.9) ** 2);
              const t = next.length ? next[Math.floor(Math.random() * Math.min(4, next.length))]! : null;
              const a = Math.random() * Math.PI * 2;
              const nx = t ? t.x : tx + Math.cos(a) * 140;
              const ny = t ? t.y : ty + Math.sin(a) * 140;
              q.d[0] = tx;
              q.d[1] = ty;
              q.d[2] = nx;
              q.d[3] = ny;
              q.d[6] = q.d[6]! * 0.75;
              q.maxLife = q.life = Math.min(0.5, 0.26 + Math.hypot(nx - tx, ny - ty) / 1500);
              q.dmg *= 0.9;
            } else q.dead = true;
          }
          continue; // no hits in the air
        }
        case PK.bigBanitsa: {
          // circles round the owner (out to its radius in the first 0.4 s, then a steady ring), squashing what it meets
          if (!p) break;
          const k = Math.min(1, (q.maxLife - q.life) / 0.4);
          const R = q.d[1]! + (q.d[2]! - q.d[1]!) * k;
          q.d[0]! += (q.d[3]! / Math.max(60, R)) * dt;
          q.x = p.x + Math.cos(q.d[0]!) * R;
          q.y = p.y + Math.sin(q.d[0]!) * R * 0.85;
          q.vx = -Math.sin(q.d[0]!) * q.d[3]!;
          q.vy = Math.cos(q.d[0]!) * q.d[3]!;
          q.a += dt * 7;
          break;
        }
        case PK.ladle:
          q.x += q.vx * dt;
          q.y += q.vy * dt;
          q.a += dt * 17;
          break;
        case PK.spark:
          q.x += q.vx * dt;
          q.y += q.vy * dt;
          q.vx *= 1 - dt * 1.5;
          q.vy *= 1 - dt * 1.5;
          q.a += dt * 12;
          break;
        case PK.ghostDog:
          if (p) this.stepDog(q, p, dt);
          continue;
        case PK.soul:
          if (p) this.stepSoul(q, p, dt);
          continue;
        case PK.cabbage:
        case PK.pork:
          q.x += q.vx * dt;
          q.y += q.vy * dt;
          q.vx *= 1 - dt * 0.6;
          q.vy *= 1 - dt * 0.6;
          q.a += dt * (q.kind === PK.cabbage ? 9 : 13);
          break;
        case PK.bigPot: {
          // 🍲 walks beside Ути and sprays cabbage + pork all round on a turning spiral; at the end it tips over
          if (!p) {
            q.dead = true;
            continue;
          }
          const off = q.d[3] ?? 0;
          const side = (p.face < 0 ? -1 : 1) * (off === 1 ? -1 : 1);
          q.x += ((off === 2 ? p.x : p.x - side * 62) - q.x) * Math.min(1, dt * 5);
          q.y += ((off === 2 ? p.y - 80 : p.y + 6) - q.y) * Math.min(1, dt * 5);
          q.d[0]! -= dt;
          const shot = (a: number, sp: number) =>
            this.addProj(p, Math.random() < 0.55 ? PK.cabbage : PK.pork, q.x, q.y - 26, Math.cos(a) * sp, Math.sin(a) * sp, {
              dmg: q.dmg,
              pierce: q.pierce,
              life: 1.15,
              r: 10 * Math.min(1.6, p.st.area),
              knock: 70,
              hitCd: 999,
            });
          if (q.d[0]! <= 0) {
            q.d[0] = 0.085;
            q.d[1] = q.d[1]! + 0.5;
            const sp = 470 * Math.min(1.5, p.st.projSpeed);
            shot(q.d[1]!, sp);
            shot(q.d[1]! + Math.PI, sp);
            shot(Math.random() * Math.PI * 2, sp * rand(0.7, 1.1));
          }
          if (q.life <= dt && q.d[2] === 0) {
            // tips over: a flood of hot stew all round
            q.d[2] = 1;
            for (let i = 0; i < 28; i++) shot((i / 28) * Math.PI * 2, 560);
            this.explode(p, q.x, q.y, 230 * Math.min(1.6, p.st.area), q.dmg * 3, 3, -1, 0.6);
          }
          continue;
        }
        case PK.barbell:
          q.x += q.vx * dt;
          q.y += q.vy * dt;
          break;
        case PK.banitsa:
        case PK.shard:
        case PK.bottle: {
          const k = 1 - q.life / q.maxLife;
          const [sx, sy, tx, ty] = q.d as [number, number, number, number];
          q.x = sx + (tx - sx) * k;
          q.y = sy + (ty - sy) * k - Math.sin(k * Math.PI) * (q.kind === PK.shard ? 40 : 80);
          q.a += dt * 9;
          if (q.life <= dt) {
            q.dead = true;
            if (q.kind === PK.bottle) {
              const evo = q.d[6] === 1;
              this.fx.push([FX.boom, Math.round(tx), Math.round(ty), Math.round(q.d[4]!), 3]);
              if (p) this.addProj(p, evo ? PK.bigFire : PK.fire, tx, ty, 0, 0, { dmg: q.dmg, pierce: 999, life: q.d[5]!, r: q.d[4]!, hitCd: 0.4, weapon: q.weapon });
            } else {
              this.explode(p ?? null, tx, ty, q.kind === PK.shard ? 45 : q.d[4]!, q.kind === PK.shard ? q.dmg * 0.6 : q.dmg, q.kind === PK.shard ? 1 : 0, q.weapon);
              if (q.kind === PK.banitsa && q.d[5] === 1 && p) {
                for (let i = 0; i < 5; i++) {
                  const a = (i / 5) * Math.PI * 2 + Math.random();
                  const r = rand(70, 130);
                  this.addProj(p, PK.shard, tx, ty, 0, 0, { dmg: q.dmg, pierce: 999, life: 0.45, r: 8, d: [tx, ty, tx + Math.cos(a) * r, ty + Math.sin(a) * r], weapon: q.weapon });
                }
              }
            }
          }
          continue; // no hits in the air
        }
        case PK.mart: {
          // homes in on the nearest enemy it hasn't hit yet
          const t = this.nearest(q.x, q.y, 380, q.hits);
          const sp = q.d[0]!;
          if (t) {
            const dx = t.x - q.x;
            const dy = t.y - q.y;
            const l = Math.hypot(dx, dy) || 1;
            q.vx += ((dx / l) * sp - q.vx) * Math.min(1, dt * 5);
            q.vy += ((dy / l) * sp - q.vy) * Math.min(1, dt * 5);
          }
          q.x += q.vx * dt;
          q.y += q.vy * dt;
          q.a = Math.atan2(q.vy, q.vx);
          break;
        }
        case PK.tornado: {
          // creeps after the nearest player
          let best: Player | null = null;
          let bd = Infinity;
          for (const pl of this.alive) {
            const d = dist2(pl.x, pl.y, q.x, q.y);
            if (d < bd) {
              bd = d;
              best = pl;
            }
          }
          if (best) {
            const l = Math.sqrt(bd) || 1;
            q.vx += (((best.x - q.x) / l) * 110 - q.vx) * Math.min(1, dt * 1.2);
            q.vy += (((best.y - q.y) / l) * 110 - q.vy) * Math.min(1, dt * 1.2);
          }
          q.x += q.vx * dt;
          q.y += q.vy * dt;
          q.a += dt * 8;
          break;
        }
        default:
          q.x += q.vx * dt;
          q.y += q.vy * dt;
      }

      if (q.enemy) {
        // a poison puddle first shows where it lands (q.a = 0..1 while arming) and only then hurts: time to dodge
        if (q.kind === PK.poison) {
          q.a = Math.min(1, (q.maxLife - q.life) / POISON_ARM);
          if (q.a < 1) continue;
        }
        // the mustache / sweeping arms only hurt once they have spread out
        if (q.follow && q.maxLife - q.life < q.d[3]!) continue;
        for (const pl of this.players) {
          if (pl.dead || pl.gone) continue;
          if (dist2(pl.x, pl.y, q.x, q.y) < (q.r + PLAYER_R - 3) ** 2) {
            this.hurtPlayer(pl, q.dmg, q.src ?? "вражески снаряд");
            if (!ZONES.has(q.kind) && !q.follow) {
              q.dead = true;
              break;
            }
          }
        }
        continue;
      }
      if (NO_HITS.has(q.kind)) continue;

      // hits
      const ring = q.kind === PK.ring || q.kind === PK.bigRing;
      const slash = q.kind === PK.slash || q.kind === PK.bigSlash;
      const reach = q.r + 26;
      this.grid.each(q.x, q.y, reach, (e) => {
        if (q.dead) return false;
        const rr = q.r + e.r;
        const d2 = dist2(e.x, e.y, q.x, q.y);
        if (ring ? d2 > rr * rr || d2 < (q.r - 30) ** 2 : d2 > rr * rr) return;
        // the sickle only cuts in front (the scythe all round)
        if (slash && q.kind === PK.slash && angDiff(Math.atan2(e.y - q.y, e.x - q.x), q.a) > 1.25) return;
        const next = q.hits.get(e.id);
        if (next !== undefined && next > this.t) return;
        q.hits.set(e.id, q.hitCd >= 999 ? Infinity : this.t + q.hitCd);
        const radial = ring || slash || q.kind === PK.kob || q.kind === PK.bee || q.kind === PK.fire || q.kind === PK.bigFire;
        const kx = radial ? e.x - q.x : q.vx || e.x - q.x;
        const ky = radial ? e.y - q.y : q.vy || e.y - q.y;
        this.hurt(e, q.dmg, p ?? null, kx, ky, q.knock, q.crit, q.weapon);
        if (q.stun) this.stun(e, q.stun);
        if (q.slow) e.slowT = Math.max(e.slowT, q.slow);
        // 🥄 the golden ladle splashes hot stew round every one it hits (not on every hit of a crowd: 1 in 2)
        if (q.kind === PK.ladle && q.d[0] && p && Math.random() < 0.5) this.explode(p, e.x, e.y, 55 * p.st.area, q.dmg * 0.35, 3, q.weapon);
        if (q.kind === PK.chalk || q.kind === PK.mart) {
          // 🖍️ chalk / 🧶 martenitsa: bounce on to the nearest enemy not hit yet
          if (q.kind === PK.chalk && q.d[0] && p) this.explode(p, e.x, e.y, 40 * p.st.area, q.dmg * 0.4, 1, q.weapon);
          q.pierce--;
          const nx = q.pierce > 0 ? this.nearest(e.x, e.y, 320, q.hits) : null;
          if (!nx) {
            q.dead = true;
            return false;
          }
          const sp = Math.hypot(q.vx, q.vy) || 400;
          const l = Math.hypot(nx.x - q.x, nx.y - q.y) || 1;
          q.vx = ((nx.x - q.x) / l) * sp;
          q.vy = ((nx.y - q.y) / l) * sp;
          q.a = Math.atan2(q.vy, q.vx);
          q.life = Math.max(q.life, 1);
          return false;
        }
        if (q.pierce < 999) {
          q.pierce--;
          if (q.pierce <= 0) {
            q.dead = true;
            return false;
          }
        }
      });
      // big rings / slashes: the grid query only looks near the centre, so also walk the edge
      if ((ring || slash) && q.r > 40) {
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          if (q.kind === PK.slash && angDiff(a, q.a) > 1.3) continue;
          const x = q.x + Math.cos(a) * q.r * (slash ? 0.7 : 1);
          const y = q.y + Math.sin(a) * q.r * (slash ? 0.7 : 1);
          this.grid.each(x, y, 40, (e) => {
            const d2 = dist2(e.x, e.y, q.x, q.y);
            if (d2 > (q.r + e.r) ** 2 || (ring && d2 < (q.r - 30) ** 2) || q.hits.has(e.id)) return;
            if (q.kind === PK.slash && angDiff(Math.atan2(e.y - q.y, e.x - q.x), q.a) > 1.25) return;
            q.hits.set(e.id, Infinity);
            this.hurt(e, q.dmg, p ?? null, e.x - q.x, e.y - q.y, q.knock, 2, q.weapon);
            if (q.slow) e.slowT = Math.max(e.slowT, q.slow);
          });
        }
      }
    }
  }

  private stepGems(dt: number) {
    const alive = this.alive;
    if (!alive.length) return;
    for (let i = this.gems.length - 1; i >= 0; i--) {
      const g = this.gems[i]!;
      let tgt: Player | null = null;
      let best = Infinity;
      for (const p of alive) {
        const d = dist2(p.x, p.y, g.x, g.y);
        if (d < best) {
          best = d;
          tgt = p;
        }
      }
      if (!tgt) continue;
      const big = g.k === GK.chest || g.k === GK.relic || isItemGem(g.k) ? 0.35 : 1;
      if (!g.mag && best < (BASE_MAGNET * tgt.st.magnet * big) ** 2) g.mag = true;
      if (g.mag) {
        g.sp = Math.min(1000, g.sp + dt * 1300);
        const d = Math.sqrt(best) || 1;
        const step = Math.min(d, (220 + g.sp) * dt);
        g.x += ((tgt.x - g.x) / d) * step;
        g.y += ((tgt.y - g.y) / d) * step;
      }
      if (best < 22 * 22) {
        this.gems.splice(i, 1);
        this.collect(tgt, g);
      }
    }
  }

  private collect(p: Player, g: Gem) {
    const pi = this.players.indexOf(p);
    this.fx.push([FX.pick, pi, g.k]);
    switch (g.k) {
      case GK.blue:
      case GK.green:
      case GK.red:
        this.xp += g.v * p.st.xp;
        this.taskStep("gems");
        break;
      case GK.coin:
        // 🌙 night pays better (+15% on average)
        this.gold += this.nightNow && Math.random() < 0.15 ? 2 : 1;
        break;
      case GK.bag:
        this.gold += g.v;
        this.fx.push([FX.text, Math.round(p.x), Math.round(p.y - 30), `+${g.v} 🪙`, "#ffd34d"]);
        break;
      case GK.food:
        this.heal(p, p.maxHp * 0.3);
        this.fx.push([FX.text, Math.round(p.x), Math.round(p.y - 30), "+30% ❤️", "#7cff8a"]);
        break;
      case GK.magnet:
        for (const q of this.gems) if (q.k <= GK.red) q.mag = true;
        break;
      case GK.bomb:
        this.fx.push([FX.boom, Math.round(p.x), Math.round(p.y), 650, 2]);
        for (const e of this.enemies) {
          if (e.type !== "pot" && dist2(e.x, e.y, p.x, p.y) < 700 * 700) this.hurt(e, e.boss || e.type === "altar" ? e.maxHp * 0.05 : 99999, p);
        }
        break;
      case GK.chest:
        this.openChest(p);
        break;
      case GK.cons:
        if (p.bag.length < CONS_MAX) {
          p.bag.push(g.v);
          this.fx.push([FX.text, Math.round(p.x), Math.round(p.y - 30), `${CONS[g.v]?.icon ?? "?"} ${CONS[g.v]?.name ?? ""} (R)`, "#ffe27a"]);
        } else {
          this.gold += 5;
          this.fx.push([FX.text, Math.round(p.x), Math.round(p.y - 30), "+5 🪙", "#ffd34d"]);
        }
        break;
      case GK.item:
      case GK.item + 1:
      case GK.item + 2:
      case GK.item + 3:
      case GK.item + 4:
      case GK.set:
        this.giveItem(itemGemRarity(g.k));
        break;
      case GK.shake:
        this.drinkShake(p);
        break;
      case GK.relic: {
        const id = RELIC_IDS[g.v];
        if (id) this.takeRelic(id);
        break;
      }
    }
  }

  /** A chest: an evolution if one is ready, otherwise 1 / 3 / 5 random upgrades. */
  private openChest(p: Player) {
    const pi = this.players.indexOf(p);
    const texts: string[] = [];
    const ready = p.weapons.find((w) => !w.evo && w.lvl >= MAX_WEAPON_LEVEL && (p.passives[WEAPONS[w.id].evo.passive] ?? 0) > 0);
    const combosBefore = COMBO_IDS.map((c) => comboTier(p.weapons, c));
    if (ready) {
      ready.evo = true;
      p.evos++;
      texts.push(`🌟 ${WEAPONS[ready.id].evo.name}!`);
      this.fx.push([FX.evolve, pi, WEAPON_IDS.indexOf(ready.id)]);
      this.refreshStats(p);
    } else {
      const r = Math.random() - p.st.luck * 0.3;
      const n = r < 0.05 ? 5 : r < 0.25 ? 3 : 1;
      for (let i = 0; i < n; i++) {
        const opts = this.candidates(p, true);
        if (!opts.length) {
          const o = this.temperOffers(p, 1)[0];
          if (o) {
            this.apply(p, o);
            texts.push(offerTitle(o));
          } else {
            this.gold += 10;
            texts.push("+10 🪙");
          }
          continue;
        }
        const o = pickOne(opts);
        this.apply(p, o);
        texts.push(offerTitle(o));
      }
    }
    this.gold += 5;
    this.announceCombos(p, combosBefore);
    this.fx.push([FX.chest, pi, texts]);
  }

  private stepMarks(dt: number) {
    if (this.event) {
      this.event.t -= dt;
      if (this.event.id === "hail") {
        this.hailT -= dt;
        if (this.hailT <= 0 && this.event.t > 1.2) {
          this.hailT = 0.28;
          const p = pickOne(this.alive.length ? this.alive : this.players);
          this.marks.push({ kind: MK.hail, x: p.x + rand(-260, 260), y: p.y + rand(-200, 200), r: 42, p: 0, t: 1.1, a: 1.1 });
        }
      }
      if (this.event.t <= 0) this.event = null;
    }
    if (this.blessing) {
      this.blessing.t -= dt;
      if (this.blessing.t <= 0) this.blessing = null;
    }
    for (const m of this.marks) {
      m.t -= dt;
      if (m.kind === MK.wisp) {
        // ✨ drifts in loops and slips away from whoever comes close; touch it to catch it
        m.a += dt;
        let near: Player | null = null;
        let nd = Infinity;
        for (const p of this.alive) {
          const d = dist2(p.x, p.y, m.x, m.y);
          if (d < nd) {
            nd = d;
            near = p;
          }
        }
        let vx = Math.cos(m.a * 0.9) * 70;
        let vy = Math.sin(m.a * 1.3) * 70;
        if (near && nd < 260 * 260) {
          const d = Math.sqrt(nd) || 1;
          vx += ((m.x - near.x) / d) * 150;
          vy += ((m.y - near.y) / d) * 150;
        }
        m.x += vx * dt;
        m.y += vy * dt;
        if (near && nd < (m.r + PLAYER_R) ** 2 && m.t > 0) {
          m.t = 0;
          this.wispsGot++;
          this.heal(near, near.maxHp * 0.08);
          for (let i = 0; i < 5; i++) this.gems.push({ x: m.x + rand(-40, 40), y: m.y + rand(-40, 40), k: GK.coin, v: 1, mag: true, sp: 0 });
          for (let i = 0; i < 4; i++) this.gems.push({ x: m.x + rand(-40, 40), y: m.y + rand(-40, 40), k: GK.green, v: 3 + this.wave, mag: true, sp: 0 });
          this.fx.push([FX.boom, Math.round(m.x), Math.round(m.y), 60, 4]);
          this.fx.push([FX.text, Math.round(m.x), Math.round(m.y) - 20, `✨ ${this.wispsGot}/5`, "#bfe9ff"]);
          if (this.wispsGot === 5) {
            this.gems.push({ x: m.x, y: m.y, k: GK.chest, v: 0, mag: false, sp: 0 });
            this.fx.push([FX.banner, "✨ Всичките 5 огъня са ваши — сандък!", 2]);
          }
        }
      } else if (m.kind === MK.shrine) {
        const inside = this.alive.some((p) => dist2(p.x, p.y, m.x, m.y) < m.r * m.r);
        m.p = inside ? m.p + dt / 3 : Math.max(0, m.p - dt / 6);
        if (m.p >= 1) {
          m.t = 0;
          this.bless();
        }
      } else if (m.kind === MK.fire) {
        if (m.a < 1) {
          const inside = this.alive.some((p) => dist2(p.x, p.y, m.x, m.y) < m.r * m.r);
          m.p = inside ? m.p + dt / 1.5 : Math.max(0, m.p - dt / 4);
          if (m.p >= 1) {
            m.p = 1;
            m.a = 1;
            this.fx.push([FX.boom, Math.round(m.x), Math.round(m.y), 90, 3]);
            this.taskStep("fires");
          }
        }
        // the fires go out with the wave
        if (this.task?.kind !== "fires" || this.task.state !== 0) m.t = Math.min(m.t, 6);
      } else if (m.kind === MK.merchant) {
        if (m.st === 0) {
          // driving in
          const left = (m.tx ?? m.x) - m.x;
          const stepX = Math.sign(left) * Math.min(Math.abs(left), 330 * dt);
          m.x += stepX;
          if (Math.abs(left) < 1) {
            m.st = 1;
            m.p = 1;
            m.t = 600;
            this.fx.push([FX.banner, `🛒 ${MERCHANT_NAME} спря каруцата!`, 2]);
            this.openSpecial("shop");
          }
        } else if (m.st === 1) {
          // stays while the shop is open (or waiting behind other cards)
          if (!(this.choosing && this.roundKind === "shop") && !this.specials.includes("shop")) {
            m.st = 2;
            m.p = 0;
            m.t = 4;
            this.fx.push([FX.text, Math.round(m.x), Math.round(m.y - 120), "„Със здраве!“", "#ffe27a"]);
          }
        } else m.x += m.a * 300 * dt;
      } else if (m.kind === MK.deal) {
        const inside = this.alive.some((p) => dist2(p.x, p.y, m.x, m.y) < m.r * m.r);
        m.p = inside ? m.p + dt / 2 : Math.max(0, m.p - dt / 6);
        if (m.p >= 1) {
          m.t = 0;
          this.openSpecial("deal");
        }
      } else if (m.kind === MK.portal) {
        const inside = this.alive.some((p) => dist2(p.x, p.y, m.x, m.y) < m.r * m.r);
        m.p = inside ? m.p + dt / 4 : Math.max(0, m.p - dt / 8);
        if (m.p >= 1) {
          m.t = 0;
          this.summonFinal(m.x, m.y - 40, false);
        }
      } else if (m.kind === MK.hail) {
        m.p = 1 - m.t / m.a;
        if (m.t <= 0) {
          this.fx.push([FX.boom, Math.round(m.x), Math.round(m.y), m.r, 4]);
          for (const p of this.alive) if (dist2(p.x, p.y, m.x, m.y) < (m.r + PLAYER_R) ** 2) this.hurtPlayer(p, 14 * this.dmgMul(), "камъни от небето");
          this.grid.each(m.x, m.y, m.r + 20, (e) => {
            if (dist2(e.x, e.y, m.x, m.y) < (m.r + e.r) ** 2 && !e.boss) this.hurt(e, 40, null);
          });
        }
      } else if (m.kind === MK.treasure) {
        if (!this.gems.some((g) => g.k === GK.chest && Math.abs(g.x - m.x) < 1 && Math.abs(g.y - m.y) < 1)) m.t = 0;
      } else if (m.kind === MK.tongue) {
        m.p = 1 - m.t / 0.6;
     } else if (m.kind === MK.charge) {
        m.p = 1 - m.t / 0.8;
      } else if (m.kind === MK.leap || m.kind === MK.nova || m.kind === MK.safe || m.kind === MK.target || m.kind === MK.share) {
        m.p = 1 - m.t / m.a;
      } else if (m.kind === MK.lane) {
        m.p = Math.min(1, 1 - m.t / 1.1);
        if (m.t <= 0) {
          // 🐺 a shadow runs down the lane
          const ux = Math.cos(m.a);
          const uy = Math.sin(m.a);
          this.enemyShot({ x: m.x, y: m.y, type: this.boss?.type }, ux, uy, 1050, PK.eball, 18, 1.7);
          this.projs[this.projs.length - 1]!.r = m.r * 0.85;
        }
      } else if (m.kind === MK.jar) {
        // 🫙 a jar falls, breaks: glass flies, sticky brine stays (the big ult jars only break)
        m.p = 1 - m.t / m.a;
        if (m.t <= 0) {
          this.fx.push([FX.boom, Math.round(m.x), Math.round(m.y), m.r, 1]);
          for (const p of this.alive) if (dist2(p.x, p.y, m.x, m.y) < (m.r + PLAYER_R) ** 2) this.hurtPlayer(p, m.dmg ?? 16 * this.dmgMul(), "Баба Кукуруз — буркан");
          this.grid.each(m.x, m.y, m.r + 20, (e) => {
            if (dist2(e.x, e.y, m.x, m.y) < (m.r + e.r) ** 2 && !e.boss) this.hurt(e, 40, null);
          });
          if (m.r < 70) {
            const off = Math.random() * 6;
            for (let i = 0; i < 6; i++) {
              const a = off + (i / 6) * Math.PI * 2;
              this.enemyShot({ x: m.x, y: m.y, type: "babakriva" }, Math.cos(a), Math.sin(a), 230, PK.ebolt, 9, 0.55);
            }
            this.marks.push({ kind: MK.brine, x: m.x, y: m.y, r: m.r * 1.15, p: 1, t: 4, a: 4 });
          }
        }
      } else if (m.kind === MK.brine) {
        // sticky: slower while you stand in it
        m.p = Math.min(1, m.t / 1);
        for (const p of this.alive) if (!p.remote && dist2(p.x, p.y, m.x, m.y) < m.r * m.r) p.stickT = Math.max(p.stickT, 0.12);
      } else if (m.kind === MK.hoe || m.kind === MK.broom) {
        m.p = 1 - m.t / (m.d ?? 1);
        if (m.kind === MK.hoe && m.t <= 0) {
          // ⛏️ the hoe comes down: the whole strip, the ground cracks along it
          const ux = Math.cos(m.a);
          const uy = Math.sin(m.a);
          for (let s = 50; s <= HOE_LEN; s += 70) this.fx.push([FX.boom, Math.round(m.x + ux * s), Math.round(m.y + uy * s), 44, 5]);
          for (const p of this.alive) {
            const rx = p.x - m.x;
            const ry = p.y - m.y;
            const along = rx * ux + ry * uy;
            const side = Math.abs(rx * uy - ry * ux);
            if (along < -PLAYER_R || along > HOE_LEN + PLAYER_R || side > m.r + PLAYER_R) continue;
            this.hurtPlayer(p, m.dmg ?? 24 * this.dmgMul(), "Баба Кукуруз — мотиката");
            if (!p.remote) p.rootT = Math.max(p.rootT, 0.6);
          }
        }
      } else if (m.kind === MK.acid) {
        m.p = 1 - m.t / m.a;
        if (m.t <= 0) {
          this.fx.push([FX.boom, Math.round(m.x), Math.round(m.y), m.r, 6]);
          for (const p of this.alive) if (dist2(p.x, p.y, m.x, m.y) < (m.r + PLAYER_R) ** 2) this.hurtPlayer(p, 10 * this.dmgMul(), "отровна локва");
          this.enemyShot({ x: m.x, y: m.y }, 0, 0, 0, PK.poison, 8, 5);
        }
      }
    }
    if (this.marks.some((m) => m.t <= 0)) this.marks = this.marks.filter((m) => m.t > 0);
  }

  private bless() {
    const id = pickOne(["might", "speed", "gather", "shield"] as BlessingId[]);
    this.blessing = { id, t: id === "shield" ? 8 : 30 };
    this.fx.push([FX.banner, `🕯️ ${({ might: "Сила на юнаците — двойни щети", speed: "Крилати цървули — +40% бързина", gather: "Голямо събиране", shield: "Закрила на самодивите" } as const)[id]}`, 2]);
    for (const p of this.players) {
      if (p.gone) continue;
      if (id === "might") p.buffs.might = 30;
      if (id === "speed") p.buffs.speed = 30;
      if (id === "shield") p.buffs.shield = 8;
      this.refreshStats(p);
    }
    if (id === "gather") for (const g of this.gems) if (g.k !== GK.chest) g.mag = true;
  }

  /* ───────── level-ups ───────── */

  /** What a player could get: upgrades of what they have, new things if there's room. */
  candidates(p: Player, ownedOnly = false): Offer[] {
    const out: Offer[] = [];
    for (const w of p.weapons) if (!w.evo && w.lvl < MAX_WEAPON_LEVEL) out.push({ kind: "weapon", id: w.id, lvl: w.lvl + 1 });
    for (const id of PASSIVE_IDS) {
      const l = p.passives[id] ?? 0;
      if (l > 0 && l < PASSIVES[id].max) out.push({ kind: "passive", id, lvl: l + 1 });
    }
    if (ownedOnly) return out;
    if (p.weapons.length < MAX_WEAPONS) for (const id of WEAPON_IDS) if (!p.weapons.some((w) => w.id === id) && !p.banned?.has(id)) out.push({ kind: "weapon", id, lvl: 1 });
    if (Object.keys(p.passives).length < MAX_PASSIVES) for (const id of PASSIVE_IDS) if (!p.passives[id]) out.push({ kind: "passive", id, lvl: 1 });
    return out;
  }

  /** ⚡ gods' gifts that could come: new ones, or the next level of yours (different gods first) */
  giftOffers(p: Player, n: number): Offer[] {
    const can = GIFT_IDS.filter((id) => (p.gifts[id] ?? 0) < GIFT_MAX).map((id) => ({ kind: "gift" as const, id, lvl: (p.gifts[id] ?? 0) + 1 }));
    const out: Offer[] = [];
    const gods = new Set<GodId>();
    const pool = can.sort(() => Math.random() - 0.5).sort((a, b) => (b.lvl > 1 ? 1 : 0) - (a.lvl > 1 ? 1 : 0) || 0);
    // owned gifts a bit more often, but mixed
    pool.sort(() => Math.random() - 0.55);
    for (const o of pool) {
      if (out.length >= n) break;
      if (gods.has(GIFTS[o.id].god) && pool.some((x) => !gods.has(GIFTS[x.id].god) && !out.includes(x))) continue;
      gods.add(GIFTS[o.id].god);
      out.push(o);
    }
    for (const o of pool) if (out.length < n && !out.includes(o)) out.push(o);
    return out;
  }

  makeOffers(p: Player): Offer[] {
    const n = p.st.luck >= 0.3 ? 4 : 3;
    // a sanctuary fell, or every 5th level: the gods speak
    if (this.giftRound || this.level % 5 === 0) {
      const g = this.giftOffers(p, n);
      if (g.length) return g;
    }
    const all = this.candidates(p);
    const out: Offer[] = [];
    // what you have levels up more often; a passive that evolves one of your weapons too
    const evoPassives = new Set(p.weapons.map((w) => WEAPONS[w.id].evo.passive));
    const pool = all.map((o) => ({
      o,
      w: "lvl" in o && o.lvl > 1 ? 1.6 : o.kind === "passive" && evoPassives.has(o.id) ? 1.4 : o.kind === "weapon" ? 1.1 : 1,
    }));
    while (out.length < n && pool.length) {
      let r = Math.random() * pool.reduce((s, x) => s + x.w, 0);
      let i = 0;
      for (; i < pool.length - 1; i++) {
        r -= pool[i]!.w;
        if (r <= 0) break;
      }
      out.push(pool[i]!.o);
      pool.splice(i, 1);
    }
    // now and then one of the cards is a god's gift
    if (out.length >= 2 && Math.random() < 0.22) {
      const g = this.giftOffers(p, 1)[0];
      if (g) out[out.length - 1] = g;
    }
    // a full build: temper cards, a weapon swap for gold, and the bread always among them
    if (!out.length) {
      const sw = this.swapOffer(p);
      out.push(...this.temperOffers(p, sw ? Math.max(1, n - 2) : n - 1));
      if (sw) out.push(sw);
      out.push({ kind: "heal" });
    }
    return out;
  }

  /** 🔁 gold price of the next weapon swap: 40, 65, 90 … at most 200 */
  swapCost(p: Player) {
    return Math.min(200, 40 + 25 * p.swaps);
  }

  /** 🔁 one of your weapons → a random weapon you don't have (weapons only, no passives) */
  swapOffer(p: Player): Offer | null {
    if (!p.weapons.length) return null;
    const free = WEAPON_IDS.filter((id) => !p.weapons.some((w) => w.id === id));
    if (!free.length) return null;
    const w = p.weapons[Math.floor(Math.random() * p.weapons.length)]!;
    const id = free[Math.floor(Math.random() * free.length)]!;
    return { kind: "swap", from: w.id, id, lvl: w.lvl, cost: this.swapCost(p) };
  }

  /** 🔨 temper cards (endless, a little less each): the ones you're building come more often */
  temperOffers(p: Player, n: number): Offer[] {
    const pool = TEMPER_IDS.filter((id) => (p.tempers[id] ?? 0) < temperCap(id)).map((id) => ({ id, w: 1 + (p.tempers[id] ?? 0) * 0.12 }));
    const out: Offer[] = [];
    while (out.length < n && pool.length) {
      let r = Math.random() * pool.reduce((a, x) => a + x.w, 0);
      let i = 0;
      for (; i < pool.length - 1; i++) {
        r -= pool[i]!.w;
        if (r <= 0) break;
      }
      const id = pool[i]!.id;
      out.push({ kind: "temper", id, n: (p.tempers[id] ?? 0) + 1 });
      pool.splice(i, 1);
    }
    return out;
  }

  /** 🛒 / ⚖️ a card round that isn't a level-up (waits if cards are already out) */
  /** 🔄 how many times each player had Дядо Добри dig for other wares this visit (2026-12-06: it was free to abuse) */
  private restocks = new Map<string, number>();

  openSpecial(kind: "shop" | "deal") {
    if (kind === "shop") this.restocks.clear();
    if (this.choosing) {
      this.specials.push(kind);
      return;
    }
    this.choosing = true;
    this.round++;
    this.roundKind = kind;
    this.offers.clear();
    this.picked.clear();
    for (const p of this.players) {
      if (p.gone || p.dead) this.picked.add(p.uid);
      else this.offers.set(p.uid, kind === "shop" ? this.shopOffers(p) : this.dealOffers(p));
    }
    if (this.players.every((p) => this.picked.has(p.uid))) this.checkPicks();
  }

  /** 🛒 what the merchant has: 2 upgrades, bread, a chest, +1 🎲 or a ban — dearer every wave */
  shopOffers(p: Player): Offer[] {
    const w = this.wave;
    const price: Record<WareId, number> = {
      bundle: 200 + 20 * w,
      mythbox: 600 + 50 * w,
      wine: 60 + 10 * w,
      horseshoe: 80 + 10 * w,
      beads: 50 + 8 * w,
      recipe: 150 + 20 * w,
      dice: 40 + 8 * w,
      honey: 45 + 6 * w,
      rakia: 70 + 10 * w,
      cross: 90 + 12 * w,
    };
    const ok = WARE_IDS.filter((id) => {
      if (id === "recipe") return p.weapons.some((x) => !x.evo && x.lvl >= MAX_WEAPON_LEVEL);
      if (id === "dice") return p.weapons.some((x) => !x.evo && x.lvl < MAX_WEAPON_LEVEL);
      if (id === "mythbox") return Math.random() < 0.35; // he doesn't always have it
      if (id === "horseshoe") return !p.wares.has("horseshoe");
      if (id === "cross") return !p.wares.has("cross");
      return true;
    }).sort(() => Math.random() - 0.5);
    const out: Offer[] = ok.slice(0, 4).map((id) => ({ kind: "ware" as const, id, cost: Math.round(price[id]) }));
    // at most RESTOCK_MAX times a visit, each one 75% dearer than the one before
    const n = this.restocks.get(p.uid) ?? 0;
    if (n < RESTOCK_MAX) out.push({ kind: "restock", cost: Math.round((15 + 3 * w) * 1.75 ** n) });
    return out;
  }

  /** 🛒 the old merchant's cards (before 2026-12-03): upgrades, bread, a chest, a reroll, a ban */
  oldShopOffers(p: Player): Offer[] {
    const w = this.wave;
    const out: Offer[] = [];
    const ups = this.candidates(p, true).sort(() => Math.random() - 0.5);
    const fresh = this.candidates(p).filter((o) => "lvl" in o && o.lvl === 1).sort(() => Math.random() - 0.5);
    for (const o of [...ups.slice(0, 2), ...fresh].slice(0, 2)) out.push({ kind: "buy", what: o, cost: Math.round((25 + 9 * w) * ("lvl" in o && o.lvl === 1 ? 1.2 : 1)) });
    if (out.length < 2) for (const o of this.temperOffers(p, 2 - out.length)) out.push({ kind: "buy", what: o, cost: Math.round(30 + 8 * w) });
    out.push({ kind: "buy", what: { kind: "heal" }, cost: Math.round(15 + 3 * w) });
    out.push({ kind: "chest", cost: Math.round(60 + 16 * w) });
    const ban = WEAPON_IDS.filter((id) => !p.weapons.some((x) => x.id === id) && !p.banned.has(id));
    if (Math.random() < 0.5 && ban.length > 3 && p.weapons.length < MAX_WEAPONS) out.push({ kind: "banish", id: pickOne(ban), cost: Math.round(10 + 2 * w) });
    else out.push({ kind: "reroll", cost: Math.round(20 + 4 * w) });
    return out;
  }

  /** ⚖️ three deals (only the ones that make sense now) */
  dealOffers(p: Player): Offer[] {
    const ok = DEAL_IDS.filter((id) => {
      if (id === "blood") return p.weapons.some((x) => !x.evo && x.lvl < MAX_WEAPON_LEVEL);
      if (id === "trade") return Object.keys(p.passives).length > 0 && p.weapons.some((x) => !x.evo);
      if (id === "bossbet") return this.bossBet === 0;
      return true;
    });
    return ok.sort(() => Math.random() - 0.5).slice(0, 3).map((id) => ({ kind: "deal" as const, id }));
  }

  private applyDeal(p: Player, id: DealId) {
    const pi = this.players.indexOf(p);
    const say = (t: string) => this.fx.push([FX.chest, pi, ["⚖️ Сделката е сключена", t]]);
    if (id === "blood") {
      p.deal.hp *= 0.75;
      for (const x of p.weapons) if (!x.evo) x.lvl = Math.min(MAX_WEAPON_LEVEL, x.lvl + 1);
      say("−25% живот, всички оръжия +1 ниво");
    } else if (id === "bossbet") {
      this.bossBet = 1;
      say("следващият бос — двоен живот и двойни щети, но пуска митичен предмет за всички");
    } else if (id === "trade") {
      const ids = Object.keys(p.passives) as PassiveId[];
      const gone = pickOne(ids);
      delete p.passives[gone];
      const w = pickOne(p.weapons.filter((x) => !x.evo));
      w.lvl = MAX_WEAPON_LEVEL;
      w.evo = true;
      p.evos++;
      this.fx.push([FX.evolve, pi, WEAPON_IDS.indexOf(w.id)]);
      say(`${PASSIVES[gone].name} изчезна → ${WEAPONS[w.id].evo.name}!`);
    } else if (id === "glass") {
      p.deal.might += 0.4;
      p.deal.taken += 0.4;
      say("+40% щети, но ударите по теб са с 40% по-силни");
    } else if (id === "greed") {
      this.gold += 150 + 30 * this.wave;
      this.dealHp *= 1.15;
      say(`+${150 + 30 * this.wave} злато сега, враговете +15% живот до края`);
    } else if (id === "haste") {
      p.deal.cd += 0.2;
      p.deal.speed *= 0.85;
      say("оръжията стрелят 20% по-често, ходиш 15% по-бавно");
    }
  }

  /** 🛒 what Дядо Добри's wares do (host side, like everything else) */
  private applyWare(p: Player, id: WareId) {
    const pi = this.players.indexOf(p);
    const say = (t: string) => this.fx.push([FX.chest, pi, [`${WARE_TEXT[id].icon} ${WARE_TEXT[id].name}`, t]]);
    p.wares.add(id);
    if (id === "bundle") {
      const r = Math.max(2, survRollRarity(Math.random, this.diff, p.st.luck ?? 0));
      p.loot.push(r);
      say(`🎒 ${RARITY[r]!.name} предмет — ще го намериш в Снаряжение след играта`);
    } else if (id === "mythbox") {
      const r = Math.random() < 0.2 ? 4 : 3;
      p.loot.push(r);
      say(r === 4 ? "✧ МИТИЧЕН предмет! Дядото се прекръсти." : `🎒 ${RARITY[r]!.name} предмет за след играта`);
    } else if (id === "wine") {
      p.wineW = this.wave + 4;
      this.refreshStats(p);
      say("+40% щети за следващите 3 вълни. Наздраве!");
    } else if (id === "horseshoe") {
      say("+25% късмет, +40% прибиране");
    } else if (id === "beads") {
      p.veilN += 4;
      p.veil = true;
      say("4 удара минават покрай теб");
    } else if (id === "recipe") {
      const w = this.recipeWeapon(p);
      if (w) {
        w.evo = true;
        p.evos++;
        this.fx.push([FX.evolve, pi, WEAPON_IDS.indexOf(w.id)]);
        say(`${WEAPONS[w.id].evo.name}!`);
      }
    } else if (id === "dice") {
      if (Math.random() < 0.5) {
        for (const x of p.weapons) if (!x.evo) x.lvl = Math.min(MAX_WEAPON_LEVEL, x.lvl + 1);
        say("🎉 Шестица! Всички оръжия +1 ниво");
      } else {
        p.hp = Math.max(1, p.hp * 0.5);
        say("💀 Единица… половината живот отиде");
      }
    } else if (id === "honey") {
      p.deal.hp *= 1.15;
      this.refreshStats(p);
      p.hp = p.maxHp;
      say("пълен живот, +15% максимален живот");
    } else if (id === "rakia") {
      p.skillCd = 0;
      p.gear = { ...p.gear, skillCd: (p.gear.skillCd ?? 0) + 20 };
      say("умението е готово и се зарежда 20% по-бързо");
    } else if (id === "cross") {
      p.gear = { ...p.gear, tBoss: (p.gear.tBoss ?? 0) + 40 };
      say("+40% щети срещу босове и елитни");
    }
  }

  private recipeWeapon(p: Player) {
    return p.weapons.find((x) => !x.evo && x.lvl >= MAX_WEAPON_LEVEL);
  }

  /** 🤝 a joint strike: a blast between the two + both get a short power-up */
  private jointStrike(a: Player, b: Player) {
    this.jointCd = 12;
    const x = (a.x + b.x) / 2;
    const y = (a.y + b.y) / 2;
    const dmg = (this.skillDmg(a, 160) + this.skillDmg(b, 160)) * 0.5;
    this.fx.push([FX.banner, `🤝 Сдружен удар — ${a.name} и ${b.name}!`, 2]);
    this.fx.push([FX.boom, Math.round(x), Math.round(y), 420, 0]);
    this.fx.push([FX.boom, Math.round(a.x), Math.round(a.y), 200, 0]);
    this.fx.push([FX.boom, Math.round(b.x), Math.round(b.y), 200, 0]);
    this.grid.each(x, y, 440, (e) => {
      if (dist2(e.x, e.y, x, y) < 440 * 440) {
        this.hurt(e, e.boss ? dmg * 1.5 : dmg, a);
        this.stun(e, 1.2);
      }
    });
    for (const p of [a, b]) {
      p.buffs.might = Math.max(p.buffs.might, 6);
      this.refreshStats(p);
    }
  }

  private openOffers() {
    if (this.pendingLevels <= 0) return;
    this.choosing = true;
    this.round++;
    this.roundKind = "level";
    this.giftRound = this.giftRounds > 0;
    if (this.giftRound) this.giftRounds--;
    this.offers.clear();
    this.picked.clear();
    for (const p of this.players) {
      if (p.gone) {
        this.picked.add(p.uid);
        continue;
      }
      const offers = this.makeOffers(p);
      // 🔨 (2026-12-06, owner) a full build: the temper is given at once, no cards, no pause
      if (offers.every((o) => o.kind === "temper" || o.kind === "heal" || o.kind === "swap")) {
        const t = offers.find((o) => o.kind === "temper");
        if (t && t.kind === "temper") {
          this.apply(p, t);
          this.refreshStats(p);
          this.fx.push([FX.text, Math.round(p.x), Math.round(p.y - 46), `🔨 ${TEMPERS[t.id].icon} ${TEMPERS[t.id].name.replace("Закалка: ", "")} ${temperCount(t.id, p.tempers[t.id] ?? 0)}`, "#ffd34d"]);
        } else {
          // every temper is full: bread + a little gold
          this.heal(p, p.maxHp * 0.3);
          this.gold += 3;
        }
        this.picked.add(p.uid);
        continue;
      }
      this.offers.set(p.uid, offers);
    }
    this.checkPicks();
  }

  /** index = -1 → skip (a little gold instead); the merchant: buy (stays open) or -1 = leave */
  pick(uid: string, index: number): void {
    if (this.rng && Math.random !== this.rng) return this.seeded(() => this.pick(uid, index));
    if (!this.choosing || this.picked.has(uid)) return;
    const p = this.players.find((q) => q.uid === uid);
    const offers = this.offers.get(uid);
    if (!p || !offers) return;
    const o = offers[index];
    if (this.roundKind === "shop") {
      if (o) {
        if (this.gold < offerCost(o)) return;
        this.gold -= offerCost(o);
        if (o.kind === "restock") {
          // other wares on the cart (the price is paid, the list is new)
          this.restocks.set(uid, (this.restocks.get(uid) ?? 0) + 1);
          this.offers.set(uid, this.shopOffers(p));
          this.shopVer++;
          return;
        }
        if (o.kind === "ware") this.applyWare(p, o.id);
        else if (o.kind === "buy") this.apply(p, o.what);
        else if (o.kind === "chest") this.openChest(p);
        else if (o.kind === "reroll") p.rerolls++;
        else if (o.kind === "banish") p.banned.add(o.id);
        this.refreshStats(p);
        this.offers.set(uid, offers.filter((_, i) => i !== index));
        this.shopVer++;
        if (offers.length > 1) return;
      }
      this.picked.add(uid);
      this.checkPicks();
      return;
    }
    if (this.roundKind === "deal") {
      if (o?.kind === "deal") this.applyDeal(p, o.id);
      this.refreshStats(p);
      this.picked.add(uid);
      this.checkPicks();
      return;
    }
    if (o) this.apply(p, o);
    else this.gold += 3;
    this.picked.add(uid);
    this.checkPicks();
  }

  reroll(uid: string): Offer[] | null {
    if (this.rng && Math.random !== this.rng) return this.seeded(() => this.reroll(uid));
    const p = this.players.find((q) => q.uid === uid);
    if (!this.choosing || this.roundKind !== "level" || !p || p.rerolls <= 0 || this.picked.has(uid)) return null;
    p.rerolls--;
    const o = this.makeOffers(p);
    this.offers.set(uid, o);
    return o;
  }

  private checkPicks() {
    if (!this.choosing) return;
    if (this.players.every((p) => p.gone || this.picked.has(p.uid))) {
      if (this.roundKind === "level") this.pendingLevels--;
      this.choosing = false;
      this.roundKind = "level";
      const sp = this.specials.shift();
      if (sp) this.openSpecial(sp);
      else if (this.pendingLevels > 0) this.openOffers();
    }
  }

  apply(p: Player, o: Offer) {
    if (o.kind === "weapon") {
      const before = COMBO_IDS.map((c) => comboTier(p.weapons, c));
      const w = p.weapons.find((x) => x.id === o.id);
      if (w) w.lvl = Math.min(MAX_WEAPON_LEVEL, w.lvl + 1);
      else if (p.weapons.length < MAX_WEAPONS) p.weapons.push({ id: o.id, lvl: 1, evo: false, t: 0.3, t2: 0, on: false });
      this.announceCombos(p, before);
    } else if (o.kind === "passive") {
      p.passives[o.id] = Math.min(PASSIVES[o.id].max, (p.passives[o.id] ?? 0) + 1);
    } else if (o.kind === "gift") {
      p.gifts[o.id] = Math.min(GIFT_MAX, Math.max(p.gifts[o.id] ?? 0, o.lvl));
      this.checkBlessings(p);
    } else if (o.kind === "temper") {
      p.tempers[o.id] = Math.min(temperCap(o.id), (p.tempers[o.id] ?? 0) + 1);
    } else if (o.kind === "swap") {
      const w = p.weapons.find((x) => x.id === o.from);
      if (w && this.gold >= o.cost && !p.weapons.some((x) => x.id === o.id)) {
        const before = COMBO_IDS.map((c) => comboTier(p.weapons, c));
        this.gold -= o.cost;
        p.swaps++;
        w.id = o.id;
        w.evo = false;
        w.t = 0.3;
        w.t2 = 0;
        w.on = false;
        this.announceCombos(p, before);
      } else this.heal(p, p.maxHp * 0.5);
    } else if (o.kind === "gold") {
      this.gold += 25;
    } else {
      this.heal(p, p.maxHp * 0.5);
    }
    this.refreshStats(p);
  }

  drainFx(): Fx[] {
    const f = this.fx;
    this.fx = [];
    return f;
  }
}

export function offerTitle(o: Offer): string {
  if (o.kind === "gift") return `${GIFTS[o.id].icon} ${GIFTS[o.id].name}${o.lvl > 1 ? ` ${o.lvl}` : ""}`;
  if (o.kind === "weapon") return `${WEAPONS[o.id].name}${o.lvl > 1 ? ` ${o.lvl}` : ""}`;
  if (o.kind === "passive") return `${PASSIVES[o.id].icon} ${PASSIVES[o.id].name}${o.lvl > 1 ? ` ${o.lvl}` : ""}`;
  if (o.kind === "temper") return `${TEMPERS[o.id].icon} ${TEMPERS[o.id].name} ${temperCount(o.id, o.n)}`;
  if (o.kind === "swap") return `🔁 ${WEAPONS[o.from].name} → ${WEAPONS[o.id].name} ${o.lvl}`;
  if (o.kind === "buy") return offerTitle(o.what);
  if (o.kind === "chest") return "📦 Сандък";
  if (o.kind === "reroll") return "🎲 +1 ново теглене";
  if (o.kind === "banish") return `🚫 Без ${WEAPONS[o.id].name}`;
  if (o.kind === "deal") return "⚖️ Сделка";
  if (o.kind === "ware") return `${WARE_TEXT[o.id].icon} ${WARE_TEXT[o.id].name}`;
  if (o.kind === "restock") return "🔄 Друга стока";
  return o.kind === "gold" ? "🪙 +25 злато" : "❤️ Хляб и сол (+50% живот)";
}
