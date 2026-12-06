import type { SurvAchId, SurvCurseId, SurvHeroId, SurvMapId, SurvMetaKey, SurvRuneId, SurvSkinId } from "@discord-clone/shared";

// 🧟 Шмиркленд — everything the game is made of: heroes, weapons, passives, evolutions, enemies,
// bosses, map events, curses and the gold shop. Numbers here, behaviour in engine.ts.

/* ───────────── weapons ───────────── */

export type WeaponId =
  | "tsarvul"
  | "prase"
  | "tesla"
  | "kobilitsa"
  | "gaida"
  | "banitsa"
  | "chesan"
  | "rakia"
  | "martenitsa"
  | "pishtov"
  | "sarp"
  | "bradva"
  | "kaval"
  | "kosher"
  | "kazan"
  | "krik"
  | "plashilo"
  | "tebeshir"
  | "cherpak";
export type PassiveId =
  | "salata"
  | "boza"
  | "kafe"
  | "galoshi"
  | "kiselo"
  | "lyutenitsa"
  | "brojenitsa"
  | "rozovo"
  | "detelina"
  | "kozhuh"
  | "chasovnik"
  | "sirene"
  | "med"
  | "lukanka";

/** dmg = damage per hit · cd = seconds between uses · amount = how many · area = size ×
 *  speed = projectile speed (px/s) · pierce = enemies one hit goes through · dur = seconds it lasts */
export interface WStats {
  dmg: number;
  cd: number;
  amount: number;
  area: number;
  speed: number;
  pierce: number;
  dur: number;
}

export interface WeaponDef {
  id: WeaponId;
  name: string;
  desc: string;
  base: WStats;
  /** level 2..8: what changes (cd = seconds less, area/speed = +fraction, others added) */
  ups: Partial<WStats>[];
  evo: { passive: PassiveId; name: string; desc: string };
}

export const MAX_WEAPON_LEVEL = 8;
export const MAX_WEAPONS = 6;
export const MAX_PASSIVES = 6;

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  tsarvul: {
    id: "tsarvul",
    name: "Цървул",
    desc: "Хвърля се по най-близкия враг и се връща при теб като бумеранг. Минава през всички.",
    base: { dmg: 10, cd: 1.6, amount: 1, area: 1, speed: 380, pierce: 999, dur: 1 },
    ups: [{ dmg: 4 }, { amount: 1 }, { area: 0.2 }, { dmg: 5 }, { amount: 1 }, { cd: 0.3 }, { dmg: 8 }],
    evo: { passive: "galoshi", name: "Цървулена вихрушка", desc: "Цървули летят на всички страни, по-големи и по-силни." },
  },
  prase: {
    id: "prase",
    name: "Прасе",
    desc: "Живо прасе хуква през тълпата, блъска враговете и се отразява от краищата на екрана.",
    base: { dmg: 16, cd: 3.2, amount: 1, area: 1, speed: 380, pierce: 999, dur: 2.5 },
    ups: [{ amount: 1 }, { dmg: 8 }, { dur: 0.6 }, { amount: 1 }, { dmg: 8, area: 0.2 }, { cd: 0.6 }, { amount: 1 }],
    evo: { passive: "salata", name: "Глиганът Свирепко", desc: "Огромен глиган, двойни щети, зашеметява враговете." },
  },
  tesla: {
    id: "tesla",
    name: "Тесла",
    desc: "Намотка, която пуска светкавица — прескача от враг на враг.",
    base: { dmg: 12, cd: 1.8, amount: 1, area: 1, speed: 0, pierce: 2, dur: 0 },
    ups: [{ dmg: 6 }, { pierce: 1 }, { amount: 1 }, { dmg: 6 }, { cd: 0.3 }, { pierce: 1 }, { amount: 1, dmg: 8 }],
    evo: { passive: "kafe", name: "Кулата на Тесла", desc: "Още светкавици, повече скокове и мълнии от небето." },
  },
  kobilitsa: {
    id: "kobilitsa",
    name: "Кобилица",
    desc: "Големи кобилици се въртят в широк кръг около теб и помитат всичко наоколо.",
    // (2026-12-02, owner: the orbiting ones were weak) wider circle, bigger, harder, out more of the time
    base: { dmg: 18, cd: 3.2, amount: 2, area: 1, speed: 3.2, pierce: 999, dur: 4 },
    ups: [{ amount: 1 }, { area: 0.25 }, { dmg: 10 }, { amount: 1 }, { dur: 1.5 }, { speed: 0.3, dmg: 7 }, { dmg: 13 }],
    evo: { passive: "kozhuh", name: "Хоро от кобилици", desc: "Не спират да се въртят и са двойно повече." },
  },
  gaida: {
    id: "gaida",
    name: "Гайда",
    desc: "Звукова вълна от теб навън: удря и отблъсква.",
    base: { dmg: 13, cd: 2.4, amount: 1, area: 1, speed: 0, pierce: 999, dur: 0.45 },
    ups: [{ area: 0.2 }, { dmg: 6 }, { cd: 0.3 }, { area: 0.2 }, { dmg: 8 }, { cd: 0.3 }, { dmg: 10 }],
    evo: { passive: "kiselo", name: "Каба гайда", desc: "Огромни вълни, които и забавят враговете." },
  },
  banitsa: {
    id: "banitsa",
    name: "Баница",
    desc: "Хвърля се в дъга към враг и експлодира, където падне.",
    base: { dmg: 22, cd: 2.2, amount: 1, area: 1, speed: 0, pierce: 999, dur: 0.7 },
    ups: [{ amount: 1 }, { dmg: 10 }, { area: 0.2 }, { amount: 1 }, { dmg: 10 }, { cd: 0.3 }, { amount: 1 }],
    evo: { passive: "lyutenitsa", name: "Баница с късмети", desc: "Всяка баница се пръска на късмети, които експлодират пак." },
  },
  chesan: {
    id: "chesan",
    name: "Чесън",
    desc: "Вампирите го мразят: широк облак около теб вреди на всеки, който влезе в него.",
    base: { dmg: 17, cd: 0.5, amount: 1, area: 1, speed: 0, pierce: 999, dur: 0 },
    ups: [{ area: 0.2 }, { dmg: 8 }, { cd: 0.07 }, { area: 0.2 }, { dmg: 9 }, { cd: 0.07 }, { area: 0.25, dmg: 7 }],
    evo: { passive: "boza", name: "Венец от чесън", desc: "По-голям и те лекува, докато има врагове в него." },
  },
  rakia: {
    id: "rakia",
    name: "Ракия",
    desc: "Хвърля шише, което пламва и гори земята.",
    base: { dmg: 9, cd: 3.5, amount: 1, area: 1, speed: 0, pierce: 999, dur: 3 },
    ups: [{ amount: 1 }, { dmg: 4 }, { dur: 1 }, { area: 0.2 }, { amount: 1 }, { dmg: 5 }, { dur: 1 }],
    evo: { passive: "chasovnik", name: "Гроздова от дядо", desc: "Огромни огнени локви, горят дълго." },
  },
  martenitsa: {
    id: "martenitsa",
    name: "Мартеница",
    desc: "Пижо и Пенда сами гонят най-близките врагове.",
    // (2026-11-27: one extra bounce from the start — after a hit it goes on to the next enemy)
    base: { dmg: 7, cd: 1.3, amount: 1, area: 1, speed: 300, pierce: 2, dur: 3 },
    ups: [{ amount: 1 }, { dmg: 3 }, { amount: 1 }, { cd: 0.2 }, { dmg: 4 }, { amount: 1 }, { pierce: 1 }],
    evo: { passive: "detelina", name: "Баба Марта", desc: "Рояк мартеници, пробиват и удрят тройно при критичен удар." },
  },
  pishtov: {
    id: "pishtov",
    name: "Пищов",
    desc: "Старинен пищов — стреля по най-близкия враг.",
    base: { dmg: 13, cd: 1, amount: 1, area: 1, speed: 700, pierce: 1, dur: 1.2 },
    ups: [{ amount: 1 }, { dmg: 5 }, { pierce: 1 }, { cd: 0.15 }, { amount: 1 }, { dmg: 6 }, { pierce: 2 }],
    evo: { passive: "brojenitsa", name: "Хайдушка пушка", desc: "Стреля на осем страни наведнъж." },
  },
  sarp: {
    id: "sarp",
    name: "Сърп",
    desc: "Широк замах пред теб — коси всичко наблизо.",
    base: { dmg: 26, cd: 1.25, amount: 1, area: 1, speed: 0, pierce: 999, dur: 0.2 },
    ups: [{ dmg: 9 }, { area: 0.2 }, { amount: 1 }, { dmg: 12 }, { cd: 0.2 }, { area: 0.2 }, { dmg: 18 }],
    evo: { passive: "lukanka", name: "Жетварска коса", desc: "Замахът обикаля целия кръг около теб." },
  },
  bradva: {
    id: "bradva",
    name: "Брадва",
    desc: "Голяма двуръчна брадва, мятана по дъга право в тълпата. Върти се и сече всичко по пътя.",
    base: { dmg: 26, cd: 1.6, amount: 1, area: 1, speed: 520, pierce: 999, dur: 1 },
    ups: [{ dmg: 8 }, { amount: 1 }, { area: 0.2 }, { dmg: 10 }, { amount: 1 }, { area: 0.25 }, { dmg: 14 }],
    evo: { passive: "kozhuh", name: "Секирата на Крали Марко", desc: "Огромни брадви, които минават през всичко." },
  },
  kaval: {
    id: "kaval",
    name: "Кавал",
    desc: "Ноти излитат на спирала около теб и стигат далеч.",
    base: { dmg: 7, cd: 0.3, amount: 1, area: 1, speed: 300, pierce: 2, dur: 2.2 },
    ups: [{ dmg: 2 }, { amount: 1 }, { pierce: 1 }, { dmg: 3 }, { cd: 0.06 }, { amount: 1 }, { dmg: 4, pierce: 1 }],
    evo: { passive: "sirene", name: "Вълшебният кавал", desc: "Две спирали, нотите пробиват по трима." },
  },
  kosher: {
    id: "kosher",
    name: "Кошер",
    desc: "Рояк пчели кръжи около теб и жили враговете надалеч.",
    base: { dmg: 7, cd: 0.45, amount: 3, area: 1, speed: 280, pierce: 999, dur: 0 },
    ups: [{ amount: 1 }, { dmg: 3 }, { amount: 1 }, { speed: 0.25 }, { dmg: 3 }, { amount: 2 }, { dmg: 5 }],
    evo: { passive: "rozovo", name: "Царицата майка", desc: "Двойно повече пчели, ужилените забавят." },
  },
  kazan: {
    id: "kazan",
    name: "Казан",
    desc: "Слагаш казан с боб, който сам стреля по враговете.",
    base: { dmg: 9, cd: 8, amount: 1, area: 1, speed: 420, pierce: 1, dur: 6 },
    ups: [{ dur: 1.5 }, { dmg: 4 }, { cd: 1 }, { amount: 1 }, { dmg: 5 }, { dur: 2 }, { amount: 1 }],
    evo: { passive: "med", name: "Курбан чорба", desc: "Казанът стреля тройно и лекува всички около него." },
  },
  // (2026-12-01) the car jack became dumbbells (id stays "krik": items, combos and saved games use it)
  krik: {
    id: "krik",
    name: "Гири",
    desc: "Мята гира по враговете — пада, смачква и зашеметява наоколо, после отскача към следващия враг (до 3 пъти).",
    base: { dmg: 26, cd: 2.2, amount: 1, area: 1, speed: 0, pierce: 3, dur: 0.5 },
    ups: [{ dmg: 9 }, { area: 0.2 }, { amount: 1 }, { dmg: 12 }, { cd: 0.4 }, { area: 0.2 }, { amount: 1 }],
    evo: { passive: "kiselo", name: "Чугунени гири", desc: "Двойно повече и по-големи гири, всяко падане тресе земята по-широко и зашеметява по-дълго." },
  },
  tebeshir: {
    id: "tebeshir",
    name: "Тебешир",
    desc: "Хвърля тебешир по най-близкия враг — отскача още към двама.",
    base: { dmg: 11, cd: 1.15, amount: 1, area: 1, speed: 560, pierce: 3, dur: 2 },
    ups: [{ dmg: 4 }, { amount: 1 }, { pierce: 1 }, { cd: 0.15 }, { dmg: 6 }, { amount: 1 }, { dmg: 8, pierce: 1 }],
    evo: { passive: "sirene", name: "Тебешири в три цвята", desc: "Отскача двойно повече и всеки удар вдига облак тебеширен прах." },
  },
  plashilo: {
    id: "plashilo",
    name: "Плашило",
    desc: "Слагаш плашило — враговете наоколо тръгват към него и се парят.",
    base: { dmg: 5, cd: 9, amount: 1, area: 1, speed: 0, pierce: 999, dur: 5 },
    ups: [{ dur: 1 }, { dmg: 3 }, { area: 0.25 }, { cd: 1.5 }, { amount: 1 }, { dur: 2 }, { dmg: 5 }],
    evo: { passive: "chasovnik", name: "Страшилище", desc: "Накрая избухва в огромна експлозия." },
  },
  cherpak: {
    id: "cherpak",
    name: "Черпак",
    desc: "Мята черпака право в най-близкия враг — върти се и минава през всички по пътя.",
    base: { dmg: 16, cd: 1.1, amount: 1, area: 1, speed: 600, pierce: 4, dur: 1.3 },
    ups: [{ dmg: 5 }, { pierce: 2 }, { amount: 1 }, { dmg: 7 }, { cd: 0.2 }, { amount: 1 }, { dmg: 10, pierce: 3 }],
    evo: { passive: "salata", name: "Златният черпак", desc: "Огромен златен черпак минава през всичко, а всеки удар пръска гореща чорба наоколо." },
  },
};

export const WEAPON_IDS = Object.keys(WEAPONS) as WeaponId[];
/** ⚔️ close combat (you must be near: hits hard) / 🏹 from afar, many hits (less per hit) / 💥 thrown blasts in between */
/** 🔥💧⚡☣️ elements (2026-12-02): an enemy that already has one reacts to the next — see ELEMENT_TEXT */
export type Element = "fire" | "water" | "lightning" | "poison";
export const WEAPON_ELEMENT: Partial<Record<WeaponId, Element>> = {
  rakia: "fire",
  banitsa: "fire",
  kazan: "fire",
  kobilitsa: "water",
  kaval: "water",
  tesla: "lightning",
  pishtov: "lightning",
  tebeshir: "lightning",
  cherpak: "water",
  chesan: "poison",
  kosher: "poison",
  martenitsa: "poison",
};
export const ELEMENT_ICON: Record<Element, string> = { fire: "🔥", water: "💧", lightning: "⚡", poison: "☣️" };
export const ELEMENT_TEXT: Record<Element, string> = {
  fire: "🔥 Огън: отровен враг избухва (☣️💥 удря всички наоколо); мокър → пара (💨 забавя, +50% щети)",
  water: "💧 Вода: мокри враговете 3 с — мълния по мокър = ⚡💧 верига, огън по мокър = 💨 пара",
  lightning: "⚡ Мълния: по мокър враг ×1.6 и прескача на 2 съседа; по замръзнал — ❄️⚡ разбива го ×3",
  poison: "☣️ Отрова: трови враговете — огън по отровен = ☣️💥 взрив",
};
export const WEAPON_RANGE: Record<WeaponId, "melee" | "ranged" | "mid"> = {
  sarp: "melee", gaida: "melee", chesan: "melee", kobilitsa: "melee", krik: "melee",
  kaval: "ranged", kosher: "ranged", martenitsa: "ranged", tesla: "ranged", pishtov: "ranged", tebeshir: "ranged", tsarvul: "ranged", cherpak: "mid",
  prase: "mid", banitsa: "mid", rakia: "mid", bradva: "mid", kazan: "mid", plashilo: "mid",
};
export const RANGE_TEXT = { melee: "⚔️ Близък бой — силни удари", ranged: "🏹 Отдалеч — много, но по-слаби удари", mid: "💥 Хвърля се — среден обхват" } as const;

/** Stats of a weapon at a level (1..8), before the player's own stats. */
export function weaponStats(id: WeaponId, level: number): WStats {
  const d = WEAPONS[id];
  const s = { ...d.base };
  for (let i = 0; i < Math.min(level, MAX_WEAPON_LEVEL) - 1; i++) {
    const u = d.ups[i]!;
    if (u.dmg) s.dmg += u.dmg;
    if (u.cd) s.cd = Math.max(0.1, s.cd - u.cd);
    if (u.amount) s.amount += u.amount;
    if (u.area) s.area += u.area;
    if (u.speed) s.speed *= 1 + u.speed;
    if (u.pierce) s.pierce += u.pierce;
    if (u.dur) s.dur += u.dur;
  }
  return s;
}

/** What the next level brings, for the level-up cards. */
export function weaponUpText(id: WeaponId, nextLevel: number): string {
  const u = WEAPONS[id].ups[nextLevel - 2];
  if (!u) return "";
  const a = weaponStats(id, nextLevel - 1);
  const b = weaponStats(id, nextLevel);
  const n = (v: number) => (Math.round(v * 100) / 100).toString();
  const parts: string[] = [];
  if (u.dmg) parts.push(`+${u.dmg} щети на удар`);
  if (u.amount) parts.push(id === "kosher" ? `+${u.amount} пчели` : `+${u.amount} снаряд${u.amount > 1 ? "а" : ""} (${a.amount} → ${b.amount})`);
  if (u.area) parts.push(`атаката е ${Math.round(u.area * 100)}% по-голяма (по-широк обхват)`);
  if (u.cd)
    parts.push(
      id === "kobilitsa"
        ? `⚡ излизат по-често (почивка ${n(a.cd)} → ${n(b.cd)} с)`
        : id === "chesan" || id === "kosher"
          ? `⚡ удря по-често (на всеки ${n(a.cd)} → ${n(b.cd)} с)`
          : `⚡ стреля по-често (на всеки ${n(a.cd)} → ${n(b.cd)} с)`,
    );
  if (u.pierce) parts.push(id === "tesla" ? `+${u.pierce} скок на мълнията` : id === "krik" ? `+${u.pierce} отскок` : `минава през +${u.pierce} враг`);
  if (u.dur) parts.push(id === "kobilitsa" ? `въртят се ${u.dur} с по-дълго` : `действа ${u.dur} с по-дълго`);
  if (u.speed) parts.push(id === "kobilitsa" ? `въртят се ${Math.round(u.speed * 100)}% по-бързо` : `снарядите летят ${Math.round(u.speed * 100)}% по-бързо`);
  return parts.join(" · ");
}

/* ───────────── passives ───────────── */

export interface PassiveDef {
  id: PassiveId;
  name: string;
  icon: string;
  desc: string;
  max: number;
}

export const PASSIVES: Record<PassiveId, PassiveDef> = {
  salata: { id: "salata", name: "Шопска салата", icon: "🥗", desc: "+15% максимален живот.", max: 5 },
  boza: { id: "boza", name: "Боза", icon: "🥤", desc: "Възстановяваш +0.25 живот в секунда.", max: 5 },
  kafe: { id: "kafe", name: "Кафе", icon: "☕", desc: "⚡ Оръжията стрелят 8% по-често (по-кратко време между атаките). Не засяга умението на героя.", max: 5 },
  galoshi: { id: "galoshi", name: "Галоши", icon: "👢", desc: "Движиш се с 10% по-бързо.", max: 5 },
  kiselo: { id: "kiselo", name: "Кисело мляко", icon: "🥛", desc: "Атаките стават 10% по-големи (по-широк обхват).", max: 5 },
  lyutenitsa: { id: "lyutenitsa", name: "Лютеница", icon: "🌶️", desc: "+10% щети за всички оръжия и умения.", max: 5 },
  brojenitsa: { id: "brojenitsa", name: "Броеница", icon: "📿", desc: "+1 снаряд за всяко оръжие (още един цървул, куршум, кобилица…).", max: 2 },
  rozovo: { id: "rozovo", name: "Розово масло", icon: "🌹", desc: "Вдигаш кристали, злато и храна от 30% по-далеч.", max: 5 },
  detelina: { id: "detelina", name: "Четирилистна детелина", icon: "🍀", desc: "+4% шанс за критичен удар (двойни щети) и по-добри неща от сандъците.", max: 5 },
  kozhuh: { id: "kozhuh", name: "Кожух", icon: "🧥", desc: "+1 броня: всеки удар по теб е с 1 по-слаб.", max: 5 },
  chasovnik: { id: "chasovnik", name: "Пясъчен часовник", icon: "⏳", desc: "Атаките траят 10% по-дълго, а снарядите летят 10% по-бързо (и по-далеч).", max: 5 },
  sirene: { id: "sirene", name: "Бяло сирене", icon: "⬜", desc: "+10% опит — вдигаш нива по-бързо.", max: 5 },
  med: { id: "med", name: "Пита мед", icon: "🍯", desc: "Враговете пускат злато с 25% по-често.", max: 5 },
  lukanka: { id: "lukanka", name: "Луканка", icon: "🥓", desc: "+15% щети по босове и елитни врагове.", max: 5 },
};

export const PASSIVE_IDS = Object.keys(PASSIVES) as PassiveId[];

/* ───────────── heroes ───────────── */

export interface HeroDef {
  id: SurvHeroId;
  name: string;
  title: string;
  weapon: WeaponId;
  bonus: string;
  /** stat bonuses (same keys as Stats in engine.ts) */
  stats: Partial<{ maxHp: number; armor: number; area: number; regen: number; might: number; speed: number; magnet: number; cooldown: number; luck: number }>;
  /** quote = what the hero shouts when the skill goes off (a speech bubble) */
  skill: { name: string; desc: string; cd: number; quote: string };
  /** look: clothes, skin, hat colour */
  look: { body: string; trim: string; hat: string; skin: string };
}

export const HEROES: Record<SurvHeroId, HeroDef> = {
  peyo: {
    id: "peyo",
    name: "Бай Шмирко",
    title: "Овчарят",
    weapon: "prase",
    bonus: "+20% живот",
    stats: { maxHp: 0.2 },
    skill: { name: "Стадото", desc: "Две стада овце прегазват всичко от двете страни.", cd: 20, quote: "Ей, овчици — напрееед!" },
    look: { body: "#7a4a26", trim: "#efe4c8", hat: "#1e1a18", skin: "#e9bf96" },
  },
  tseko: {
    id: "tseko",
    name: "Киро Брейка",
    title: "Брейкърът",
    weapon: "tsarvul",
    bonus: "+1 броня, +10% бързина",
    stats: { armor: 1, speed: 0.1 },
    skill: { name: "Брейк на главата", desc: "6 секунди се върти на главата по-бързо — нищо не го лови, засмуква тълпата, мели и удря на всяка секунда, накрая огромен взрив, който зашеметява.", cd: 20, quote: "Брейк на главата, бате!" },
    look: { body: "#2457c7", trim: "#ffffff", hat: "#d9262e", skin: "#d9a57c" },
  },
  nikola: {
    id: "nikola",
    name: "Никола",
    title: "Даскалът по физика",
    weapon: "tebeshir",
    bonus: "атаките са 10% по-големи",
    stats: { area: 0.1 },
    skill: { name: "Верижна мълния", desc: "4 секунди мълнии скачат от враг на враг — 14 вериги по 9 скока, последната е двойна и удря 18.", cd: 20, quote: "Ток и жициии — AC/DC!" },
    look: { body: "#eef0f2", trim: "#2a3550", hat: "#d8d8d8", skin: "#f1cfac" },
  },
  gitsa: {
    id: "gitsa",
    name: "Спаска",
    title: "Майсторката на баници",
    weapon: "banitsa",
    bonus: "+0.4 живот в секунда",
    stats: { regen: 0.4 },
    skill: { name: "Тава баница", desc: "Пир: лекува всички с 60%, вдига падналите, +60% щети и +30% бързина за 8 с — и пуска една огромна баница, която 6 с обикаля в кръг около нея и смачква всичко по пътя.", cd: 20, quote: "Кой е гладен? Баница за всички!" },
    look: { body: "#2a1d2e", trim: "#f4efe4", hat: "#c62f3a", skin: "#efc6a4" },
  },
  strahil: {
    id: "strahil",
    name: "Стоян Колев",
    title: "Големият",
    weapon: "bradva",
    bonus: "+15% щети, +15% живот",
    stats: { might: 0.15, maxHp: 0.15 },
    skill: { name: "Вихър от брадви", desc: "5 секунди се върти с две брадви: смила всичко наоколо, придърпва враговете, поема половин щети; накрая хвърля 12 брадви.", cd: 20, quote: "Наспан съм, нахранен съм, натрениран съм! Ши ва разбия, маняк!" },
    look: { body: "#1b1b1d", trim: "#f2f2f2", hat: "#d4a640", skin: "#d9a57c" },
  },
  vela: {
    id: "vela",
    name: "Вела",
    title: "Самодивата",
    weapon: "martenitsa",
    bonus: "+15% бързина, +30% обхват за вдигане",
    stats: { speed: 0.15, magnet: 0.3 },
    skill: { name: "Самодивско хоро", desc: "Замразява враговете наоколо за 5 секунди — замразените поемат двойни щети.", cd: 20, quote: "Хоро, самодиви — замръзни!" },
    look: { body: "#f4f1ff", trim: "#7ad1a0", hat: "#f2d36b", skin: "#f6dcc6" },
  },
  gosho: {
    id: "gosho",
    name: "Бай Гошууу",
    title: "Кукерът",
    weapon: "gaida",
    bonus: "+2 броня, −5% бързина",
    stats: { armor: 2, speed: -0.05 },
    skill: { name: "Звънци", desc: "Три вълни звън — всяка удря, отблъсква и зашеметява наоколо.", cd: 20, quote: "Дрън-дрън! Гоните ли се, бе?!" },
    look: { body: "#1f1b19", trim: "#e9e3d6", hat: "#b3262b", skin: "#c99a6c" },
  },
  mitko: {
    id: "mitko",
    name: "Митьо Крика",
    title: "Културистът",
    weapon: "krik",
    bonus: "⚡ оръжията стрелят 8% по-често",
    stats: { cooldown: 0.08 },
    skill: { name: "Нацепин!", desc: "Напомпва се за 8 с: става двойно по-голям, +100% щети, огромни гири, поема половин щети и нищо не може да го дръпне или вкопае.", cd: 20, quote: "НАЦЕПИИИН! Сутрин, обед, вечер — Нацепин!" },
    look: { body: "#d4202a", trim: "#ffffff", hat: "#2a1d14", skin: "#d8956a" },
  },
  stana: {
    id: "stana",
    name: "Стана",
    title: "Знахарката",
    weapon: "chesan",
    bonus: "+0.3 живот в секунда, +10% късмет",
    stats: { regen: 0.3, luck: 0.1 },
    skill: { name: "Чумна отвара", desc: "8 секунди облак от отвара трови всичко около теб и лекува дружината; всеки отровен враг, който падне в него, се пръсва и разнася чумата нататък.", cd: 20, quote: "Баба знае билката — пий и мри!" },
    look: { body: "#3c5a3a", trim: "#e8d9a8", hat: "#5f8a3a", skin: "#e8c2a0" },
  },
  uti: {
    id: "uti",
    name: "Ути Бъчваров",
    title: "Шеф готвачът",
    weapon: "cherpak",
    bonus: "+25% живот, +0.3 живот в секунда, −5% бързина",
    stats: { maxHp: 0.25, regen: 0.3, speed: -0.05 },
    skill: { name: "Свинско със зеле", desc: "Вдига огромен казан със свинско със зеле, който 7 секунди върви до него и пръска зеле и мръвки на всички страни; накрая се обръща и залива всичко наоколо.", cd: 20, quote: "Внимание, горещо! Свинско със зеле за всички!" },
    look: { body: "#f6f4ef", trim: "#1d1d20", hat: "#ffffff", skin: "#e8b791" },
  },
};

export const HERO_IDS = Object.keys(HEROES) as SurvHeroId[];

/* ───────────── enemies ───────────── */

export type EnemyId =
  | "rat"
  | "bat"
  | "zombie"
  | "ghost"
  | "vampire"
  | "werewolf"
  | "witch"
  | "blatnik"
  | "kuker"
  | "wolf"
  | "yuda"
  | "pot"
  | "skeleton"
  | "raven"
  | "bear"
  | "firespirit"
  | "spider"
  | "karak"
  | "mora"
  | "lamia"
  | "zmey"
  | "hala"
  | "chuma"
  | "wolfking"
  | "vampking"
  | "ispolin"
  | "samqueen"
  | "swampking"
  | "kukerchief"
  | "ghostking"
  | "bearking"
  | "mimic"
  | "kralimarko"
  | "runchest"
  | "babakriva"
  | "torbalan"
  | "totem"
  | "altar"
  | "velikan"
  | "gorskicar"
  | "blatnamaika"
  | "ledenvelikan"
  | "ognenzmey"
  | "peshtenkral"
  | "morskicar"
  | "poludnitsa"
  | "goryanin"
  | "noshtnitsa"
  | "pesoglavets";

export interface EnemyDef {
  id: EnemyId;
  name: string;
  hp: number;
  speed: number;
  dmg: number;
  r: number;
  xp: number;
  /** wave it starts to show up in (normal waves; 999 = only from events / bosses) */
  from: number;
  boss?: boolean;
  ranged?: boolean;
  /** passes through others (no pushing) */
  ghost?: boolean;
}

export const ENEMIES: Record<EnemyId, EnemyDef> = {
  rat: { id: "rat", name: "Плъх", hp: 7, speed: 80, dmg: 6, r: 10, xp: 1, from: 1 },
  bat: { id: "bat", name: "Прилеп", hp: 6, speed: 104, dmg: 5, r: 9, xp: 1, from: 1 },
  zombie: { id: "zombie", name: "Мъртвец", hp: 20, speed: 50, dmg: 9, r: 13, xp: 2, from: 2 },
  wolf: { id: "wolf", name: "Вълк", hp: 16, speed: 128, dmg: 8, r: 12, xp: 2, from: 3 },
  ghost: { id: "ghost", name: "Таласъм", hp: 16, speed: 72, dmg: 8, r: 12, xp: 2, from: 4, ghost: true },
  vampire: { id: "vampire", name: "Вампир", hp: 34, speed: 66, dmg: 11, r: 13, xp: 3, from: 6 },
  yuda: { id: "yuda", name: "Юда", hp: 26, speed: 78, dmg: 9, r: 12, xp: 3, from: 7, ranged: true, ghost: true },
  werewolf: { id: "werewolf", name: "Върколак", hp: 46, speed: 112, dmg: 13, r: 14, xp: 4, from: 8 },
  witch: { id: "witch", name: "Вещица", hp: 32, speed: 58, dmg: 9, r: 12, xp: 4, from: 9, ranged: true },
  blatnik: { id: "blatnik", name: "Блатник", hp: 60, speed: 42, dmg: 18, r: 22, xp: 8, from: 11 },
  kuker: { id: "kuker", name: "Кукер", hp: 50, speed: 56, dmg: 11, r: 15, xp: 3, from: 999 },
  pot: { id: "pot", name: "Стомна", hp: 1, speed: 0, dmg: 0, r: 12, xp: 0, from: 999 },
  skeleton: { id: "skeleton", name: "Скелет", hp: 22, speed: 62, dmg: 9, r: 12, xp: 2, from: 3 },
  raven: { id: "raven", name: "Гарван", hp: 9, speed: 140, dmg: 6, r: 10, xp: 1, from: 2, ghost: true },
  spider: { id: "spider", name: "Паяк", hp: 18, speed: 118, dmg: 8, r: 12, xp: 2, from: 5 },
  firespirit: { id: "firespirit", name: "Огнен дух", hp: 30, speed: 70, dmg: 10, r: 12, xp: 3, from: 8, ranged: true, ghost: true },
  bear: { id: "bear", name: "Мечка", hp: 85, speed: 46, dmg: 20, r: 22, xp: 9, from: 10 },
  karak: { id: "karak", name: "Караконджул", hp: 2200, speed: 72, dmg: 20, r: 34, xp: 60, from: 999, boss: true },
  mora: { id: "mora", name: "Вещицата Мора", hp: 1600, speed: 60, dmg: 18, r: 30, xp: 80, from: 999, boss: true, ranged: true },
  lamia: { id: "lamia", name: "Ламята Спаска", hp: 2600, speed: 48, dmg: 24, r: 44, xp: 100, from: 999, boss: true, ranged: true },
  zmey: { id: "zmey", name: "Змей Горянин", hp: 3600, speed: 80, dmg: 26, r: 40, xp: 120, from: 999, boss: true, ranged: true },
  hala: { id: "hala", name: "Хала", hp: 4200, speed: 70, dmg: 24, r: 42, xp: 140, from: 999, boss: true, ranged: true, ghost: true },
  chuma: { id: "chuma", name: "Баба Чума", hp: 4600, speed: 52, dmg: 22, r: 30, xp: 150, from: 999, boss: true, ranged: true },
  wolfking: { id: "wolfking", name: "Биг Бад Wolf", hp: 5200, speed: 96, dmg: 28, r: 38, xp: 160, from: 999, boss: true },
  vampking: { id: "vampking", name: "Дракула", hp: 6000, speed: 74, dmg: 30, r: 32, xp: 180, from: 999, boss: true, ranged: true },
  ispolin: { id: "ispolin", name: "Исполинът", hp: 5600, speed: 44, dmg: 34, r: 48, xp: 160, from: 999, boss: true },
  samqueen: { id: "samqueen", name: "Феята на зъбките", hp: 4400, speed: 84, dmg: 22, r: 30, xp: 150, from: 999, boss: true, ranged: true, ghost: true },
  swampking: { id: "swampking", name: "Блатният цар", hp: 5000, speed: 40, dmg: 26, r: 46, xp: 160, from: 999, boss: true, ranged: true },
  kukerchief: { id: "kukerchief", name: "Кукера", hp: 4800, speed: 66, dmg: 26, r: 36, xp: 150, from: 999, boss: true },
  ghostking: { id: "ghostking", name: "Каспър", hp: 4200, speed: 76, dmg: 22, r: 34, xp: 150, from: 999, boss: true, ranged: true, ghost: true },
  bearking: { id: "bearking", name: "Беър Грилз", hp: 6400, speed: 58, dmg: 32, r: 44, xp: 170, from: 999, boss: true },
  mimic: { id: "mimic", name: "Мимикът", hp: 5200, speed: 64, dmg: 28, r: 34, xp: 170, from: 999, boss: true },
  // 🎯 missions: the sanctuaries to break, and each map's final giant
  altar: { id: "altar", name: "Капище", hp: 260, speed: 0, dmg: 0, r: 30, xp: 0, from: 999 },
  velikan: { id: "velikan", name: "Великанът Балкан", hp: 16000, speed: 46, dmg: 34, r: 56, xp: 300, from: 999, boss: true, ranged: true },
  gorskicar: { id: "gorskicar", name: "Горският цар", hp: 21000, speed: 58, dmg: 36, r: 54, xp: 350, from: 999, boss: true, ranged: true },
  blatnamaika: { id: "blatnamaika", name: "Блатната майка", hp: 26000, speed: 40, dmg: 36, r: 58, xp: 400, from: 999, boss: true, ranged: true },
  ledenvelikan: { id: "ledenvelikan", name: "Айс Кюб", hp: 32000, speed: 50, dmg: 40, r: 60, xp: 450, from: 999, boss: true, ranged: true },
  // (2026-12-01) appended at the end: ENEMY_IDS indexes go over the network
  totem: { id: "totem", name: "Тотем", hp: 100, speed: 0, dmg: 0, r: 22, xp: 6, from: 999 },
  kralimarko: { id: "kralimarko", name: "Крали Марко", hp: 3000, speed: 70, dmg: 24, r: 38, xp: 110, from: 999, boss: true, ranged: true },
  // 🎯 (2026-12-02) a task: a chest on legs that runs away from you (harmless, digs itself in after 22 s)
  runchest: { id: "runchest", name: "Бягащ сандък", hp: 60, speed: 150, dmg: 0, r: 16, xp: 10, from: 999 },
  // 🧹🎒 (2026-12-02) two more bosses, appended LAST (network indexes)
  babakriva: { id: "babakriva", name: "Баба Кукуруз", hp: 3400, speed: 56, dmg: 24, r: 40, xp: 120, from: 999, boss: true, ranged: true },
  torbalan: { id: "torbalan", name: "Торбалан", hp: 5800, speed: 64, dmg: 30, r: 46, xp: 170, from: 999, boss: true },
  // 🗺️ (2026-12-03, season 2) the giants of the three new maps, appended LAST (network indexes)
  ognenzmey: { id: "ognenzmey", name: "Огненият змей", hp: 18500, speed: 56, dmg: 35, r: 58, xp: 320, from: 999, boss: true, ranged: true },
  peshtenkral: { id: "peshtenkral", name: "Пещерният трол", hp: 23500, speed: 48, dmg: 38, r: 58, xp: 380, from: 999, boss: true, ranged: true },
  morskicar: { id: "morskicar", name: "Морската хала", hp: 29000, speed: 56, dmg: 38, r: 58, xp: 420, from: 999, boss: true, ranged: true },
  // ☀️🌳🌑🐕 (2026-12-03) two day bosses + two night bosses, appended LAST (network indexes)
  poludnitsa: { id: "poludnitsa", name: "Пенка Лудата", hp: 3600, speed: 78, dmg: 24, r: 34, xp: 130, from: 999, boss: true, ranged: true },
  goryanin: { id: "goryanin", name: "Горянинът", hp: 6000, speed: 50, dmg: 30, r: 48, xp: 180, from: 999, boss: true, ranged: true },
  noshtnitsa: { id: "noshtnitsa", name: "Нощницата", hp: 3400, speed: 84, dmg: 22, r: 32, xp: 130, from: 999, boss: true, ranged: true },
  pesoglavets: { id: "pesoglavets", name: "Рекс Едноокия", hp: 6200, speed: 62, dmg: 32, r: 46, xp: 180, from: 999, boss: true },
};

export const ENEMY_IDS = Object.keys(ENEMIES) as EnemyId[];
/** 🌗 (2026-12-03) when each boss comes: by its legend (not listed = any time) */
export const BOSS_TIME: Partial<Record<EnemyId, "day" | "night">> = {
  karak: "night",
  mora: "night",
  vampking: "night",
  ghostking: "night",
  chuma: "night",
  torbalan: "night",
  samqueen: "night",
  wolfking: "night",
  swampking: "night",
  lamia: "day",
  zmey: "day",
  hala: "day",
  ispolin: "day",
  kukerchief: "day",
  bearking: "day",
  kralimarko: "day",
  babakriva: "day",
  poludnitsa: "day",
  goryanin: "day",
  noshtnitsa: "night",
  pesoglavets: "night",
};
/** the creatures that join the waves at night */
export const NIGHT_MOBS: EnemyId[] = ["bat", "ghost", "vampire", "werewolf", "skeleton"];
/** the easier ones come first (shuffled among themselves), then the rest — no boss twice until all were seen */
export const BOSS_EASY: EnemyId[] = ["karak", "mora", "lamia", "kukerchief", "kralimarko", "babakriva", "poludnitsa", "noshtnitsa"];
export const BOSS_HARD: EnemyId[] = ["wolfking", "chuma", "zmey", "hala", "vampking", "ispolin", "samqueen", "swampking", "ghostking", "bearking", "mimic", "torbalan", "goryanin", "pesoglavets"];
export const BOSS_ORDER: EnemyId[] = [...BOSS_EASY, ...BOSS_HARD];

/** 💀 spells the bosses cast on top of their own attacks */
export type BossMove =
  | "leap"
  | "firering"
  | "meteors"
  | "shield"
  | "summon"
  | "nova"
  | "spiral"
  | "blink"
  | "wall"
  | "acid"
  // (2026-11-30) more kinds, so every boss can have its own
  | "barrage"
  | "dash3"
  | "pull"
  | "root"
  | "drain"
  | "trail"
  | "clones"
  | "quake"
  // (2026-12-01) Крали Марко
  | "mustache"
  // (2026-12-02) Баба Кукуруз + Торбалан
  | "broom"
  | "jars"
  | "hoe"
  | "sack"
  | "hops"
  // co-op only (2+ players, from phase 2)
  | "mark"
  | "share";
export const BOSS_MOVE_DESC: Record<BossMove, string> = {
  leap: "скача върху теб (червен кръг на земята)",
  firering: "обръч от огън се свива към теб — претъркаляй се през него",
  meteors: "камъни падат от небето (червени кръгове)",
  shield: "щит — поема 80% от щетите за малко",
  summon: "вика помощ около теб",
  nova: "взрив около себе си (голям червен кръг)",
  spiral: "спира и върти спирала от снаряди",
  blink: "изчезва и се появява до теб с кръг от снаряди",
  wall: "стена от снаряди с една пролука",
  acid: "отровни локви падат около теб (зелени кръгове)",
  barrage: "залп от своите снаряди право към теб",
  dash3: "три бързи щурма един след друг (червени линии)",
  pull: "придърпва те към себе си — тичай настрани",
  root: "кръг на земята: хване ли те, едва се движиш 2 с",
  drain: "изсмуква живот от теб и се лекува",
  trail: "оставя отровна диря след себе си",
  clones: "вика свои двойници / слуги",
  quake: "три вълни камъни падат около него",
  mustache: "върти се с мустака и те гони — стой извън кръга (удря чак щом мустакът се разпери)",
  broom: "яхва метлата и прелита през арената по червената ивица — 2 пъти (побесняла: 3), мръдни встрани",
  jars: "мята буркани по теб — падат в кръговете, пръскат стъкла и оставят лепкава туршия (забавя)",
  hoe: "вдига мотиката — дълга ивица пред нея (побесняла: три), после я забива и земята се цепи",
  sack: "разтваря чувала пред себе си — хване ли те, си в чувала: не мърдаш, боли, после те изхвърля",
  hops: "три тролски скока един след друг — всяко приземяване удря в кръга и пръска камъни",
  mark: "(кооп) бележи един от вас — той да избяга от другите, взривът удря всички около него",
  share: "(кооп) голям кръг — застанете вътре заедно, ударът се дели между всички в него",
};
/* ───────────── 💀 boss fights v2 (2026-12-01) ───────────── */
/** the third phase's big move: one per boss, it needs its own answer */
export type BossUltKind = "sweep" | "dark" | "safe" | "decoy" | "rockfall" | "bullethell" | "stampede";
export const ULT_DESC: Record<BossUltKind, string> = {
  sweep: "ръце от снаряди се въртят по цялата арена — тичай с пролуката или мини през нея с претъркулване",
  dark: "пада мрак — виждаш само около себе си, а той напада от тъмното",
  safe: "отрова залива всичко освен 3 светли кръга — влез в някой, преди да изгърми (3 пъти)",
  decoy: "става на 3 сандъка — само единият е истинският; удари него",
  rockfall: "скали падат навсякъде на 3 вълни — намери празните места",
  bullethell: "две спирали от снаряди в противоположни посоки + пръстени с пролука",
  stampede: "сенки препускат през арената по червените ивици — излез от тях",
};
export const BOSS_ULT: Partial<Record<EnemyId, { k: BossUltKind; name: string }>> = {
  karak: { k: "stampede", name: "🐺 Нощен лов" },
  mora: { k: "dark", name: "🌑 Вечна нощ" },
  lamia: { k: "safe", name: "🐍 Отровен потоп" },
  kukerchief: { k: "stampede", name: "🔔 Кукерско шествие" },
  kralimarko: { k: "sweep", name: "🥨 Мустакът на юнака" },
  zmey: { k: "sweep", name: "🔥 Огнена въртележка" },
  hala: { k: "sweep", name: "🌪️ Вихрушка над света" },
  chuma: { k: "safe", name: "☠️ Чумата" },
  wolfking: { k: "stampede", name: "🐺 Глутницата препуска" },
  vampking: { k: "bullethell", name: "🩸 Кървава луна" },
  ispolin: { k: "rockfall", name: "🪨 Срутване" },
  samqueen: { k: "bullethell", name: "💫 Самодивско хоро" },
  swampking: { k: "safe", name: "🌊 Блатото прелива" },
  ghostking: { k: "dark", name: "👻 Нощта на мъртвите" },
  bearking: { k: "rockfall", name: "🐻 Лавина" },
  babakriva: { k: "rockfall", name: "🫙 Цялата зимнина от тавана" },
  torbalan: { k: "dark", name: "🌑 Нощта на Торбалана" },
  ognenzmey: { k: "bullethell", name: "🔥 Огнен дъжд" },
  peshtenkral: { k: "dark", name: "🕯️ Мракът на пещерата" },
  morskicar: { k: "safe", name: "🌊 Приливът" },
  poludnitsa: { k: "sweep", name: "☀️ Слънцето в зенита" },
  goryanin: { k: "stampede", name: "🌳 Гората тръгва" },
  noshtnitsa: { k: "dark", name: "🌑 Безлунна нощ" },
  pesoglavets: { k: "bullethell", name: "🐺 Големият лов" },
  mimic: { k: "decoy", name: "📦 Кой е истинският?" },
  velikan: { k: "rockfall", name: "⛰️ Свлачище" },
  gorskicar: { k: "stampede", name: "🦌 Горският бяг" },
  blatnamaika: { k: "safe", name: "🫧 Тинен потоп" },
  ledenvelikan: { k: "sweep", name: "❄️ Ледена буря" },
};
/** bosses that raise 3 totems in phase 2: while one stands, the boss takes 80% less */
export const BOSS_TOTEMS = new Set<EnemyId>(["kukerchief", "samqueen", "swampking", "ghostking", "vampking", "gorskicar"]);
/** what each boss calls when it summons / clones (its own kind of helpers), and what its barrage throws */
export const BOSS_SUMMON: Partial<Record<EnemyId, EnemyId>> = {
  karak: "skeleton",
  chuma: "rat",
  wolfking: "wolf",
  vampking: "bat",
  ghostking: "ghost",
  swampking: "blatnik",
  kukerchief: "kuker",
  mimic: "rat",
  mora: "witch",
  samqueen: "yuda",
  lamia: "spider",
  zmey: "firespirit",
  hala: "raven",
  ispolin: "zombie",
  bearking: "wolf",
  gorskicar: "wolf",
  blatnamaika: "blatnik",
  babakriva: "raven",
  torbalan: "rat",
  ognenzmey: "firespirit",
  peshtenkral: "spider",
  morskicar: "blatnik",
  poludnitsa: "raven",
  goryanin: "bear",
  noshtnitsa: "ghost",
  pesoglavets: "wolf",
};
export const BOSS_CLONE: Partial<Record<EnemyId, EnemyId>> = {
  mora: "witch",
  samqueen: "yuda",
  vampking: "vampire",
  ghostking: "ghost",
  karak: "werewolf",
};
/** ☠️ from difficulty 4 on, each level gives every boss one more trick (on top of its own spells) */
export const DIFF_MECHANICS: { from: number; name: string; desc: string }[] = [
  { from: 4, name: "😡 Ранни фази", desc: "фаза 2 и 3 идват по-рано (при 75% и 45% живот)" },
  { from: 5, name: "🛡️ Свита", desc: "на всеки 15 с вика двама елитни помощници" },
  { from: 6, name: "🧱 Щит при 50%", desc: "веднъж: щит за 6 с и взрив около себе си" },
  { from: 7, name: "⚡ Двойни магии", desc: "магиите идват два пъти по-често" },
  { from: 8, name: "☠️ Отровна следа", desc: "постоянно оставя отрова по пътя си" },
  { from: 9, name: "💀 Възраждане", desc: "веднъж се изправя с 35% живот" },
  { from: 10, name: "🔥 Пъкъл", desc: "още по-бързи магии и снаряди" },
];
/** ☠️ each difficulty level teaches every boss one more spell, in this order (missing ones only) */
export const DIFF_MOVES: BossMove[] = ["nova", "wall", "meteors", "spiral", "summon", "firering", "acid", "blink", "leap", "shield"];
export const DIFF_SPELL_NAMES: Record<BossMove, string> = {
  leap: "☠️ Скок на гнева",
  firering: "☠️ Пъкленият обръч",
  meteors: "☠️ Звезден дъжд",
  shield: "☠️ Каменна кожа",
  summon: "☠️ Зов на ордата",
  nova: "☠️ Взрив на мрака",
  spiral: "☠️ Черна вихрушка",
  blink: "☠️ Сянка",
  wall: "☠️ Стената",
  acid: "☠️ Отровен дъжд",
  barrage: "☠️ Залп",
  dash3: "☠️ Щурм",
  pull: "☠️ Придърпване",
  root: "☠️ Вкопаване",
  drain: "☠️ Изсмукване",
  trail: "☠️ Отровна диря",
  clones: "☠️ Слуги",
  quake: "☠️ Земетръс",
  mustache: "🥨 Мустакова въртележка",
  broom: "🧹 Метла",
  jars: "🫙 Буркани",
  hoe: "⛏️ Мотика",
  sack: "🎒 Чувал",
  hops: "🦶 Скокове",
  mark: "🎯 Белег",
  share: "🤝 Общ удар",
};
export const DIFF_NAMES = ["Нормално", "Трудно I", "Трудно II", "Трудно III", "Кошмар I", "Кошмар II", "Кошмар III", "Пъкъл I", "Пъкъл II", "Пъкъл III", "Пъкъл IV"];
/** what a difficulty does (shown in the menu) */
export const diffText = (d: number) =>
  d === 0
    ? "Обичайната игра (вече не е лесна)."
    : `Врагове +${30 * d}% живот, +${15 * d}% щети, +${18 * d}% повече и по-бързи, още елитни; босовете +${30 * d}% живот, ${d <= 3 ? `${2 + d} от петте си магии` : `всичките си 5 магии и ${d - 3} нови механики`}${d >= 3 ? ", побесняват при 70%" : ""}. Награда: ×${(1 + 0.25 * d).toFixed(2)} злато, повече и по-редки предмети.`;

/* ───────────── 🎒 gear texts ───────────── */

/** item rarity: white → blue → yellow → orange, the classic loot colours */
export const RARITY: { name: string; color: string }[] = [
  { name: "Обикновен", color: "#c8c8c8" },
  { name: "Магически", color: "#8888ff" },
  { name: "Рядък", color: "#ffff77" },
  { name: "Уникален", color: "#e0782c" },
  { name: "Митичен", color: "#ff3d7f" },
  { name: "Сет", color: "#3fdc5a" },
];

/** 🟢 SET ITEMS (2026-12-06, owner): one green set per hero; bonuses at 2 / 4 / 6 / 10 pieces (SURV_SET_TIERS).
 *  main / accent recolour the worn pieces, glow = the aura / particles, emblem over the head from 6 pieces. */
export interface SetDef {
  name: string;
  /** "на …" after a piece's noun */
  of: string;
  emblem: string;
  main: string;
  accent: string;
  glow: string;
  bonus: [string, string, string, string];
}
export const SURV_SETS: Record<SurvHeroId, SetDef> = {
  peyo: {
    name: "Балканският чобанин",
    of: "на Балканския чобанин",
    emblem: "🐑",
    main: "#efe9da",
    accent: "#8a5a2b",
    glow: "#fff4d6",
    bonus: ["+30% щети на прасето", "+1 прасе", "Стадото на умението е двойно и оставя руно, което забавя", "🐕 КУЧЕТАТА ПАЗАЧИ: две призрачни овчарки тичат с теб, хапят и зашеметяват всичко, което се приближи"],
  },
  tseko: {
    name: "Диджеят",
    of: "на Диджея",
    emblem: "🎧",
    main: "#7a2cff",
    accent: "#2ef2ff",
    glow: "#c04bff",
    bonus: ["+1 цървул", "На всеки 8 с бас удар отблъсква всичко около теб", "Брейкът оставя ехо — твое копие, което върти същото", "🔊 DROP THE BASS: на 30 с целият екран замръзва за 3 с, а 8 с след това всеки скок е ударна вълна ×5"],
  },
  nikola: {
    name: "Тесла",
    of: "на Тесла",
    emblem: "⚡",
    main: "#2a4a7a",
    accent: "#5fd4ff",
    glow: "#7fe0ff",
    bonus: ["+1 отскок на тебешира", "Всеки 5-и тебешир е мълния през 5 врага", "Мълниите мокрят и удрят мокрите ×2", "⛈️ БУРЯ В КЛАСНАТА СТАЯ: веригата от умението не спира, докато има врагове наоколо (до 15 с), и всеки скок е по-силен"],
  },
  gitsa: {
    name: "Златната точилка",
    of: "на Златната точилка",
    emblem: "🥧",
    main: "#e8b030",
    accent: "#fff1b0",
    glow: "#ffd34d",
    bonus: ["Баниците са 20% по-големи", "Убитите понякога пускат баница, която лекува", "Гощавката вдига падналите с пълен живот", "👵 БАБА ЗНАЕ НАЙ-ДОБРЕ: голямата баница обикаля около теб завинаги, а умението пуска още 3 огромни"],
  },
  strahil: {
    name: "Яростта",
    of: "на Яростта",
    emblem: "😡",
    main: "#2a1a14",
    accent: "#ff3b2f",
    glow: "#ff4a3a",
    bonus: ["+25% щети на брадвата", "Убийствата трупат ярост 😡", "При пълна ярост брадвите стават огромни", "🪓 ШИ ВА РАЗБИЯ!: при 100 ярост 8 с не можеш да умреш, брадвите се въртят като торнадо около теб, щети ×3, всяко убийство удължава"],
  },
  vela: {
    name: "Зимната царица",
    of: "на Зимната царица",
    emblem: "❄️",
    main: "#bfeaff",
    accent: "#ffffff",
    glow: "#a8e8ff",
    bonus: ["Мартениците забавят", "Замразените поемат +50% щети", "Хорото замразява по-надалеч и по-дълго", "🌨️ ВЕЧНА ЗИМА: около теб вечно вали сняг (враговете в него — наполовина по-бавни); замразените се пръсват на ледени късове, които замразяват съседите — верижно"],
  },
  gosho: {
    name: "Сурвакарят",
    of: "на Сурвакаря",
    emblem: "🔔",
    main: "#c0262c",
    accent: "#ffd34d",
    glow: "#ff5fa2",
    bonus: ["+20% размер на гайдата", "Всеки тон на гайдата и всеки звън хвърлят искри", "5 вълни звънци вместо 3", "🎆 НОВОГОДИШНА НОЩ: на 10 с звънците бият по целия екран — всички врагове зашеметени за 1,5 с, и фойерверки, които удрят"],
  },
  mitko: {
    name: "Протеинът",
    of: "на Протеина",
    emblem: "💪",
    main: "#1a1a1e",
    accent: "#ff8a1f",
    glow: "#ffb04a",
    bonus: ["+15% живот", "Убитите понякога пускат шейк 🥤 (+5% живот)", "Помпата лекува 30%", "📦 КАШОН ПРОТЕИН: всеки шейк — +5% щети и размер (до 10); на 10 си напомпан завинаги, до първия удар"],
  },
  stana: {
    name: "Чумната докторка",
    of: "на Чумната докторка",
    emblem: "☠️",
    main: "#1b1b1b",
    accent: "#5cff7a",
    glow: "#5cff7a",
    bonus: ["+25% обхват на чесъна", "Чесънът трови, а отровата прескача от враг на враг", "Облакът от умението е двоен", "👻 ЧЕРНАТА СМЪРТ: всеки умрял от отрова става зелен дух, който лети към най-близкия враг и се пръсва — верижно"],
  },
  uti: {
    name: "Звезда Мишлен",
    of: "на Звездата Мишлен",
    emblem: "⭐",
    main: "#111114",
    accent: "#ffd76a",
    glow: "#ffd76a",
    bonus: ["Черпакът минава през +2 врага", "+1 черпак", "Два казана", "👨‍🍳 КУХНЯТА Е ОТВОРЕНА!: на 15 с пада ястие — скара (гори), табла (лекува всички) или казан (стреля); понякога и трите"],
  },
};
/** a set piece's noun by slot kind */
export const SET_PIECE: Record<string, string> = {
  weapon: "Оръжието",
  helmet: "Шапката",
  shoulders: "Нараменниците",
  armor: "Елекът",
  gloves: "Ръкавиците",
  pants: "Потурите",
  boots: "Обувките",
  amulet: "Амулетът",
  ring: "Пръстенът",
};
/** a line under the name of a unique item, by kind */
export const ITEM_FLAVOUR: Record<string, string> = {
  weapon: "Дядо ми го е носил. И неговият дядо. Никой не го е мил.",
  helmet: "Главата си пазиш — с нея мислиш. Понякога.",
  shoulders: "Тежко е на раменете, ама поне не духа.",
  armor: "Шито на ръка, по нощите, на светлината на свещ.",
  gloves: "Който хване, не пуска.",
  pants: "Широки отгоре, тесни отдолу — за бой и за хоро.",
  boots: "Минали са през три планини и едно блато.",
  amulet: "От баба — против уроки и против таласъми.",
  ring: "Пасва на всеки пръст. Подозрително.",
};
/** a mythic item's line */
export const MYTHIC_FLAVOUR = "Изкован, когато планините са били млади.";
/** the line under a rare / unique name: what kind of thing it is */
export const KIND_TEXT: Record<string, string> = {
  weapon: "Оръжие",
  helmet: "Шапка",
  shoulders: "Нараменници",
  armor: "Дреха",
  gloves: "Ръкавици",
  pants: "Гащи",
  boots: "Обувки",
  amulet: "Амулет",
  ring: "Пръстен",
};
export const ITEM_TEXT: Record<string, { name: string; icon: string }> = {
  gega: { name: "Овчарска гега", icon: "🦯" },
  hlopka: { name: "Медна хлопка", icon: "🔔" },
  maratonki: { name: "Златни маратонки", icon: "👟" },
  kasket: { name: "Брейк каскет", icon: "🧢" },
  bobina: { name: "Показалката на даскала", icon: "📏" },
  kreda: { name: "Тебешир на даскала", icon: "🖍️" },
  tava: { name: "Медна тава", icon: "🍳" },
  tochilka: { name: "Точилка", icon: "🥖" },
  dvuraka: { name: "Двуръка брадва", icon: "🪓" },
  kolan: { name: "Борчески колан", icon: "🥋" },
  venets: { name: "Самодивски венец", icon: "💐" },
  pesen: { name: "Самодивска песен", icon: "🎵" },
  kozagaida: { name: "Козя гайда", icon: "🎶" },
  maska: { name: "Кукерска маска", icon: "👹" },
  hidrokrik: { name: "Чугунена гира", icon: "🏋️" },
  klyuch: { name: "Гаечен ключ", icon: "🔩" },
  hurka: { name: "Знахарска хурка", icon: "🪄" },
  zlatencherpak: { name: "Златен черпак", icon: "🥄" },
  satar: { name: "Сатър", icon: "🔪" },
  bilki: { name: "Торба билки", icon: "🌿" },
  kozhuh: { name: "Кожух", icon: "🧥" },
  elek: { name: "Шит елек", icon: "🦺" },
  poyas: { name: "Тъкан пояс", icon: "🎗️" },
  yamurluk: { name: "Ямурлук", icon: "🧶" },
  muska: { name: "Муска", icon: "🧿" },
  sinchets: { name: "Синчец", icon: "🌼" },
  monista: { name: "Мониста", icon: "🪙" },
  oko: { name: "Синьо око", icon: "👁️" },
  pero: { name: "Змейово перо", icon: "🪶" },
  kalpak: { name: "Калпак", icon: "🎩" },
  shlem: { name: "Шлем на юнак", icon: "🪖" },
  kachulka: { name: "Знахарска качулка", icon: "🧙" },
  naplechnitsi: { name: "Кожени нараменници", icon: "🛡️" },
  valcha: { name: "Вълча кожа", icon: "🐺" },
  pelerina: { name: "Самодивска пелерина", icon: "🧣" },
  kovashki: { name: "Ковашки ръкавици", icon: "🧤" },
  pleteni: { name: "Плетени ръкавици", icon: "🧶" },
  strelets: { name: "Ръкавици на стрелец", icon: "🏹" },
  poturi: { name: "Потури", icon: "👖" },
  benevretsi: { name: "Беневреци", icon: "🩳" },
  shalvari: { name: "Шалвари", icon: "🩲" },
  botushi: { name: "Ботуши на хайдутин", icon: "🥾" },
  bivolski: { name: "Цървули от бивол", icon: "👞" },
  krilati: { name: "Крилати опинци", icon: "🪽" },
  srebaren: { name: "Сребърен пръстен", icon: "💍" },
  venchalen: { name: "Венчален пръстен", icon: "💍" },
  rubin: { name: "Пръстен с рубин", icon: "♦️" },
  pechat: { name: "Печат на царя", icon: "🔱" },
  zmiya: { name: "Змийски пръстен", icon: "🐍" },
};
export const SLOT_TEXT = {
  weapon: "Оръжие",
  helmet: "Шапка / шлем",
  shoulders: "Рамене",
  armor: "Гърди",
  gloves: "Ръкавици",
  pants: "Гащи",
  boots: "Обувки",
  amulet: "Амулет",
  ring: "Пръстен",
  ring1: "Пръстен",
  ring2: "Пръстен",
} as const;
/** an empty slot shows this */
export const SLOT_ICON: Record<string, string> = { weapon: "⚔️", helmet: "🪖", shoulders: "🦺", armor: "🧥", gloves: "🧤", pants: "👖", boots: "🥾", amulet: "📿", ring1: "💍", ring2: "💍" };
export const GEAR_STAT_TEXT: Record<string, (v: number) => string> = {
  setN: (v) => `🟢 ${v} части от сета`,
  might: (v) => `+${v}% щети (всичко)`,
  maxHp: (v) => `+${v}% максимален живот`,
  armor: (v) => `+${v} броня (всеки удар по теб е с ${v} по-слаб)`,
  regen: (v) => `+${v} живот в секунда`,
  cooldown: (v) => `⚡ оръжията стрелят ${v}% по-често`,
  area: (v) => `+${v}% размер на атаките`,
  speed: (v) => `+${v}% бързина на движение`,
  magnet: (v) => `+${v}% обхват за вдигане`,
  critDmg: (v) => `+${v}% критични щети`,
  luck: (v) => `+${v}% късмет (критични удари, по-добри сандъци и предмети)`,
  crit: (v) => `+${v}% шанс за критичен удар (двойни щети)`,
  xp: (v) => `+${v}% опит`,
  greed: (v) => `+${v}% злато`,
  skillDmg: (v) => `🔮 умението (Q/E) удря с ${v}% по-силно`,
  skillCd: (v) => `🔮 умението (Q/E) се зарежда ${v}% по-бързо`,
  heroWeapon: (v) => `+${v}% щети на оръжието на героя`,
  amount: (v) => `+${Math.min(4, v)} снаряд${v > 1 ? "а" : ""} (само от оръжие)`,
  uDashBolt: (v) => `✦ претъркулването мята ${v} мълнии`,
  uKillNova: (v) => `✦ всеки 12-и убит враг избухва (${v} мощ)`,
  uLastStand: (v) => `✦ под 25% живот: ${v} с неуязвим и двойни щети (веднъж на 60 с)`,
  uFireSteps: (v) => `✦ оставяш огнени стъпки (${v} щети/с)`,
  uBurnAura: (v) => `✦ враговете до теб горят (${v} щети/с)`,
  uCritHeal: (v) => `✦ критичните удари лекуват ${v} живот`,
  uFullHp: (v) => `✦ +${v}% щети, докато си над 80% живот`,
  uThorns: (v) => `✦ който те удари, поема ${v}× щетите`,
  uGoldKill: (v) => `✦ ${v}% от убитите пускат монета`,
  mPhoenix: (v) => `✧ Огнен пръстен: на всеки 15 с пламва огън около теб (${v} мощ)`,
  mStorm: (v) => `✧ Буря: на всеки 15 с мълнии удрят 6 врага (${v} мощ)`,
  mLeech: () => `✧ Извор: на всеки 15 с те лекува с 5% живот`,
  mChrono: (v) => `✧ Спряно време: на всеки 15 с враговете около теб замръзват за ${v} с`,
  mCritBoom: (v) => `✧ Метеори: на всеки 15 с 4 метеора падат върху враговете (${v} мощ)`,
  mVolley: () => `✧ Щит: на всеки 15 с си неуязвим за 1.5 с`,
  tBoss: (v) => `★ +${v}% щети срещу босове и елитни`,
  tFirst: (v) => `★ +${v}% щети срещу врагове с почти пълен живот`,
  tCrit: (v) => `★ критичните удари са с ${v}% по-силни`,
  tLowHp: (v) => `★ под 35% живот: +${v}% щети`,
  tSkillHeal: (v) => `★ умението те лекува с ${v}% живот`,
  tSkillShield: (v) => `★ след умението си неуязвим ${v} с`,
  tSkillRush: (v) => `★ след умението +40% бързина за ${v} с`,
  tRevive: (v) => `★ веднъж на игра ставаш с ${v}% живот, вместо да паднеш`,
  tDashNova: (v) => `★ претъркулването завършва с взрив (${v} мощ)`,
  tKillHeal: (v) => `★ всеки 10-и убит враг те лекува с ${v}%`,
};

/** every boss has its own two spells (with its own names) */
/** every boss: its own five spells (with its own names). Normal difficulty = the first two, each of difficulty 1 / 2 / 3
 *  adds the next one; the final giants keep their three */
export const BOSS_SPELLS: Partial<Record<EnemyId, [BossMove, string][]>> = {
  karak: [["leap", "⤴️ Скок от гроба"], ["summon", "⚰️ Гробищна свита"], ["dash3", "🐾 Бяг в нощта"], ["trail", "🌑 Черна диря"], ["clones", "🐺 Върколаци"]],
  mora: [["spiral", "🌀 Кошмарна спирала"], ["blink", "💤 Сънна стъпка"], ["clones", "👥 Сънни двойници"], ["root", "🕸️ Сънна парализа"], ["barrage", "💀 Кошмари"]],
  lamia: [["acid", "🐍 Отровна слюнка"], ["wall", "🐉 Опашка-стена"], ["barrage", "🔥 Огнено дихание"], ["trail", "🐍 Слузеста диря"], ["summon", "🕷️ Паешко гнездо"]],
  kukerchief: [["nova", "🔔 Звънът на хлопките"], ["firering", "🔥 Кукерски огнен кръг"], ["summon", "👹 Кукерска дружина"], ["dash3", "🔔 Кукерски бяг"], ["quake", "🥁 Тропот"]],
  zmey: [["meteors", "☄️ Огнен дъжд"], ["firering", "🔥 Огнен обръч"], ["barrage", "🔥 Огнено дихание"], ["dash3", "🐲 Пикиране"], ["summon", "🔥 Огнени духове"]],
  hala: [["wall", "🌪️ Буреносен фронт"], ["spiral", "🌀 Вихрушка"], ["pull", "🌪️ Смерч"], ["barrage", "🌀 Вихри"], ["meteors", "🧊 Градушка"]],
  chuma: [["acid", "☠️ Чумав облак"], ["summon", "🐀 Плъхове от мазето"], ["trail", "☠️ Чумава диря"], ["root", "🤒 Треска"], ["drain", "🩸 Изсмукване"]],
  wolfking: [["leap", "🐺 Вълчи скок"], ["nova", "🌕 Вой към луната"], ["summon", "🐺 Глутницата"], ["dash3", "🐺 Вълчи бяг"], ["root", "🦷 Захапка"]],
  vampking: [["blink", "🦇 Кървава мъгла"], ["shield", "🩸 Кървав щит"], ["drain", "🩸 Изпиване"], ["summon", "🦇 Ято прилепи"], ["clones", "🧛 Вампирски слуги"]],
  ispolin: [["meteors", "🪨 Канари"], ["nova", "💥 Удар в земята"], ["quake", "💥 Земетръс"], ["dash3", "🦣 Тичане"], ["barrage", "🪨 Хвърля скали"]],
  samqueen: [["spiral", "💫 Самодивско хоро"], ["shield", "🌸 Венец от билки"], ["clones", "💃 Самодиви"], ["root", "🌿 Омагьосване"], ["pull", "🎶 Песента на самодивите"]],
  swampking: [["wall", "🌊 Тинеста вълна"], ["shield", "🪵 Тинеста броня"], ["summon", "🐸 Блатници"], ["root", "🌿 Тиня до колене"], ["trail", "🫧 Тинеста диря"]],
  ghostking: [["blink", "👻 През стените"], ["summon", "💀 Свитата на мъртвите"], ["clones", "👻 Призраци"], ["drain", "💀 Студен допир"], ["root", "⛓️ Вериги"]],
  bearking: [["leap", "🐻 Мечи скок"], ["shield", "🧥 Дебела кожа"], ["dash3", "🐻 Мечи бяг"], ["quake", "🐾 Тропот"], ["nova", "🐻 Рев"]],
  mimic: [["leap", "🦷 Захлопване"], ["summon", "📦 Сандъчета"], ["pull", "👅 Езикът"], ["barrage", "🪙 Фалшиви монети"], ["dash3", "🦷 Подскоци"]],
  velikan: [["meteors", "🪨 Скалите на Балкана"], ["leap", "⛰️ Стъпката на великана"], ["nova", "💥 Удар в земята"], ["quake", "⛰️ Свлачище"], ["barrage", "🪨 Хвърля скали"]],
  gorskicar: [["summon", "🐺 Горската свита"], ["wall", "🌲 Стена от дървета"], ["leap", "🦌 Скок през гората"], ["root", "🌿 Корени"], ["dash3", "🦌 Тичане през гората"]],
  blatnamaika: [["acid", "🫧 Тинести мехури"], ["spiral", "🌀 Водовъртеж"], ["summon", "🐸 Децата на блатото"], ["pull", "🌀 Въртоп"], ["trail", "🫧 Тинеста диря"]],
  kralimarko: [["mustache", "🥨 Мустакова въртележка"], ["leap", "🐎 Скок от Шарколия"], ["quake", "🪨 Юнашка стъпка"], ["barrage", "🔨 Боздугани"], ["dash3", "🐎 Шарколия препуска"]],
  babakriva: [["broom", "🧹 На метлата!"], ["jars", "🫙 Буркани с туршия"], ["hoe", "⛏️ Мотиката"], ["root", "🧶 Плетката"], ["summon", "🐦‍⬛ Гарваните на бабата"]],
  torbalan: [["sack", "🎒 В чувала!"], ["hops", "🦶 Тролски скокове"], ["meteors", "🎒 Изсипва чувала"], ["pull", "👃 Надушва непослушните"], ["quake", "👣 Тропот на трола"]],
  ledenvelikan: [["firering", "❄️ Леден обръч"], ["meteors", "🧊 Ледени късове"], ["wall", "🌨️ Виелица"], ["root", "🧊 Замръзване"], ["quake", "🧊 Ледена лавина"]],
  ognenzmey: [["firering", "🔥 Огнен обръч"], ["meteors", "☄️ Горящи камъни"], ["dash3", "🐉 Огнен устрем"], ["summon", "🔥 Децата на огъня"], ["barrage", "🔥 Огнени кълба"]],
  peshtenkral: [["quake", "🪨 Срутване"], ["meteors", "🦇 Сталактити"], ["pull", "🌀 Подземен вихър"], ["root", "🕸️ Паяжини"], ["leap", "🪨 Скок от скалата"]],
  poludnitsa: [["firering", "☀️ Пладнешки обръч"], ["dash3", "🌾 Сърпът жъне"], ["root", "🥵 Мараня"], ["spiral", "🌾 Вихър от класове"], ["meteors", "☀️ Слънчеви лъчи"]],
  goryanin: [["wall", "🌲 Стена от тръни"], ["root", "🌿 Корени"], ["barrage", "🪵 Дънери"], ["summon", "🐗 Горските твари"], ["quake", "🌳 Тропотът на гората"]],
  noshtnitsa: [["blink", "🌑 Зад гърба ти"], ["drain", "🩸 Изсмукване"], ["clones", "👤 Сенки"], ["pull", "🌑 Задушаване"], ["nova", "🌑 Мрачен взрив"]],
  pesoglavets: [["summon", "🐺 Глутницата"], ["leap", "🐕 Скокът"], ["dash3", "🐕 Гонитба"], ["barrage", "🦴 Кости"], ["quake", "👁️ Окото гори"]],
  morskicar: [["spiral", "🌀 Водовъртеж"], ["wall", "🌊 Вълна"], ["pull", "🌊 Отлив"], ["blink", "💨 Морски вятър"], ["trail", "🫧 Морска пяна"]],
};

/** the final giants of the missions (one per map) */
export const FINAL_BOSSES: EnemyId[] = ["velikan", "gorskicar", "blatnamaika", "ledenvelikan", "ognenzmey", "peshtenkral", "morskicar"];

/* ───────────── 🗺️ maps (2026-11-27) ───────────── */

export interface MapDef {
  id: SurvMapId;
  name: string;
  icon: string;
  desc: string;
  /** the giant you call after the 5 sanctuaries */
  final: EnemyId;
  /** harder maps: more health / damage */
  hpMul: number;
  dmgMul: number;
  /** monsters this map has more of (they also come earlier) */
  favour: EnemyId[];
  /** ground colours (2D picture + 3D texture) */
  ground: { base: string; dark: string; light: string; specks: string[] };
  /** 3D light: sun colour + strength, sky / ground fill */
  light: { sun: number; sunI: number; sky: number; earth: number; skyI: number; clear: number };
  /** which scenery (3D) */
  props: "meadow" | "deadwood" | "swamp" | "mountain" | "oakwood" | "caves" | "coast";
}
export const MAPS: Record<SurvMapId, MapDef> = {
  polyana: {
    id: "polyana",
    name: "Поляната",
    icon: "🌾",
    desc: "Селото, гробището и есенната гора. Тук всичко започва.",
    final: "velikan",
    hpMul: 1,
    dmgMul: 1,
    favour: [],
    ground: { base: "#3b5a2c", dark: "#2f4a23", light: "#4d7038", specks: ["#e8d84a", "#e86a8a", "#ffffff", "#9a7ae8"] },
    light: { sun: 0xfff0d8, sunI: 2.4, sky: 0xc8dcff, earth: 0x4a6a34, skyI: 1.25, clear: 0x263a1d },
    props: "meadow",
  },
  gora: {
    id: "gora",
    name: "Мъртвата гора",
    icon: "🌲",
    desc: "Изсъхнали дървета, вълци и гарвани. Слънцето почти не стига дотук.",
    final: "gorskicar",
    hpMul: 1.2,
    dmgMul: 1.1,
    favour: ["wolf", "werewolf", "raven", "spider", "bear"],
    ground: { base: "#2e3326", dark: "#22261c", light: "#3c4230", specks: ["#6a5a3a", "#8a7a5a", "#4a5a3a", "#9a3a2a"] },
    light: { sun: 0xc8c0ff, sunI: 1.4, sky: 0x8a90b8, earth: 0x2a2e22, skyI: 1.0, clear: 0x1a1e16 },
    props: "deadwood",
  },
  blato: {
    id: "blato",
    name: "Блатото",
    icon: "🐸",
    desc: "Тиня, мъгла и отрова. Блатниците излизат отрано.",
    final: "blatnamaika",
    hpMul: 1.45,
    dmgMul: 1.2,
    favour: ["blatnik", "witch", "zombie", "spider"],
    ground: { base: "#3a4428", dark: "#2c3520", light: "#4c5a30", specks: ["#7aa04a", "#a8c060", "#5a7a8a", "#c0d080"] },
    light: { sun: 0xe8ffc8, sunI: 1.7, sky: 0xa8c8a0, earth: 0x3a4a28, skyI: 1.2, clear: 0x20281a },
    props: "swamp",
  },
  planina: {
    id: "planina",
    name: "Пирин",
    icon: "🏔️",
    desc: "Сняг, ледени духове и кукери. Най-трудната карта.",
    final: "ledenvelikan",
    hpMul: 1.75,
    dmgMul: 1.3,
    favour: ["skeleton", "ghost", "yuda", "kuker", "wolf"],
    ground: { base: "#c8d2dc", dark: "#aab6c4", light: "#e4ecf4", specks: ["#ffffff", "#9aa8b8", "#7a8a9a", "#dfe8ff"] },
    light: { sun: 0xf4f8ff, sunI: 2.2, sky: 0xdce8ff, earth: 0x8a96a8, skyI: 1.3, clear: 0xa8b4c2 },
    props: "mountain",
  },
  // 🗺️ (2026-12-03) season 2
  strandzha: {
    id: "strandzha",
    name: "Странджа",
    icon: "🔥",
    desc: "Вековни дъбове, жарава и нестинарски огньове. Огнените духове танцуват тук.",
    final: "ognenzmey",
    hpMul: 1.1,
    dmgMul: 1.05,
    favour: ["firespirit", "wolf", "kuker", "bat"],
    ground: { base: "#3a3424", dark: "#2c271b", light: "#4c4630", specks: ["#ff8a3a", "#ffcc5a", "#6a5a3a", "#c84a1a"] },
    light: { sun: 0xffb478, sunI: 1.7, sky: 0xffc8a0, earth: 0x3a3020, skyI: 1.05, clear: 0x241c14 },
    props: "oakwood",
  },
  rodopi: {
    id: "rodopi",
    name: "Родопските пещери",
    icon: "🕯️",
    desc: "Тъмни пещери, светещи кристали, прилепи и паяци. Чува се само капеща вода.",
    final: "peshtenkral",
    hpMul: 1.32,
    dmgMul: 1.15,
    favour: ["bat", "spider", "skeleton", "ghost", "vampire"],
    ground: { base: "#38343e", dark: "#28252e", light: "#4a4654", specks: ["#7ab0ff", "#b48aff", "#5a5a6a", "#9ad0ff"] },
    light: { sun: 0xa8b8ff, sunI: 1.15, sky: 0x8a80c0, earth: 0x2a2630, skyI: 0.95, clear: 0x16141c },
    props: "caves",
  },
  more: {
    id: "more",
    name: "Черноморието",
    icon: "🌊",
    desc: "Нощен бряг, корабни останки и пяна. От морето излизат удавници.",
    final: "morskicar",
    hpMul: 1.6,
    dmgMul: 1.25,
    favour: ["blatnik", "zombie", "raven", "ghost"],
    ground: { base: "#c4b088", dark: "#a8946c", light: "#ddcca4", specks: ["#ffffff", "#e8a0a0", "#7a6a50", "#a0c0d0"] },
    light: { sun: 0xfff4e0, sunI: 2.2, sky: 0xbfe0ff, earth: 0xb8a070, skyI: 1.3, clear: 0x6a8aa0 },
    props: "coast",
  },
};
/** 🎯 a mission: break the sanctuaries, call the giant before this many seconds (or it comes by itself) */
export const MISSION_ALTARS = 5;
export const MISSION_SECONDS = 12 * 60;

/* ───────────── ⚡ gods + their gifts (2026-11-27) ───────────── */

export type GodId = "perun" | "veles" | "mokosh" | "dazhbog";
export const GODS: Record<GodId, { name: string; icon: string; color: string; blessing: string }> = {
  perun: { name: "Перун", icon: "⚡", color: "#7ab8ff", blessing: "мълниите удрят с 50% повече и по още 2 врага" },
  veles: { name: "Велес", icon: "🐍", color: "#7ad05a", blessing: "отровата е двойно по-силна" },
  mokosh: { name: "Мокош", icon: "🌾", color: "#f2c86a", blessing: "пелената се връща двойно по-бързо, веднъж те спасява от смърт" },
  dazhbog: { name: "Дажбог", icon: "☀️", color: "#ff9a3a", blessing: "слънчевите взривове са с 50% по-големи" },
};
export const GOD_IDS = Object.keys(GODS) as GodId[];
export type GiftId =
  | "perun_strike"
  | "perun_crit"
  | "perun_dash"
  | "perun_storm"
  | "veles_poison"
  | "veles_bloom"
  | "veles_skin"
  | "veles_fang"
  | "mokosh_veil"
  | "mokosh_water"
  | "mokosh_thread"
  | "mokosh_harvest"
  | "dazh_flare"
  | "dazh_burn"
  | "dazh_wheel"
  | "dazh_dawn";
export const GIFT_MAX = 3;

/* ───────────── 🔨 temper cards (after the build is full) + combos ───────────── */

export type TemperId = "might" | "hp" | "haste" | "crit" | "area" | "speed";
export const TEMPERS: Record<TemperId, { name: string; icon: string; desc: string; per: number }> = {
  might: { name: "Закалка: Сила", icon: "💪", desc: "+4% щети", per: 0.04 },
  hp: { name: "Закалка: Живот", icon: "❤️", desc: "+5% максимален живот", per: 0.05 },
  haste: { name: "Закалка: Бързи ръце", icon: "⚡", desc: "⚡ оръжията стрелят 2,5% по-често", per: 0.025 },
  crit: { name: "Закалка: Око", icon: "🎯", desc: "+2,5% шанс за критичен удар (двойни щети)", per: 0.025 },
  area: { name: "Закалка: Размах", icon: "🌀", desc: "+4% размер на атаките", per: 0.04 },
  speed: { name: "Закалка: Крака", icon: "🏃", desc: "+2,5% бързина на движение", per: 0.025 },
};
export const TEMPER_IDS = Object.keys(TEMPERS) as TemperId[];
/** (2026-12-06, owner) every temper counts the same, at most TEMPER_MAX of each kind: Сила 100 × 4% = +400%
 *  (was endless with diminishing returns: 40 → +100%, never past +200%) */
export const TEMPER_MAX = 100;
/** (2026-12-06, owner, later) Сила (damage) has no cap at all; the others stop at TEMPER_MAX */
export const temperCap = (id: TemperId) => (id === "might" ? Infinity : TEMPER_MAX);
export const temperEff = (n: number, id: TemperId) => Math.min(temperCap(id), n);
/** "37/100", or just "137" for Сила */
export const temperCount = (id: TemperId, n: number) => (id === "might" ? String(n) : `${n}/${TEMPER_MAX}`);
/** what the temper's card says about the cap */
export const temperCapText = (id: TemperId, have: number) => (id === "might" ? `без лимит — имаш ${have}` : `до ${TEMPER_MAX} броя — имаш ${have}/${TEMPER_MAX}`);

/** 🔗 two specific weapons together wake a combo: both level 4+ = I, both level 8 (or evolved) = II */
export type ComboId = "gorburya" | "chesanprase" | "svatba" | "zakuska" | "zhatva" | "haiduti" | "prolet" | "roy" | "gramkrik" | "ognenkazan";
export interface ComboDef {
  name: string;
  icon: string;
  a: WeaponId;
  b: WeaponId;
  desc: (t: number) => string;
}
/** what a combo does, in a few words (the level-up cards) */
export const COMBO_SHORT: Record<string, string> = {
  gorburya: "мълниите палят земята",
  chesanprase: "прасето трови",
  svatba: "звукова вълна наоколо",
  zakuska: "пръскат се по съседите",
  zhatva: "посича слабите врагове",
  haiduti: "зашеметяват",
  prolet: "лекува и забавя",
  roy: "облак отровни пчели",
  gramkrik: "гирите пускат мълнии",
  ognenkazan: "бобът избухва",
};
export const COMBOS: Record<ComboId, ComboDef> = {
  gorburya: { name: "Горяща буря", icon: "🔥⚡", a: "tesla", b: "rakia", desc: (t) => `мълниите на Теслата с ${20 + 15 * t}% шанс подпалват земята под врага` },
  chesanprase: { name: "Прасе с чесън", icon: "🐖🧄", a: "prase", b: "chesan", desc: (t) => `прасето трови и забавя всичко, което блъсне (${10 * t} отрова/с)` },
  svatba: { name: "Сватба", icon: "🎶", a: "gaida", b: "kaval", desc: (t) => `на всеки ${t === 1 ? 8 : 5} с хоро от звук отблъсква и удря всичко наоколо` },
  zakuska: { name: "Закуска", icon: "🥧🫘", a: "banitsa", b: "kazan", desc: (t) => `баниците и бобът се пръскат по съседите (${t === 1 ? "+50%" : "+100%"} площ)` },
  zhatva: { name: "Жътва", icon: "🌾🪓", a: "sarp", b: "bradva", desc: (t) => `сърпът и брадвата посичат обикновени врагове под ${t === 1 ? 15 : 25}% живот` },
  haiduti: { name: "Хайдути", icon: "🔫👞", a: "pishtov", b: "tsarvul", desc: (t) => `куршумите и цървулите зашеметяват (${t === 1 ? "0.4" : "0.8"} с) и отблъскват силно` },
  prolet: { name: "Пролет", icon: "🌸💧", a: "martenitsa", b: "kobilitsa", desc: (t) => `на всеки ${t === 1 ? 10 : 6} с лекува ${t === 1 ? 6 : 10}% и забавя враговете наоколо` },
  roy: { name: "Рояк", icon: "🐝🎃", a: "kosher", b: "plashilo", desc: (t) => `на всеки ${t === 1 ? 4 : 2.5} с облак пчели трови враговете около теб` },
  gramkrik: { name: "Гръмовни гири", icon: "🏋️⚡", a: "krik", b: "tesla", desc: (t) => `ударите на гирите пускат мълнии към ${t === 1 ? 3 : 5} врага наоколо` },
  ognenkazan: { name: "Огнен казан", icon: "🫘🔥", a: "kazan", b: "rakia", desc: (t) => `бобът с ${25 + 15 * t}% шанс избухва в пламъци` },
};
export const COMBO_IDS = Object.keys(COMBOS) as ComboId[];
export function comboTier(weapons: readonly { id: WeaponId; lvl: number; evo: boolean }[] | undefined, id: ComboId): number {
  const c = COMBOS[id];
  const a = weapons?.find((w) => w.id === c.a);
  const b = weapons?.find((w) => w.id === c.b);
  if (!a || !b) return 0;
  const top = (w: { lvl: number; evo: boolean }) => w.evo || w.lvl >= 8;
  if (top(a) && top(b)) return 2;
  return a.lvl >= 4 && b.lvl >= 4 ? 1 : 0;
}
/** combos a weapon belongs to (for the card hints) */
export const combosOf = (w: WeaponId) => COMBO_IDS.filter((c) => COMBOS[c].a === w || COMBOS[c].b === w);
export const TIER_ROMAN = ["", "I", "II", "III"];
/* ───────────── 🐾 pets ───────────── */

export const PET_TEXT: Record<string, { name: string; icon: string; desc: string }> = {
  svraka: { name: "Сврака", icon: "🐦", desc: "лети и ти носи кристалите с опит — най-добрата в това" },
  kotarak: { name: "Котаракът Мърко", icon: "🐈", desc: "събира монетите и торбите злато (а когато няма — кристалите с опит)" },
  sharo: { name: "Шаро", icon: "🐕", desc: "тича и ти носи сандъците, раниците с предмети, реликвите и хляба (а когато няма — кристалите)" },
  zmeyche: { name: "Вихър", icon: "🐉", desc: "бурен змей: носи всичко — кристали, злато, сандъци и предмети, и по-бързо" },
};
/** 🐾 each pet's trick from level 3 (every 8 s, level 5 every 5 s) */
export const PET_TRICK: Record<string, string> = {
  svraka: "🐦‍⬛ Кра! — всички кристали около теб летят към теб",
  kotarak: "🐈 Мяу! — донася няколко монети",
  sharo: "🐕 Бау! — зашеметява враговете около теб",
  zmeyche: "🐉 Духва огън по най-близкия враг",
};
/** 🌳 talents */
// v2 (2026-12-02): a node's name comes from what it gives; the ★ keystones have their own names per hero
export const TALENT_STAT: Record<string, { name: string; icon: string }> = {
  might: { name: "Сила", icon: "💪" },
  heroWeapon: { name: "Майсторство", icon: "🗡️" },
  cooldown: { name: "Бързи ръце", icon: "⚡" },
  area: { name: "Размах", icon: "🌀" },
  skillDmg: { name: "Мощ", icon: "🔮" },
  skillCd: { name: "Съсредоточаване", icon: "⏳" },
  maxHp: { name: "Здраве", icon: "❤️" },
  armor: { name: "Кожа", icon: "🛡️" },
  regen: { name: "Билки", icon: "🌿" },
  speed: { name: "Бързи крака", icon: "👟" },
  magnet: { name: "Дълги ръце", icon: "🧲" },
  crit: { name: "Точно око", icon: "🎯" },
  critDmg: { name: "Смазващ удар", icon: "💥" },
  luck: { name: "Късмет", icon: "🍀" },
  xp: { name: "Учение", icon: "📖" },
  greed: { name: "Стиснатост", icon: "🪙" },
  amount: { name: "Още един", icon: "➕" },
};
export const TALENT_KEY_NAME: Record<SurvHeroId, Record<"w" | "s" | "d", { name: string; icon: string }>> = {
  peyo: { w: { name: "Овчарски гняв", icon: "🐏" }, s: { name: "Агнешко на чеверме", icon: "🍖" }, d: { name: "Як като бик", icon: "🐂" } },
  tseko: { w: { name: "Първи ход", icon: "🕺" }, s: { name: "Ритъмът", icon: "🎶" }, d: { name: "Флеър", icon: "💫" } },
  nikola: { w: { name: "Законът на Ом", icon: "⚡" }, s: { name: "Фарадеев кафез", icon: "🧲" }, d: { name: "Запазване на енергията", icon: "🔋" } },
  gitsa: { w: { name: "Точилката", icon: "🥖" }, s: { name: "Сладка трапеза", icon: "🥧" }, d: { name: "Домашна кухня", icon: "🍲" } },
  strahil: { w: { name: "Ядосаният", icon: "😤" }, s: { name: "Коженото яке", icon: "🧥" }, d: { name: "Пак съм тук", icon: "🕶️" } },
  vela: { w: { name: "Самодивски поглед", icon: "👁️" }, s: { name: "Вихрено хоро", icon: "💃" }, d: { name: "Росен скок", icon: "💧" } },
  gosho: { w: { name: "Кукерски тропот", icon: "🔔" }, s: { name: "Маската", icon: "👹" }, d: { name: "Ракийка", icon: "🍶" } },
  mitko: { w: { name: "Последна серия", icon: "🏋️" }, s: { name: "Протеин", icon: "🥤" }, d: { name: "Без болка няма растеж", icon: "💢" } },
  uti: { w: { name: "Майсторски замах", icon: "🥄" }, s: { name: "Тайната рецепта", icon: "🍲" }, d: { name: "Пълен корем", icon: "🍖" } },
  stana: { w: { name: "Отровно жило", icon: "🐝" }, s: { name: "Лековита отвара", icon: "🧪" }, d: { name: "Деветте билки", icon: "🌿" } },
};
/** what each pet fetches (gem kinds; 10..13 = items) */
export const PET_PICKS: Record<string, number[]> = {
  svraka: [0, 1, 2],
  kotarak: [3, 8],
  sharo: [4, 6, 9, 10, 11, 12, 13, 14, 16, 17],
  zmeyche: [0, 1, 2, 3, 4, 6, 8, 9, 10, 11, 12, 13, 14, 16, 17],
};

/** 🔥 after level 25 the hordes grow stronger every level — and drop more items */
export const HORDE_FROM = 25;
export const hordeOver = (level: number) => Math.max(0, level - HORDE_FROM);

/* ───────────── 💎 boss relics (for this game only) ───────────── */

/** a relic is named after the boss that drops it */
export type RelicId =
  | "karak"
  | "mora"
  | "lamia"
  | "zmey"
  | "hala"
  | "chuma"
  | "wolfking"
  | "vampking"
  | "ispolin"
  | "samqueen"
  | "swampking"
  | "kukerchief"
  | "ghostking"
  | "bearking"
  | "kralimarko"
  | "babakriva"
  | "torbalan"
  | "poludnitsa"
  | "goryanin"
  | "noshtnitsa"
  | "pesoglavets";
export const RELICS: Record<RelicId, { name: string; icon: string; desc: string }> = {
  karak: { name: "Рогът на Караконджула", icon: "🔥", desc: "претъркулването завършва с огнен взрив" },
  mora: { name: "Огледалото на Мора", icon: "🪞", desc: "1 от 5 удара по теб се отразява (не те наранява)" },
  lamia: { name: "Люспа от Ламята Спаска", icon: "🐍", desc: "+3 броня, +15% живот" },
  zmey: { name: "Сърцето на Змея", icon: "❤️‍🔥", desc: "веднъж: вместо да паднеш, ставаш с половин живот и огън наоколо" },
  hala: { name: "Окото на Хала", icon: "🌪️", desc: "+20% обхват, +10% бързина" },
  chuma: { name: "Торбата на Баба Чума", icon: "☠️", desc: "всеки твой удар трови врага" },
  wolfking: { name: "Зъбът на Биг Бад Wolf", icon: "🐺", desc: "+20% бързина; всяко 10-о убийство лекува 4%" },
  vampking: { name: "Короната на Дракула", icon: "🧛", desc: "2% от щетите ти те лекуват" },
  ispolin: { name: "Юмрукът на Исполина", icon: "👊", desc: "+20% сила, +10% живот" },
  samqueen: { name: "Венецът на Феята на зъбките", icon: "🌸", desc: "⚡ оръжията стрелят 12% по-често, +0.5 живот в секунда" },
  swampking: { name: "Тинята на Блатния цар", icon: "🟢", desc: "враговете около теб са забавени" },
  kukerchief: { name: "Звънецът на Кукера", icon: "🔔", desc: "на всеки 6 с звън отблъсква и удря всичко наоколо" },
  ghostking: { name: "Плащът на Каспър", icon: "👻", desc: "+1 снаряд за всички оръжия" },
  bearking: { name: "Кожата на Беър Грилз", icon: "🐻", desc: "+40% живот, +2 броня" },
  kralimarko: { name: "Мустакът на Крали Марко", icon: "🥨", desc: "+15% сила, +15% живот, +1 броня" },
  babakriva: { name: "Метлата на Баба Кукуруз", icon: "🧹", desc: "+15% бързина, претъркулването се зарежда 30% по-бързо" },
  torbalan: { name: "Чувалът на Торбалана", icon: "🎒", desc: "+50% обхват за вдигане, +15% живот, +10% злато" },
  // (2026-12-03) appended LAST (network indexes)
  poludnitsa: { name: "Сърпът на Пенка Лудата", icon: "🌾", desc: "+15% сила, ⚡ оръжията стрелят 8% по-често" },
  goryanin: { name: "Мъхът на Горянина", icon: "🌿", desc: "+25% живот, +1 живот в секунда" },
  noshtnitsa: { name: "Воалът на Нощницата", icon: "🌑", desc: "+20% късмет, +10% шанс за критичен удар" },
  pesoglavets: { name: "Окото на Рекс Едноокия", icon: "👁️", desc: "+12% сила, +30% обхват за вдигане, +5% бързина" },
};
export const RELIC_IDS = Object.keys(RELICS) as RelicId[];
export const isRelic = (id: string): id is RelicId => id in RELICS;
/** chance that a boss drops its relic (a "dark" boss of a later cycle: more) */
export const RELIC_CHANCE = 0.25;
export const RELIC_CHANCE_DARK = 0.4;

export const GIFTS: Record<GiftId, { god: GodId; name: string; icon: string; desc: (lvl: number) => string }> = {
  perun_strike: { god: "perun", name: "Гръмотевица", icon: "🌩️", desc: (l) => `на всеки ${(4 - 0.7 * l).toFixed(1)} с мълния удря ${1 + l} врага (${25 + 20 * l} щети)` },
  perun_crit: { god: "perun", name: "Перунов знак", icon: "ᛉ", desc: (l) => `+${7 * l}% критичен удар; критичните удари пускат мълния към съсед` },
  perun_dash: { god: "perun", name: "Гръмовен скок", icon: "💨", desc: (l) => `претъркулването завършва с гръм (${30 + 25 * l} щети)` },
  perun_storm: { god: "perun", name: "Буреносен гняв", icon: "⛈️", desc: (l) => `като те ударят, мълнии удрят ${3 + l} врага около теб` },
  veles_poison: { god: "veles", name: "Змийска отрова", icon: "🐍", desc: (l) => `ударите тровят: ${3 + 4 * l} щети в секунда за 3 с` },
  veles_bloom: { god: "veles", name: "Отровен цвят", icon: "🌺", desc: (l) => `${8 * l}% от убитите избухват в отровен облак` },
  veles_skin: { god: "veles", name: "Змийска кожа", icon: "🦎", desc: (l) => `+${l} броня, +${10 * l}% живот` },
  veles_fang: { god: "veles", name: "Вълчи зъб", icon: "🐺", desc: (l) => `+${6 * l}% щети, +${5 * l}% бързина` },
  mokosh_veil: { god: "mokosh", name: "Пелената на Мокош", icon: "🧶", desc: (l) => `на всеки ${14 - 2 * l} с пелена поема един удар` },
  mokosh_water: { god: "mokosh", name: "Жива вода", icon: "💧", desc: (l) => `+${(0.4 * l).toFixed(1)} живот/с, всяко ново ниво лекува ${8 * l}%` },
  mokosh_thread: { god: "mokosh", name: "Нишката на съдбата", icon: "🧵", desc: (l) => `+${8 * l}% късмет, +${15 * l}% злато` },
  mokosh_harvest: { god: "mokosh", name: "Жътва", icon: "🌾", desc: (l) => `+${10 * l}% опит, +${15 * l}% обхват за вдигане` },
  dazh_flare: { god: "dazhbog", name: "Слънчев изблик", icon: "🌞", desc: (l) => `на всеки ${6 - l} с огнен взрив около теб (${20 + 18 * l} щети)` },
  dazh_burn: { god: "dazhbog", name: "Изгаряне", icon: "🔥", desc: (l) => `${10 * l}% от убитите избухват в пламъци` },
  dazh_wheel: { god: "dazhbog", name: "Слънчево колело", icon: "☸️", desc: (l) => `+${8 * l}% размер на атаките, +${8 * l}% скорост на снарядите` },
  dazh_dawn: { god: "dazhbog", name: "Зора", icon: "🌅", desc: (l) => `+${7 * l}% щети, +${10 * l}% щети по босове` },
};
export const GIFT_IDS = Object.keys(GIFTS) as GiftId[];

/* ───────────── ᚱ runes (permanent, worn in slots) ───────────── */

export const RUNE_TEXT: Record<SurvRuneId, { name: string; glyph: string; desc: (lvl: number) => string }> = {
  sila: { name: "Руна на силата", glyph: "ᛏ", desc: (l) => `+${6 * l}% щети` },
  zhivot: { name: "Руна на живота", glyph: "ᛒ", desc: (l) => `+${10 * l}% живот` },
  barzina: { name: "Руна на вятъра", glyph: "ᚱ", desc: (l) => `+${4 * l}% бързина` },
  vreme: { name: "Руна на времето", glyph: "ᛃ", desc: (l) => `⚡ оръжията стрелят ${4 * l}% по-често` },
  kasmet: { name: "Руна на късмета", glyph: "ᚷ", desc: (l) => `+${6 * l}% късмет (критични удари, по-добри сандъци)` },
  magnit: { name: "Руна на привличането", glyph: "ᛟ", desc: (l) => `+${15 * l}% обхват за вдигане` },
  opit: { name: "Руна на мъдростта", glyph: "ᚨ", desc: (l) => `+${5 * l}% опит` },
  zlato: { name: "Руна на златото", glyph: "ᚠ", desc: (l) => `+${10 * l}% злато` },
  perun: { name: "Перунова руна", glyph: "⚡", desc: (l) => `започваш с дар от Перун (ниво ${l})` },
  veles: { name: "Велесова руна", glyph: "🐍", desc: (l) => `започваш с дар от Велес (ниво ${l})` },
  mokosh: { name: "Руна на Мокош", glyph: "🌾", desc: (l) => `започваш с дар от Мокош (ниво ${l})` },
  dazhbog: { name: "Дажбогова руна", glyph: "☀️", desc: (l) => `започваш с дар от Дажбог (ниво ${l})` },
};

/** 🌊 named wave themes: which enemies come (only those already "open" by wave); never the same twice in a row */
export const WAVE_THEMES: { name: string; mobs: EnemyId[] }[] = [
  { name: "Плъхове и прилепи", mobs: ["rat", "bat"] },
  { name: "Гробището се надига", mobs: ["zombie", "skeleton"] },
  { name: "Гарваните", mobs: ["raven", "bat", "rat"] },
  { name: "Глутницата", mobs: ["wolf", "werewolf"] },
  { name: "Нощта на мъртвите", mobs: ["zombie", "ghost", "skeleton"] },
  { name: "Паяжината", mobs: ["spider", "rat"] },
  { name: "Вампирски бал", mobs: ["vampire", "bat"] },
  { name: "Нощни сенки", mobs: ["ghost", "yuda"] },
  { name: "Сабатът", mobs: ["witch", "yuda", "raven"] },
  { name: "Огнената нощ", mobs: ["firespirit", "skeleton"] },
  { name: "Горските зверове", mobs: ["bear", "wolf"] },
  { name: "Блатото", mobs: ["blatnik", "rat", "spider"] },
  { name: "Върколашка луна", mobs: ["werewolf", "wolf", "vampire"] },
  { name: "Всички чудовища", mobs: ["skeleton", "vampire", "werewolf", "witch", "blatnik", "spider", "firespirit"] },
];

/** 🎯 a task for the wave (not on boss waves) */
export type TaskKind = "kill" | "nohit" | "gems" | "pots" | "elite" | "streak" | "runner" | "fires";
/** every this many waves is a boss wave (from wave 25 on two bosses at once) */
export const BOSS_WAVE_EVERY = 2;
/** seconds of fighting in a wave, and the breather after it */
export const WAVE_SECONDS = 30;
export const WAVE_BREAK = 3;

/** ⭐ elite affixes */
export type AffixId = "fast" | "armored" | "explosive" | "leader" | "tireless";
export const AFFIXES: AffixId[] = ["fast", "armored", "explosive", "leader", "tireless"];
export const AFFIX_TEXT: Record<AffixId, { name: string; color: string }> = {
  fast: { name: "Бесен", color: "#ff4a3a" },
  armored: { name: "Брониран", color: "#6ab8ff" },
  explosive: { name: "Взривоопасен", color: "#ff9a2a" },
  leader: { name: "Водач", color: "#c06bff" },
  tireless: { name: "Неуморим", color: "#5ee07a" },
};

/* ───────────── map events ───────────── */

export type MapEventId = "shrine" | "treasure" | "swarm" | "kukeri" | "hail" | "wisps" | "wolfnight" | "zadushnica" | "bloodmoon";

export const MAP_EVENTS: Record<MapEventId, { name: string; desc: string }> = {
  shrine: { name: "Оброк", desc: "Застани в кръга при оброка за благословия!" },
  treasure: { name: "Заровено имане", desc: "Сандък в далечината — пазят го силни чудовища." },
  swarm: { name: "Ято прилепи", desc: "Прилепи прелитат през полето!" },
  kukeri: { name: "Кукерско шествие", desc: "Кукерите ви обграждат!" },
  hail: { name: "Градушка", desc: "Бягай от сенките на градушката!" },
  // 🌙 only at night (2026-12-03)
  wisps: { name: "Блуждаещи огньове", desc: "Пет огънчета бягат из полето — хвани ги за злато, опит и сандък." },
  wolfnight: { name: "Вълча нощ", desc: "Глутница вълци и върколак ви обграждат." },
  zadushnica: { name: "Задушница", desc: "Шествие от духове минава през полето." },
  bloodmoon: { name: "Кървава луна", desc: "30 секунди: чудовищата са по-бързи, но опитът е двоен." },
};

export type BlessingId = "might" | "speed" | "gather" | "shield";
export const BLESSINGS: Record<BlessingId, string> = {
  might: "💪 Сила на юнаците (двойни щети)",
  speed: "🪽 Крилати цървули (+40% бързина)",
  gather: "🧲 Голямо събиране",
  shield: "🛡️ Закрила на самодивите",
};

/* ───────────── curses ───────────── */

export const CURSE_TEXT: Record<SurvCurseId, { name: string; icon: string; desc: string }> = {
  wolves: { name: "Гладни вълци", icon: "🐺", desc: "Враговете тичат с 25% по-бързо." },
  winter: { name: "Люта зима", icon: "❄️", desc: "Лекуваш се наполовина (храна, умения, възстановяване)." },
  horde: { name: "Орда", icon: "👹", desc: "Идват 50% повече врагове." },
  evileye: { name: "Уроки", icon: "🧿", desc: "Враговете имат +50% живот, босовете +30%." },
  nomagnet: { name: "Къси ръце", icon: "🤏", desc: "Вдигаш кристалите и нещата чак отблизо (половин обхват)." },
  night: { name: "Тъмна нощ", icon: "🌑", desc: "Цялата игра е в мрак — виждаш само кръг около себе си." },
  glass: { name: "Стъклен човек", icon: "🥂", desc: "Имаш половин живот." },
};

/* ───────────── the gold shop ───────────── */

export const META_TEXT: Record<SurvMetaKey, { name: string; icon: string; per: string }> = {
  might: { name: "Сила", icon: "💪", per: "+5% щети на ниво (оръжия и умение)" },
  health: { name: "Здраве", icon: "❤️", per: "+10% максимален живот на ниво" },
  armor: { name: "Броня", icon: "🛡️", per: "+1 броня на ниво (всеки удар по теб е с 1 по-слаб)" },
  regen: { name: "Възстановяване", icon: "💚", per: "+0.2 живот в секунда на ниво" },
  speed: { name: "Бързина", icon: "👟", per: "+5% бързина на движение на ниво" },
  // (2026-12-06, owner) was 🧲 Магнит (+20% pick-up range) — the pets do that now; the key stays so bought levels carry over
  magnet: { name: "Ловец на босове", icon: "🎯", per: "+8% щети срещу босове и елитни на ниво" },
  wisdom: { name: "Мъдрост", icon: "📖", per: "+5% опит на ниво" },
  luck: { name: "Късмет", icon: "🍀", per: "+10% късмет на ниво (критични удари, по-добри сандъци и предмети)" },
  haste: { name: "Сръчност", icon: "⚡", per: "⚡ оръжията стрелят 3% по-често на ниво (не е умението на героя)" },
  revival: { name: "Второ раждане", icon: "🕯️", per: "веднъж на игра ставаш след смърт" },
  reroll: { name: "Пак!", icon: "🎲", per: "+1 ново теглене на картите за ниво (🎲)" },
  greed: { name: "Алчност", icon: "🪙", per: "+10% злато в края на играта на ниво" },
  gMight: { name: "Слава: Сила", icon: "💪", per: "+2% щети на ниво (оръжия и умение)" },
  gHealth: { name: "Слава: Здраве", icon: "❤️", per: "+3% максимален живот на ниво" },
  gHaste: { name: "Слава: Сръчност", icon: "⚡", per: "⚡ оръжията стрелят 1% по-често на ниво" },
  gLuck: { name: "Слава: Късмет", icon: "🍀", per: "+3% късмет на ниво (критични удари, по-добри сандъци и предмети)" },
  gWisdom: { name: "Слава: Мъдрост", icon: "📖", per: "+2% опит на ниво" },
  gGreed: { name: "Слава: Алчност", icon: "🪙", per: "+4% злато в края на играта на ниво" },
};

/** ⚖️ crossroads deals: what you pay, what you get */
export const DEAL_TEXT: Record<"blood" | "bossbet" | "trade" | "glass" | "greed" | "haste", { icon: string; name: string; price: string; gain: string }> = {
  blood: { icon: "🩸", name: "Кървава клетва", price: "−25% максимален живот до края", gain: "всички твои оръжия +1 ниво сега" },
  bossbet: { icon: "🎲", name: "Залог", price: "следващият бос е с двоен живот и двойни щети", gain: "като падне — митичен предмет за ВСИЧКИ" },
  trade: { icon: "🔀", name: "Размяна", price: "губиш едно случайно пасивно умение", gain: "случайно твое оръжие става еволюирано веднага" },
  glass: { icon: "🔪", name: "Стъклено острие", price: "ударите по теб са с 40% по-силни", gain: "+40% щети" },
  greed: { icon: "💰", name: "Сребърници", price: "враговете +15% живот до края", gain: "злато веднага (150 + 30 на вълна)" },
  haste: { icon: "⏳", name: "Чуждо време", price: "ходиш 15% по-бавно", gain: "⚡ оръжията стрелят 20% по-често" },
};

/** 🎨 skins: a palette for the clothes, or a tint over the whole hero */
export const SKIN_TEXT: Record<SurvSkinId, { name: string; how?: string }> = {
  classic: { name: "Обикновен" },
  night: { name: "Хайдутин" },
  fest: { name: "Сватбар" },
  royal: { name: "Цар" },
  gold: { name: "Златен юнак", how: "Подвиг: стигни вълна 20" },
  fire: { name: "Нестинар", how: "Подвиг: серия 1000" },
  ghost: { name: "Призрак", how: "Подвиг: победи всички босове" },
  disco: { name: "Диско 80-те" },
  ultras: { name: "Ултрас" },
  madsci: { name: "Луд учен" },
  director: { name: "Директорът" },
  chef: { name: "Готвачка" },
  babasvatba: { name: "Баба на сватба" },
  wrestler: { name: "Борец" },
  viking: { name: "Викинг" },
  winter: { name: "Зимна самодива" },
  forest: { name: "Горска самодива" },
  mechkar: { name: "Мечкар" },
  whitekuker: { name: "Бял кукер" },
  mechanic: { name: "Монтьор" },
  miner: { name: "Миньор" },
  witch: { name: "Вещица" },
  beekeeper: { name: "Пчеларка" },
};

export const ACH_TEXT: Record<SurvAchId, { name: string; icon: string; desc: string }> = {
  first: { name: "Първа кръв", icon: "🩸", desc: "Изиграй една игра" },
  wave5: { name: "Вълна 5", icon: "🌊", desc: "Стигни вълна 5" },
  wave10: { name: "Вълна 10", icon: "🌊", desc: "Стигни вълна 10" },
  wave15: { name: "Вълна 15", icon: "🌊", desc: "Стигни вълна 15" },
  wave20: { name: "Вълна 20", icon: "🏅", desc: "Стигни вълна 20 (Златен скин)" },
  wave30: { name: "Вълна 30", icon: "👑", desc: "Стигни вълна 30" },
  boss1: { name: "Ловец на чудовища", icon: "💀", desc: "Повали бос" },
  boss5kinds: { name: "Колекционер", icon: "📜", desc: "Повали 5 различни боса" },
  allBosses: { name: "Легенда на Шмиркленд", icon: "🐉", desc: "Повали всички 14 боса (Призрачен скин)" },
  kills1000: { name: "Касапин", icon: "🔪", desc: "1000 убити в една игра" },
  kills3000: { name: "Кървава баня", icon: "🩸", desc: "3000 убити в една игра" },
  streak250: { name: "В кондиция", icon: "🔥", desc: "Серия 250" },
  streak1000: { name: "Неудържим", icon: "☄️", desc: "Серия 1000 (Огнен скин)" },
  evolve1: { name: "Еволюция", icon: "🌟", desc: "Развий оръжие" },
  evolve3: { name: "Ковач на легенди", icon: "⚒️", desc: "3 еволюции в една игра" },
  coop: { name: "Дружина", icon: "🤝", desc: "Изиграй кооп игра" },
  tasks10: { name: "Изпълнителен", icon: "🎯", desc: "Изпълни 10 задачи на вълни" },
  tasks50: { name: "Ветеран на задачите", icon: "🎯", desc: "Изпълни 50 задачи на вълни" },
  cursed: { name: "Прокълнат", icon: "🧿", desc: "Стигни вълна 10 с поне 3 проклятия" },
  level50: { name: "Ниво 50", icon: "⭐", desc: "Стигни ниво 50 в една игра" },
  veteran: { name: "Ветеран", icon: "🎖️", desc: "Изиграй 25 игри" },
  allHeroes: { name: "Всички герои", icon: "🧑‍🤝‍🧑", desc: "Отключи всички 9 героя" },
  mission1: { name: "Великаноубиец", icon: "🗿", desc: "Спечели мисия" },
  missionAll: { name: "Покорител на Шмиркленд", icon: "🏔️", desc: "Спечели мисиите на всички карти" },
};

export const fmtTime = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
