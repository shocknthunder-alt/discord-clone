import { createPortal } from "react-dom";
import { usePhoneGame } from "../../hooks/usePhoneGame";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  SURV_ACHIEVEMENTS,
  SURV_SKINS,
  survOwnsSkin,
  type SurvSkinId,
  SURV_CURSES,
  SURV_HEROES,
  SURV_MAX_PLAYERS,
  SURV_META,
  SURV_MAPS,
  SURV_RUNES,
  survMapsOpen,
  survRuneCost,
  survRuneSlots,
  type SurvMapId,
  type SurvRuneId,
  SocketEvents,
  survGoldMul,
  survAddStats,
  survTalentStats,
  survSlayMap,
  survSlayOf,
  SURV_SLAY_STEPS,
  survPetLevel,
  survPetXpFor,
  survHeroLevel,
  survHeroXpFor,
  SURV_HERO_MAX_LVL,
  survTalentSpent,
  survTalentCanAdd,
  survTalentResetCost,
  survTalentTree,
  survTalentOpen,
  survWeekEnds,
  SURV_WEEK_PRIZE,
  survMetaCost,
  survMetaOpen,
  survGreedOf,
  survCraftGold,
  type SurvCurseId,
  type SurvHeroId,
  type SurvListsDTO,
  type SurvLobbyDTO,
  type SurvMemberDTO,
  type SurvMemberEventDTO,
  type SurvOverDTO,
  type SurvRelayDTO,
  type SurvRunDTO,
  type SurvRunResultDTO,
  type SurvStartDTO,
  SURV_GEAR_SLOTS,
  SURV_PETS,
  SURV_INV_MAX,
  SURV_UP_MAX,
  survUpCost,
  survItemStats,
  SURV_DIFF_MAX,
  survDiffOpen,
  survGearStats,
  survItemBase,
  survItemFits,
  survSalvageDust,
  survLookKey,
  isUniquePower,
  isDeadPower,
  isSetPiece,
  SURV_SET_TIERS,
  survMythicValue,
  SURV_CRAFT,
  SURV_ITEM_KINDS,
  type SurvItemKind,
  type SurvGearSlot,
  type SurvGearStat,
  type SurvItem,
  SURV_SEASON,
} from "@discord-clone/shared";
import { http } from "../../api/http";
import { getSocket } from "../../socket/socket";
import { useAuthStore } from "../../store/authStore";
import { survMusic } from "../blocks/music";
import { DIFF_MECHANICS, HORDE_FROM, PET_TEXT, hordeOver } from "./content";
import { MYTHIC_FLAVOUR, SET_PIECE, SURV_SETS, temperCapText, temperCount } from "./content";
import { DIFF_NAMES, GEAR_STAT_TEXT, ITEM_FLAVOUR, ITEM_TEXT, KIND_TEXT, RARITY, SLOT_TEXT, diffText } from "./content";
import { COMBO_SHORT, BOSS_ULT, BOSS_TOTEMS, ULT_DESC, weaponStats, WEAPON_RANGE, RANGE_TEXT, type WeaponId as WId } from "./content";

/** ⚔️ a weapon's damage for the cards / tooltips: "18 → 28 щети на удар · ×2" (before the hero's bonuses) */
function dmgLine(id: WId, lvl: number, only = false) {
  const s = weaponStats(id, lvl);
  const p = lvl > 1 && !only ? weaponStats(id, lvl - 1) : null;
  const d = p && p.dmg !== s.dmg ? `${p.dmg} → ${s.dmg}` : `${s.dmg}`;
  const n = s.amount > 1 || (p && p.amount !== s.amount) ? ` · ×${p && p.amount !== s.amount ? `${p.amount} → ${s.amount}` : s.amount}` : "";
  return `⚔️ ${d} щети на удар${n}`;
}
import { COMBOS, COMBO_IDS, TEMPERS, TIER_ROMAN, comboTier, combosOf, type TemperId } from "./content";
import { GIFTS, GODS, MAPS, RELICS, RUNE_TEXT, MISSION_ALTARS, isRelic, type GiftId } from "./content";
import { DEAL_TEXT, ELEMENT_TEXT, PET_TRICK, TALENT_KEY_NAME, TALENT_STAT, WEAPON_ELEMENT } from "./content";
import { ACH_TEXT, BOSS_MOVE_DESC, BOSS_ORDER, BOSS_SPELLS, SKIN_TEXT, BOSS_WAVE_EVERY, CURSE_TEXT, ENEMIES, HEROES, HERO_IDS, META_TEXT, PASSIVES, WAVE_SECONDS, WEAPONS, WEAPON_IDS, fmtTime, weaponUpText, type EnemyId, type PassiveId, type WeaponId } from "./content";
import { SlotIcon } from "./SlotIcon";
import { DayDial } from "./DayDial";
import { BASE_SPEED, CONS, FX, MERCHANT_NAME, WARE_TEXT, dayCycle, World, isBossWave, isBossWaveIn, offerTitle, offerCost, RESTOCK_MAX, type Fx, type Input, type MissionView, type Offer, type RView } from "./engine";
import { SNAP_HZ, decodeSnapshot, encodeSnapshot, lerpView, type GuestInput, type GuestMsg, type HostMsg, type NetPlayer, type Snapshot } from "./net";
import { Renderer } from "./render";
import { QuestPanel, type QuestAims } from "./QuestPanel";
import { questAims, questGoals, type QuestGoal } from "./quests";
import { PerfMeter } from "./perfReport";
import type { Renderer3D } from "./render3d";

/** does this browser do WebGL2 (the 3D layer is loaded only when it is used: three.js is big). Asked ONCE: the settings
 * row called it on every render (10×/s with the HUD), each call made a new WebGL context — ~1/8 of a slow phone's time
 * went there (2026-12-10 perf test 90b), and browsers drop old contexts after ~16, which can kill the live 3D one. */
let webgl2Known: boolean | null = null;
function canWebGL2(): boolean {
  if (webgl2Known !== null) return webgl2Known;
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    webgl2Known = !!gl;
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
  } catch {
    webgl2Known = false;
  }
  return webgl2Known;
}
import { survSound } from "./sounds";
import { enemyIcon, heroIcon, heroSprite, itemIcon, passiveIcon, petIcon, weaponIcon } from "./sprites";
/** a passive's icon: a picture where the emoji is wrong (бяло сирене), else the emoji */
const pIcon = (id: PassiveId) => {
  const url = passiveIcon(id);
  return url ? <img className="sv-picon" src={url} alt="" /> : PASSIVES[id].icon;
};
import "./survivors.css";

/** 🧟 Шмиркленд — the screen of a "survivors" channel: menu (heroes, curses, shop, top lists, co-op
 *  lobby) and the game itself (solo, co-op host / guest, or 👁 watching someone's co-op game). */

type Mode = "solo" | "host" | "guest" | "spec";

interface Session {
  mode: Mode;
  partyId?: string;
  hostId?: string;
  members: SurvMemberDTO[];
  curses: SurvCurseId[];
  hero: SurvHeroId;
  /** 🗺️ the map, 🎯 mission or endless */
  map: SurvMapId;
  mission: boolean;
  /** ☠️ difficulty */
  diff: number;
  /** 📅 the week of a weekly-challenge game, 💀 boss rush */
  weekly?: number;
  rush?: boolean;
  world?: World;
  prev: Snapshot | null;
  cur: Snapshot | null;
  curAt: number;
  interval: number;
  local: { x: number; y: number; face: number; moving: boolean; dirX: number; dirY: number; dashT: number; dashCd: number; init: boolean; lastDash: number; skBase?: number; usBase?: number };
  specIdx: number;
  sentRound: number;
  shopVer?: number;
  roundAt: number;
  fxBuf: Fx[];
  snapN: number;
  lastSnap: number;
  lastInput: number;
  lastProgress: number;
  ended: boolean;
  paused: boolean;
}

interface Hud {
  /** 🩸 the blood moon is up */
  blood?: boolean;
  task: { text: string; progress: number; target: number; state: number; kind?: string; type?: string } | null;
  /** 🎪 the running map event */
  event: { id: string; t: number } | null;
  /** 🎯 direction + distance to the nearest target of each goal (for the side panel's compass) */
  aims: QuestAims;
  theme: string;
  t: number;
  level: number;
  xp: number;
  xpNext: number;
  kills: number;
  gold: number;
  boss: { name: string; hp: number; max: number } | null;
  me: NetPlayer | null;
  team: { uid: string; name: string; hero: SurvHeroId; hp: number; maxHp: number; dead: boolean; gone: boolean }[];
  blessing: string | null;
  waiting: string[];
  choosing: boolean;
  wave: number;
  waveT: number;
  breakT: number;
  waveLeft: number;
  waveTotal: number;
  streak: number;
  mission: MissionView | null;
}

/** what the end screen shows besides the server's answer */
interface EndInfo {
  wave: number;
  dmg: [number, number][];
  /** 💀 what hurt you, what finished you */
  recap?: { by: Record<string, number>; last: { s: string; d: number; t: number }[]; killer: string } | null;
  /** when the game ended (the recap shows "x s before") */
  t?: number;
  /** 🎯 the mission: null = endless */
  mission: { won: boolean; map: SurvMapId } | null;
}

interface Offers {
  offers: Offer[];
  rerolls: number;
  level: number;
  /** what the cards are: a level-up, 🛒 the merchant, ⚖️ a deal */
  rk?: "level" | "shop" | "deal";
}

/** an unfinished solo game, kept (paused) when you leave the channel */
const savedGames = new Map<string, Session>();
/** which view's input counters a world was last lined up with */
const synced = new WeakMap<World, object>();

const load = <T,>(key: string, fallback: T): T => {
  try {
    const v = localStorage.getItem(key);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
};

const BLESS_TEXT: Record<string, string> = { might: "💪 Двойни щети", speed: "🪽 +40% бързина", gather: "🧲 Събиране", shield: "🛡️ Закрила" };

/** a hover box that never gets cut off: fixed to the window, above the anchor (below if no room), kept inside the screen */
export function FloatTip({ at, className, children }: { at: { x: number; top: number; bottom: number }; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const M = 8;
    const left = Math.max(M, Math.min(window.innerWidth - w - M, at.x - w / 2));
    let top = at.top - h - 12;
    if (top < M) top = Math.min(window.innerHeight - h - M, at.bottom + 12);
    setPos({ left, top: Math.max(M, top) });
  }, [at.x, at.top, at.bottom]);
  // in the page's body (in full screen: in the full-screen element), so no scroll box or transform can cut it
  return createPortal(
    <div ref={ref} className={`sv-float-tip ${className ?? ""}`} style={{ left: pos?.left ?? -9999, top: pos?.top ?? -9999 }}>
      {children}
    </div>,
    document.fullscreenElement ?? document.body,
  );
}

/** 🔎 short names of the stats an item can roll (the bag filter) */
const STAT_SHORT: Partial<Record<SurvGearStat, string>> = {
  might: "💪 Щети",
  heroWeapon: "🗡️ Оръжие на героя",
  critDmg: "💥 Критични щети",
  crit: "🎯 Шанс за критичен",
  cooldown: "⚡ Скорост на оръжията",
  area: "🌀 Размер на атаките",
  amount: "➕ Снаряди",
  skillDmg: "🔮 Сила на умението",
  skillCd: "⏳ Презареждане на умението",
  maxHp: "❤️ Живот",
  armor: "🛡️ Броня",
  regen: "🌿 Възстановяване",
  speed: "👟 Бързина",
  luck: "🍀 Късмет",
  xp: "📖 Опит",
  greed: "🪙 Злато",
};

export function SurvivorsGameView({ channelId }: { channelId: string }) {
  const me = useAuthStore((s) => s.user);
  const myId = me?.id ?? "";
  const [phase, setPhase] = useState<"menu" | "playing" | "over">(() => (savedGames.has(channelId) ? "playing" : "menu"));
  const [tab, setTab] = useState<"play" | "shop" | "runes" | "gear" | "guide" | "top" | "ach">("play");
  const [diffSel, setDiffSel] = useState<Partial<Record<SurvMapId, number>>>(() => load("survDiff", {}));
  useEffect(() => localStorage.setItem("survDiff", JSON.stringify(diffSel)), [diffSel]);
  const [gearHero, setGearHero] = useState<SurvHeroId | null>(null);
  const [gearAll, setGearAll] = useState(false);
  /** 🎒 how the bag is sorted, whether the "worn by other heroes" part is open */
  const [bagSort, setBagSort] = useState<"rarity" | "level" | "slot">("rarity");
  /** 🔎 (2026-12-06) show only items with this stat, strongest first */
  const [bagStat, setBagStat] = useState<SurvGearStat | "">("");
  /** 🌳 the talent node under the mouse (its box is drawn fixed to the window, so nothing cuts it off) */
  const [tTip, setTTip] = useState<{ id: string; x: number; top: number; bottom: number } | null>(null);
  /** every [data-tip] in the game (HUD weapons, passives, relics…): one hover box fixed to the window */
  const [dTip, setDTip] = useState<{ text: string; x: number; top: number; bottom: number } | null>(null);
  useEffect(() => {
    let cur: Element | null = null;
    const over = (ev: PointerEvent) => {
      // a finger "hovers" too: the tip then stayed over the screen after a tap on a skill (phones, 2026-12-07)
      if (ev.pointerType !== "mouse") {
        cur = null;
        return setDTip(null);
      }
      const el = (ev.target as Element | null)?.closest?.("[data-tip]") ?? null;
      if (el === cur) return;
      cur = el;
      if (!el || !el.closest(".sv-view")) return setDTip(null);
      const r = el.getBoundingClientRect();
      setDTip({ text: el.getAttribute("data-tip") ?? "", x: r.left + r.width / 2, top: r.top, bottom: r.bottom });
    };
    document.addEventListener("pointerover", over);
    return () => document.removeEventListener("pointerover", over);
  }, []);
  const [othersOpen, setOthersOpen] = useState(false);
  /** the slot picked on the hero (the bag then shows what fits there) */
  const [gearSlot, setGearSlot] = useState<SurvGearSlot | null>(null);
  /** the item clicked in the bag */
  const [selItem, setSelItem] = useState<string | null>(null);
  /** the item under the mouse (the end screen shows it) */
  const [hoverItem, setHoverItem] = useState<string | null>(null);
  /** the item clicked: its details pop up right under it */
  const [popItem, setPopItem] = useState<{ id: string; x: number; y: number; up: boolean; pinned?: boolean } | null>(null);
  /** the mouse is over the details box (moving onto it keeps it open) */
  const popHoverRef = useRef(false);
  /** ♻️ recycling: picking items to break into dust */
  /** the gear tab's three parts */
  const [gearView, setGearView] = useState<"equip" | "recycle" | "forge">("equip");
  const recycle = gearView === "recycle";
  /** ⚙️ the in-game settings panel + the one-time hint where it is */
  const [setOpen, setSetOpen] = useState(false);
  const [setHint, setSetHint] = useState(() => localStorage.getItem("survHintSettings") !== "1");
  const [recSel, setRecSel] = useState<string[]>([]);
  /** ⚒️ crafting: the kind picked, the last thing made */
  const [craftKind, setCraftKind] = useState<SurvItemKind>("ring");
  // ⚒️ how to pay for forging: a choice of its own (2026-12-03, owner), remembered
  const [forgePay, setForgePayState] = useState<"dust" | "gold">(() => (localStorage.getItem("survForgePay") === "gold" ? "gold" : "dust"));
  const setForgePay = (v: "dust" | "gold") => {
    setForgePayState(v);
    localStorage.setItem("survForgePay", v);
  };
  const [crafted, setCrafted] = useState<SurvItem | null>(null);
  const dragRef = useRef<string | null>(null);
  const [mapSel, setMapSel] = useState<SurvMapId>(() => load<SurvMapId>("survMap", "polyana"));
  const [missionSel, setMissionSel] = useState<boolean>(() => load<boolean>("survMission", true));
  useEffect(() => localStorage.setItem("survMap", JSON.stringify(mapSel)), [mapSel]);
  useEffect(() => localStorage.setItem("survMission", JSON.stringify(missionSel)), [missionSel]);
  const [skinSel, setSkinSel] = useState<Partial<Record<SurvHeroId, SurvSkinId>>>(() => load("survSkins", {}));
  useEffect(() => localStorage.setItem("survSkins", JSON.stringify(skinSel)), [skinSel]);
  const [lists, setLists] = useState<SurvListsDTO | null>(null);
  const [hero, setHero] = useState<SurvHeroId>(() => load<SurvHeroId>("survHero", "peyo"));
  const [curses, setCurses] = useState<SurvCurseId[]>(() => load<SurvCurseId[]>("survCurses", []));
  const [lobby, setLobby] = useState<SurvLobbyDTO | null>(null);
  const [hud, setHud] = useState<Hud | null>(null);
  const [offers, setOffers] = useState<Offers | null>(null);
  const [chest, setChest] = useState<string[] | null>(null);
  const [banner, setBanner] = useState<{ text: string; kind: number; key: number } | null>(null);
  const [paused, setPaused] = useState(false);
  const [result, setResult] = useState<(SurvRunResultDTO & { seconds: number; kills: number; level: number; reason?: string; diff?: number }) | null>(null);
  const [endInfo, setEndInfo] = useState<EndInfo | null>(null);
  const [mode, setMode] = useState<Mode>("solo");
  const [music, setMusic] = useState(() => localStorage.getItem("survMusic") !== "0");
  const [musicVol, setMusicVol] = useState(() => Number(localStorage.getItem("survMusicVol") ?? 0.4));
  const [sfx, setSfx] = useState(() => Number(localStorage.getItem("survSfx") ?? 0.8));
  const [numbers, setNumbers] = useState(() => localStorage.getItem("survNumbers") !== "0");
  /** how visible our own attacks are (0..1) */
  const [fxAlpha, setFxAlpha] = useState(() => {
    const v = Number(localStorage.getItem("survFxAlpha") ?? 1);
    return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 1;
  });
  /** 🖱 moving with the mouse: off / while the left button is held / always towards the cursor */
  const [mouseMove, setMouseMove] = useState<"off" | "hold" | "follow">(() => {
    const v = localStorage.getItem("survMouseMove");
    return v === "hold" || v === "follow" ? v : "off";
  });
  /** 🧊 graphics: 3D models (WebGL) or the old 2D pictures */
  const [gfx, setGfx] = useState<"3d" | "2d">(() => {
    // 2D is the default (2026-11-27, new key so everyone starts there once); 3D is one tap away (🖼️ → 🧊)
    const v = localStorage.getItem("survGfx2");
    return v === "3d" && canWebGL2() ? "3d" : "2d";
  });
  const [topTab, setTopTab] = useState<"solo" | "coop" | "weekly" | "rush">("solo");
  /** ⚔️ a normal game, 💀 bosses only, 📅 this week's challenge */
  const [playKind, setPlayKind] = useState<"normal" | "rush" | "weekly">(() => load<"normal" | "rush" | "weekly">("survPlayKind", "normal"));
  useEffect(() => localStorage.setItem("survPlayKind", JSON.stringify(playKind)), [playKind]);
  /** ⚙️ drawing quality: auto (lowers the resolution when slow) / high / low */
  const [quality, setQuality] = useState<"auto" | "high" | "low">(() => {
    const v = localStorage.getItem("survQuality");
    return v === "high" || v === "low" ? v : "auto";
  });
  useEffect(() => {
    localStorage.setItem("survQuality", quality);
    if (rendererRef.current) rendererRef.current.quality = quality;
  }, [quality]);
  const [fpsView, setFpsView] = useState<{ fps: number; res: number } | null>(null);
  const perfRef = useRef<PerfMeter | null>(null);
  const [perfText, setPerfText] = useState<string | null>(null);
  const [perfCopied, setPerfCopied] = useState(false);
  const copyPerf = async () => {
    const m = perfRef.current;
    if (!m) return;
    const s = sessRef.current;
    const w = s?.world;
    const text = await m.report({
      Режим: s ? `${s.mode}${s.map ? " · " + s.map : ""}` : null,
      Вълна: w ? `${w.wave} · врагове ${w.enemies.length} · снаряди ${w.projs.length}` : "гост/зрител",
      Графика: `${gfx} · качество ${quality}${fpsView ? ` · резолюция ${Math.round(fpsView.res * 100)}%` : ""} · ефекти ${Math.round(fxAlpha * 100)}%`,
    });
    setPerfText(text);
    try {
      await navigator.clipboard.writeText(text);
      setPerfCopied(true);
    } catch {
      setPerfCopied(false); // the box below lets them copy it by hand
    }
  };
  const [error, setError] = useState<string | null>(null);
  const phone = usePhoneGame(); // 📱 (2026-12-07) compact menu, one column of cards
  const phoneRef = useRef(phone);
  phoneRef.current = phone;
  /** the thumb buttons' corner (edge arrows stay out of it), measured at most twice a second */
  const abBox = useRef({ at: 0, w: 0, h: 0 });
  const abilitiesBox = () => {
    const b = abBox.current;
    const now = performance.now();
    if (now - b.at > 500) {
      b.at = now;
      const el = wrapRef.current?.querySelector(".sv-abilities");
      const wr = wrapRef.current?.getBoundingClientRect();
      const r = el?.getBoundingClientRect();
      if (r && wr && r.width) {
        b.w = wr.right - r.left + 14;
        b.h = wr.bottom - r.top + 14;
      } else b.w = b.h = 0;
    }
    return b.w ? { w: b.w, h: b.h } : undefined;
  };
  const [touch] = useState(() => typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<Renderer | null>(null);
  const canvas3dRef = useRef<HTMLCanvasElement | null>(null);
  const renderer3dRef = useRef<Renderer3D | null>(null);
  const sessRef = useRef<Session | null>(savedGames.get(channelId) ?? null);
  const inputRef = useRef({ keys: new Set<string>(), joy: { x: 0, y: 0, on: false, ox: 0, oy: 0, id: -1 }, mouse: { x: 0, y: 0, in: false, down: false }, dash: 0, skill: 0, use: 0 });
  const offersRef = useRef<Offers | null>(null);
  offersRef.current = offers;
  const numbersRef = useRef(numbers);
  numbersRef.current = numbers;
  const fxAlphaRef = useRef(fxAlpha);
  fxAlphaRef.current = fxAlpha;
  const mouseMoveRef = useRef(mouseMove);
  mouseMoveRef.current = mouseMove;
  const musicRef = useRef(music);
  musicRef.current = music;
  const pausedRef = useRef(paused);
  pausedRef.current = paused;

  useEffect(() => localStorage.setItem("survHero", JSON.stringify(hero)), [hero]);
  useEffect(() => localStorage.setItem("survCurses", JSON.stringify(curses)), [curses]);
  useEffect(() => {
    localStorage.setItem("survMusic", music ? "1" : "0");
    localStorage.setItem("survMusicVol", String(musicVol));
    survMusic.setVolume(musicVol);
    if (!music) survMusic.pause();
  }, [music, musicVol]);
  useEffect(() => {
    localStorage.setItem("survSfx", String(sfx));
    survSound.setVolume(sfx);
  }, [sfx]);
  useEffect(() => localStorage.setItem("survNumbers", numbers ? "1" : "0"), [numbers]);
  useEffect(() => localStorage.setItem("survFxAlpha", String(fxAlpha)), [fxAlpha]);
  useEffect(() => localStorage.setItem("survMouseMove", mouseMove), [mouseMove]);
  useEffect(() => localStorage.setItem("survGfx2", gfx), [gfx]);

  /** bumped by every saved game: a menu reload that started before it must not put the OLD profile back */
  const listsGen = useRef(0);
  const reload = useCallback(() => {
    const g = ++listsGen.current;
    http
      .get<SurvListsDTO>(`/api/text-channels/${channelId}/survivors`)
      .then((r) => {
        if (g === listsGen.current) setLists(r.data);
      })
      .catch(() => {});
  }, [channelId]);
  /** after a won mission the next game is at the highest difficulty open on that map */
  const afterRun = (run: SurvRunDTO, r: SurvRunResultDTO) => {
    listsGen.current++;
    setLists(r);
    const m = run.map;
    if (run.won && m) {
      const open = survDiffOpen(r.profile?.diffs, m);
      setDiffSel((x) => ({ ...x, [m]: open }));
    }
  };
  useEffect(reload, [reload]);
  /** a game whose result didn't get saved (server asleep / no internet): kept and sent again */
  const pendingKey = `survPendingRun:${channelId}`;
  const [failedRun, setFailedRun] = useState<SurvRunDTO | null>(() => load<SurvRunDTO | null>(pendingKey, null));
  useEffect(() => {
    // on opening the channel: try the one left over from last time
    const run = load<SurvRunDTO | null>(pendingKey, null);
    if (!run) return;
    http
      .post<SurvRunResultDTO>(`/api/text-channels/${channelId}/survivors/run`, run)
      .then((r) => {
        localStorage.removeItem(pendingKey);
        setFailedRun(null);
        afterRun(run, r.data);
        setError(`✅ Записах предишната игра: +${r.data.goldEarned} 🪙${r.data.newItems?.length ? `, ${r.data.newItems.length} предмета в Снаряжение` : ""}.`);
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channelId]);

  const profile = lists?.profile;
  const profileRef = useRef(profile);
  profileRef.current = profile;
  const unlocked = useMemo(() => new Set(profile?.heroes ?? ["peyo", "tseko", "nikola"]), [profile]);
  useEffect(() => {
    if (lists && !unlocked.has(hero)) setHero("peyo");
  }, [lists, unlocked, hero]);

  const myParty = lobby?.parties.find((p) => p.players.some((m) => m.userId === myId));
  const owns = (h: SurvHeroId, sk: SurvSkinId) => !!profile && survOwnsSkin(profile, h, sk);
  /** 🗺️ maps this person may play (each opens with the mission before it won) */
  const openMaps = survMapsOpen(profile?.missions);
  const mapNow: SurvMapId = openMaps.includes(mapSel) ? mapSel : "polyana";
  const runeSlots = profile ? survRuneSlots(profile.stats, profile.missions) : 2;
  /** ☠️ the highest difficulty open on this map, the one picked (a guest follows the host's) */
  const diffOpen = survDiffOpen(profile?.diffs, mapNow);
  const diffNow = myParty && myParty.hostId !== myId ? (myParty.diff ?? 0) : Math.min(diffSel[mapNow] ?? 0, diffOpen);
  /** 🎒 what my hero wears, summed */
  const myGear = (h: SurvHeroId) => survAddStats(survGearStats(profile?.items, profile?.gear?.[h], h), survTalentStats(h, profile?.talents?.[h]));
  /** 📜 my bestiary bonuses, 🐾 my pet's level */
  const mySlay = () => survSlayMap(profile?.kt);
  const myPetLvl = () => (profile?.pet ? survPetLevel(profile.petXp?.[profile.pet] ?? 0) : 1);
  /** 👕 and how it looks on the hero */
  const myLook = (h: SurvHeroId) => survLookKey(profile?.items, profile?.gear?.[h], h);
  /** the runes I wear, with their levels */
  const myRunes = (): Partial<Record<SurvRuneId, number>> => Object.fromEntries((profile?.equipped ?? []).map((r) => [r, profile?.runes?.[r] ?? 0]));
  const skinOf = (h: SurvHeroId): SurvSkinId => {
    const sk = skinSel[h] ?? "classic";
    return owns(h, sk) ? sk : "classic";
  };

  /* ───────── banners / overlays ───────── */

  const bannerTimer = useRef<number | null>(null);
  const showBanner = useCallback((text: string, kind: number) => {
    setBanner({ text, kind, key: Date.now() });
    if (bannerTimer.current) window.clearTimeout(bannerTimer.current);
    bannerTimer.current = window.setTimeout(() => setBanner(null), 3200);
  }, []);
  const chestTimer = useRef<number | null>(null);
  const showChest = useCallback((texts: string[]) => {
    setChest(texts);
    if (chestTimer.current) window.clearTimeout(chestTimer.current);
    chestTimer.current = window.setTimeout(() => setChest(null), 3600);
  }, []);

  /** sounds + overlays from effects (host / solo: the world's, guests: the snapshot's) */
  const handleFx = useCallback(
    (list: Fx[], view: RView) => {
      const meIdx = view.players.findIndex((p) => p.uid === myId);
      for (const f of list) {
        switch (f[0]) {
          case FX.die:
            survSound.kill();
            break;
          case FX.bolt:
            survSound.zap();
            break;
          case FX.boom:
            survSound.boom(f[4] === 2);
            break;
          case FX.banner:
            showBanner(String(f[1]), f[2] as number);
            if (f[2] === 1) survSound.boss();
            else survSound.event();
            break;
          case FX.hurt:
            if (f[1] === meIdx) survSound.hurt();
            break;
          case FX.level:
            survSound.level();
            break;
          case FX.chest:
            if (f[1] === meIdx) {
              showChest(f[2] as string[]);
              survSound.chest();
            }
            break;
          case FX.pick:
            if (f[1] === meIdx) {
              const k = f[2] as number;
              if (k <= 2) survSound.gem();
              else if (k === 3 || k === 8) survSound.coin();
              else if (k === 4) survSound.food();
            }
            break;
          case FX.skill:
            survSound.skill();
            break;
          case FX.dash:
            if (f[1] === meIdx) survSound.dash();
            break;
          case FX.down:
            survSound.down();
            break;
          case FX.revive:
            survSound.revive();
            break;
          case FX.fire:
            if (f[1] === meIdx) survSound.fire(WEAPON_IDS[f[2] as number] as WeaponId);
            break;
          case FX.evolve:
            survSound.evolve();
            break;
          case FX.bossDie:
            survSound.boom(true);
            break;
          case FX.wave:
            if (f[2] !== 1) survSound.wave();
            break;
          case FX.daynight:
            // 0 dawn (rooster), 1 dusk, 2 the wolf night begins (howls)
            if (f[1] === 0) survSound.rooster();
            else survSound.howl();
            break;
          case FX.streak:
            survSound.streak();
            break;
          case FX.task:
            showBanner(String(f[2]), f[1] === 1 ? 2 : 0);
            if (f[1] === 1) survSound.chest();
            break;
        }
      }
      rendererRef.current?.pushFx(list, view, myId, numbersRef.current);
      renderer3dRef.current?.pushFx(list, view);
    },
    [myId, showBanner, showChest],
  );

  /* ───────── starting / ending ───────── */

  const newSession = (m: Mode, extra: Partial<Session>): Session => ({
    mode: m,
    members: [],
    curses: [],
    hero,
    map: "polyana",
    mission: false,
    diff: 0,
    prev: null,
    cur: null,
    curAt: 0,
    interval: 1000 / SNAP_HZ,
    local: { x: 0, y: 0, face: 1, moving: false, dirX: 1, dirY: 0, dashT: 0, dashCd: 0, init: false, lastDash: -1 },
    specIdx: 0,
    sentRound: 0,
    roundAt: 0,
    fxBuf: [],
    snapN: 0,
    lastSnap: 0,
    lastInput: 0,
    lastProgress: 0,
    ended: false,
    paused: false,
    ...extra,
  });

  const resetUi = () => {
    setOffers(null);
    setChest(null);
    setBanner(null);
    setPaused(false);
    setResult(null);
    setEndInfo(null);
    setHud(null);
    setError(null);
    inputRef.current.keys.clear();
    (document.activeElement as HTMLElement | null)?.blur?.();
  };

  const startSolo = () => {
    resetUi();
    survMusic.stop();
    savedGames.delete(channelId);
    const wk = lists?.weekly?.info;
    if (playKind === "weekly" && wk) {
      // 📅 everyone plays the same: no shop upgrades, gear, runes or pets; the same random numbers
      const world = new World([{ uid: myId, name: me?.username ?? "Аз", hero: wk.hero, skin: "classic", meta: {}, runes: {}, gear: {}, look: "", pet: null, remote: false }], wk.curses, { map: wk.map, mission: false, diff: wk.diff, seed: wk.seed });
      sessRef.current = newSession("solo", { world, curses: wk.curses, hero: wk.hero, map: wk.map, mission: false, diff: wk.diff, weekly: wk.key });
      setMode("solo");
      setPhase("playing");
      return;
    }
    if (playKind === "rush") {
      const world = new World([{ uid: myId, name: me?.username ?? "Аз", hero, skin: skinOf(hero), meta: profile?.upgrades ?? {}, runes: myRunes(), gear: myGear(hero), look: myLook(hero), pet: profile?.pet ?? null, slay: mySlay(), petLvl: myPetLvl(), remote: false }], curses, { map: mapNow, mission: false, diff: diffNow, rush: true });
      sessRef.current = newSession("solo", { world, curses, hero, map: mapNow, mission: false, diff: diffNow, rush: true });
      setMode("solo");
      setPhase("playing");
      return;
    }
    const world = new World([{ uid: myId, name: me?.username ?? "Аз", hero, skin: skinOf(hero), meta: profile?.upgrades ?? {}, runes: myRunes(), gear: myGear(hero), look: myLook(hero), pet: profile?.pet ?? null, slay: mySlay(), petLvl: myPetLvl(), remote: false }], curses, { map: mapNow, mission: missionSel, diff: diffNow });
    sessRef.current = newSession("solo", { world, curses, hero, map: mapNow, mission: missionSel, diff: diffNow });
    setMode("solo");
    setPhase("playing");
  };

  const postRun = useCallback(
    (s: Session, snap: { t: number; kills: number; level: number; gold: number; bosses: number; wave: number; streak: number; evolutions: number; tasks: number; bossTypes: string[]; won: boolean; loot: number[]; kt?: Record<string, number> }, reason?: string) => {
      if (s.mode === "spec") {
        setResult({ ...(lists as SurvListsDTO), record: false, goldEarned: 0, newHeroes: [], seconds: Math.floor(snap.t), kills: snap.kills, level: snap.level, reason });
        return;
      }
      const run: SurvRunDTO = {
        seconds: Math.floor(snap.t),
        kills: snap.kills,
        level: snap.level,
        gold: snap.gold,
        bosses: snap.bosses,
        coop: s.mode !== "solo",
        hero: s.hero,
        curses: s.curses,
        wave: snap.wave,
        streak: snap.streak,
        evolutions: snap.evolutions,
        tasks: snap.tasks,
        bossTypes: snap.bossTypes,
        map: s.map,
        mission: s.mission,
        won: s.mission && snap.won,
        diff: s.diff,
        loot: snap.loot,
        season: SURV_SEASON,
        ...(s.weekly ? { weekly: s.weekly } : {}),
        ...(s.rush ? { rush: true } : {}),
        ...(snap.kt ? { kt: snap.kt } : {}),
      };
      setResult({ ...(lists as SurvListsDTO), record: false, goldEarned: 0, newHeroes: [], seconds: run.seconds, kills: run.kills, level: run.level, reason });
      if (run.seconds < 5) return;
      sendRun(run, reason);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [channelId, lists],
  );
  /** send a finished game; if it fails it is kept (localStorage) with a "try again" button, and retried next time */
  const sendRun = (run: SurvRunDTO, reason?: string, tries = 0) => {
    localStorage.setItem(pendingKey, JSON.stringify(run));
    http
      .post<SurvRunResultDTO>(`/api/text-channels/${channelId}/survivors/run`, run)
      .then((r) => {
        localStorage.removeItem(pendingKey);
        setFailedRun(null);
        setError(null);
        afterRun(run, r.data);
        setResult({ ...r.data, seconds: run.seconds, kills: run.kills, level: run.level, reason, diff: run.diff ?? 0 });
      })
      .catch((e: { response?: { status?: number; data?: { error?: string } } }) => {
        // the server may be waking up: a few quiet retries first
        if (tries < 3 && (!e.response || (e.response.status ?? 0) >= 500)) {
          window.setTimeout(() => sendRun(run, reason, tries + 1), 4000 * (tries + 1));
          return;
        }
        setFailedRun(run);
        setError(`Резултатът не се записа${e.response?.data?.error ? ` (${e.response.data.error})` : ""}. Пазя играта — натисни „Опитай пак да запиша“.`);
      });
  };

  const finish = useCallback(
    (reason?: string) => {
      const s = sessRef.current;
      if (!s || s.ended) return;
      s.ended = true;
      savedGames.delete(channelId);
      survMusic.stop();
      setOffers(null);
      const dmgOf = (d: Record<number, number> | undefined): [number, number][] =>
        Object.entries(d ?? {})
          .map(([k, v]) => [Number(k), v] as [number, number])
          .filter(([, v]) => v > 0)
          .sort((a, b) => b[1] - a[1]);
      if (s.world) {
        const w = s.world;
        if (s.mode === "host" && s.partyId) getSocket()?.emit(SocketEvents.SurvEnd, { partyId: s.partyId, seconds: Math.floor(w.t), kills: w.kills, reason: reason === "stopped" ? "stopped" : undefined });
        setEndInfo({ wave: w.wave, dmg: dmgOf(w.players.find((p) => p.uid === myId)?.dmgBy), mission: s.mission ? { won: w.won, map: s.map } : null, recap: w.players.find((p) => p.uid === myId)?.recap ?? null, t: w.t });
        postRun(
          s,
          {
            t: w.t,
            kills: w.kills,
            level: w.level,
            gold: w.gold,
            bosses: w.bosses,
            wave: w.wave,
            streak: Math.max(w.bestStreak, w.streak),
            evolutions: w.players.find((p) => p.uid === myId)?.evos ?? 0,
            tasks: w.tasksDone,
            bossTypes: [...w.bossTypes],
            won: w.won,
            loot: w.players.find((p) => p.uid === myId)?.loot ?? [],
            kt: w.killsBy,
          },
          reason,
        );
      } else if (s.cur) {
        setEndInfo({ wave: s.cur.wave, dmg: dmgOf(s.cur.view.players.find((p) => p.uid === myId)?.dmgBy), mission: s.mission ? { won: s.cur.won, map: s.map } : null, recap: s.cur.view.players.find((p) => p.uid === myId)?.recap ?? null, t: s.cur.view.t });
        const c = s.cur;
        postRun(
          s,
          {
            t: c.view.t,
            kills: c.kills,
            level: c.level,
            gold: c.gold,
            bosses: c.bosses,
            wave: c.wave,
            streak: c.bestStreak,
            evolutions: c.view.players.find((p) => p.uid === myId)?.evos ?? 0,
            tasks: c.tasksDone,
            bossTypes: c.bossTypes,
            won: c.won,
            loot: c.view.players.find((p) => p.uid === myId)?.loot ?? [],
          },
          reason,
        );
      } else {
        setResult({ ...(lists as SurvListsDTO), record: false, goldEarned: 0, newHeroes: [], seconds: 0, kills: 0, level: 1, reason });
      }
      setPhase("over");
    },
    [channelId, postRun, lists],
  );

  const quit = () => {
    const s = sessRef.current;
    if (!s) return setPhase("menu");
    if (s.mode === "spec") {
      if (s.partyId) getSocket()?.emit(SocketEvents.SurvSpectateStop, { partyId: s.partyId });
      s.ended = true;
      sessRef.current = null;
      survMusic.stop();
      setPhase("menu");
      return;
    }
    if (s.mode === "guest" && s.partyId) getSocket()?.emit(SocketEvents.SurvLeave, { partyId: s.partyId });
    finish("stopped");
  };

  /* ───────── co-op over the socket ───────── */

  const finishRef = useRef(finish);
  finishRef.current = finish;
  const handleFxRef = useRef(handleFx);
  handleFxRef.current = handleFx;

  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;
    const watch = () => socket.emit(SocketEvents.SurvWatch, { channelId });
    const onLobby = (l: SurvLobbyDTO) => {
      if (l.channelId === channelId) setLobby(l);
    };
    const onStarted = (st: SurvStartDTO) => {
      if (st.channelId !== channelId) return;
      const cur = sessRef.current;
      if (st.resume && cur && !cur.ended && cur.partyId === st.partyId) return; // reconnected, same game
      if (st.spectator) {
        resetUi();
        sessRef.current = newSession("spec", { partyId: st.partyId, hostId: st.hostId, members: st.players, curses: st.curses, map: st.map ?? "polyana", mission: !!st.mission, diff: st.diff ?? 0 });
        setMode("spec");
        setPhase("playing");
        return;
      }
      const meM = st.players.find((p) => p.userId === myId);
      if (!meM) return;
      if (st.hostId === myId) {
        if (st.resume) {
          // the host's browser reloaded: the game was in it, so it's gone
          socket.emit(SocketEvents.SurvEnd, { partyId: st.partyId, seconds: 0, kills: 0, reason: "stopped" });
          return;
        }
        resetUi();
        survMusic.stop();
        const metaOf = (uid: string) => (uid === myId ? (profileRef.current?.upgrades ?? {}) : (st.players.find((p) => p.userId === uid)?.meta ?? {}));
        const world = new World(
          st.players.map((p) => ({ uid: p.userId, name: p.username, hero: p.hero, skin: p.skin ?? "classic", meta: metaOf(p.userId), runes: p.runes ?? {}, gear: p.gear ?? {}, look: p.look ?? "", pet: p.pet ?? null, slay: p.slay ?? {}, petLvl: p.petLvl ?? 1, remote: p.userId !== myId })),
          st.curses,
          { map: st.map ?? "polyana", mission: !!st.mission, diff: st.diff ?? 0 },
        );
        sessRef.current = newSession("host", { world, partyId: st.partyId, hostId: st.hostId, members: st.players, curses: st.curses, hero: meM.hero, map: st.map ?? "polyana", mission: !!st.mission, diff: st.diff ?? 0 });
        setMode("host");
      } else {
        resetUi();
        survMusic.stop();
        sessRef.current = newSession("guest", { partyId: st.partyId, hostId: st.hostId, members: st.players, curses: st.curses, hero: meM.hero, map: st.map ?? "polyana", mission: !!st.mission, diff: st.diff ?? 0 });
        setMode("guest");
      }
      setPhase("playing");
    };
    const onState = (m: SurvRelayDTO) => {
      const s = sessRef.current;
      if (!s || s.ended || (s.mode !== "guest" && s.mode !== "spec") || m.partyId !== s.partyId) return;
      const snap = decodeSnapshot(m.d, s.cur?.view.gems ?? []);
      if (!snap) return;
      const now = performance.now();
      if (s.cur) s.interval = s.interval * 0.8 + Math.min(400, now - s.curAt) * 0.2;
      s.prev = s.cur;
      s.cur = snap;
      s.curAt = now;
      handleFxRef.current(snap.fx, snap.view);
      if (s.mode === "guest") {
        const mine = snap.view.players.find((p) => p.uid === myId);
        if (mine && (!s.local.init || mine.dead || Math.hypot(mine.x - s.local.x, mine.y - s.local.y) > 400)) {
          s.local.x = mine.x;
          s.local.y = mine.y;
          s.local.init = true;
        }
        // the cards are gone when the host says nobody waits for me any more
        if (!snap.choosing || !snap.waiting.includes(myId)) {
          if (offersRef.current) setOffers(null);
        }
      }
      if (snap.over) finishRef.current();
    };
    const onInput = (m: SurvRelayDTO) => {
      const s = sessRef.current;
      if (!s || s.mode !== "host" || !s.world || m.partyId !== s.partyId || !m.from) return;
      const d = m.d as GuestInput;
      if (!d || typeof d.x !== "number") return;
      s.world.setRemote(m.from, d.x, d.y, d.f, !!d.m, d.dx, d.dy, d.dash === 1, d.sk, typeof d.us === "number" ? d.us : 0);
    };
    const onMsg = (m: SurvRelayDTO) => {
      const s = sessRef.current;
      if (!s || s.ended || m.partyId !== s.partyId) return;
      if (s.mode === "host" && s.world && m.from) {
        const d = m.d as GuestMsg;
        if (d?.k === "pick") s.world.pick(m.from, typeof d.i === "number" ? d.i : -1);
        if (d?.k === "reroll") {
          const o = s.world.reroll(m.from);
          const p = s.world.players.find((q) => q.uid === m.from);
          if (o && p) socket.emit(SocketEvents.SurvMsg, { partyId: s.partyId, to: m.from, d: { k: "offer", offers: o, level: s.world.level, rerolls: p.rerolls, rk: s.world.roundKind } satisfies HostMsg });
        }
      } else if (s.mode === "guest") {
        const d = m.d as HostMsg;
        if (d?.k === "offer") setOffers(d.offers.length ? { offers: d.offers, rerolls: d.rerolls, level: d.level, rk: d.rk ?? "level" } : null);
      }
    };
    const onMember = (e: SurvMemberEventDTO) => {
      const s = sessRef.current;
      if (!s?.world || s.mode !== "host" || e.partyId !== s.partyId) return;
      s.world.setGone(e.userId, e.kind === "left");
      const who = s.members.find((x) => x.userId === e.userId)?.username ?? "";
      showBanner(e.kind === "left" ? `🚪 ${who} излезе` : `👋 ${who} се върна`, 0);
      if (e.kind === "back") s.sentRound = 0; // deal their cards again if a level-up is open
    };
    const onOver = (o: SurvOverDTO) => {
      const s = sessRef.current;
      if (!s || s.ended || o.partyId !== s.partyId) return;
      if (s.mode === "host") return;
      finishRef.current(o.reason === "host-left" ? "host-left" : o.reason);
    };
    socket.on(SocketEvents.SurvLobby, onLobby);
    socket.on(SocketEvents.SurvStarted, onStarted);
    socket.on(SocketEvents.SurvState, onState);
    socket.on(SocketEvents.SurvInput, onInput);
    socket.on(SocketEvents.SurvMsg, onMsg);
    socket.on(SocketEvents.SurvMember, onMember);
    socket.on(SocketEvents.SurvOver, onOver);
    socket.on("connect", watch);
    watch();
    return () => {
      // leaving the channel: a solo game is kept paused; a co-op game is left (before unwatching,
      // or the server would ignore it)
      const s = sessRef.current;
      survMusic.stop();
      if (s && !s.ended) {
        if (s.mode === "solo" && s.world && !s.world.over) {
          s.paused = true;
          savedGames.set(channelId, s);
        } else if (s.mode === "guest" && s.partyId) socket.emit(SocketEvents.SurvLeave, { partyId: s.partyId });
        else if (s.mode === "host" && s.partyId && s.world) socket.emit(SocketEvents.SurvEnd, { partyId: s.partyId, seconds: Math.floor(s.world.t), kills: s.world.kills, reason: "stopped" });
        else if (s.mode === "spec" && s.partyId) socket.emit(SocketEvents.SurvSpectateStop, { partyId: s.partyId });
      }
      socket.emit(SocketEvents.SurvUnwatch, { channelId });
      socket.off(SocketEvents.SurvLobby, onLobby);
      socket.off(SocketEvents.SurvStarted, onStarted);
      socket.off(SocketEvents.SurvState, onState);
      socket.off(SocketEvents.SurvInput, onInput);
      socket.off(SocketEvents.SurvMsg, onMsg);
      socket.off(SocketEvents.SurvMember, onMember);
      socket.off(SocketEvents.SurvOver, onOver);
      socket.off("connect", watch);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channelId, myId]);

  /* ───────── input ───────── */

  // (2026-12-10, a friend on a phone: after dying + "again" the hero kept walking where the joystick was) the finger
  // was lifted over the death screen, so the game never saw its pointerup and the joystick stayed "held"
  const releaseJoy = () => {
    const j = inputRef.current.joy;
    j.on = false;
    j.id = -1;
    j.x = 0;
    j.y = 0;
    setJoyView(null);
  };
  useEffect(() => {
    releaseJoy();
    if (phase !== "playing") return;
    // a finger lifted anywhere (outside the game, over an overlay) still lets the joystick go
    const fingerUp = (e: PointerEvent) => {
      if (e.pointerId === inputRef.current.joy.id) releaseJoy();
    };
    window.addEventListener("pointerup", fingerUp, true);
    window.addEventListener("pointercancel", fingerUp, true);
    const typing = (t: EventTarget | null) =>
      t instanceof HTMLElement && !(t instanceof HTMLInputElement && t.type === "range") && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
    const MOVE = new Set(["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"]);
    const down = (e: KeyboardEvent) => {
      if (typing(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
      const inp = inputRef.current;
      const s = sessRef.current;
      let used = true;
      if (MOVE.has(e.code)) inp.keys.add(e.code);
      else if (e.code === "Space" || e.code === "ShiftLeft" || e.code === "ShiftRight") {
        if (!e.repeat) inp.dash++;
      } else if (e.code === "KeyQ" || e.code === "KeyE") {
        if (!e.repeat) inp.skill++;
      } else if (e.code === "KeyR") {
        if (!e.repeat) inp.use++;
      } else if (e.code === "KeyP" || e.code === "Escape") {
        if (!e.repeat) {
          if (s?.mode === "solo") setPaused((p) => !p);
          else setSetOpen((o) => !o);
        }
      } else if (offersRef.current && /^Digit[1-6]$/.test(e.code)) {
        pickRef.current(Number(e.code.slice(5)) - 1);
      } else if (s?.mode === "spec" && e.code === "Tab") {
        s.specIdx++;
      } else used = false;
      if (used) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    const up = (e: KeyboardEvent) => inputRef.current.keys.delete(e.code);
    const blur = () => {
      inputRef.current.keys.clear();
      releaseJoy();
      if (sessRef.current?.mode === "solo") setPaused(true);
    };
    const vis = () => document.hidden && blur();
    window.addEventListener("keydown", down, true);
    window.addEventListener("keyup", up, true);
    window.addEventListener("blur", blur);
    document.addEventListener("visibilitychange", vis);
    return () => {
      window.removeEventListener("keydown", down, true);
      window.removeEventListener("keyup", up, true);
      window.removeEventListener("pointerup", fingerUp, true);
      window.removeEventListener("pointercancel", fingerUp, true);
      releaseJoy();
      window.removeEventListener("blur", blur);
      document.removeEventListener("visibilitychange", vis);
    };
  }, [phase]);

  const readMove = (): [number, number] => {
    const inp = inputRef.current;
    if (inp.joy.on) return [inp.joy.x, inp.joy.y];
    const k = inp.keys;
    const mm = mouseMoveRef.current;
    const anyKey = k.size > 0;
    if (!anyKey && mm !== "off" && inp.mouse.in && (mm === "follow" || inp.mouse.down)) {
      // towards the cursor; the hero is in the middle of the canvas
      const cv = canvasRef.current;
      if (cv) {
        const dx = inp.mouse.x - cv.clientWidth / 2;
        const dy = inp.mouse.y - (cv.clientHeight / 2 - 14);
        const l = Math.hypot(dx, dy);
        if (l < 14) return [0, 0];
        const f = Math.min(1, (l - 10) / 50);
        return [(dx / l) * f, (dy / l) * f];
      }
    }
    const x = (k.has("KeyD") || k.has("ArrowRight") ? 1 : 0) - (k.has("KeyA") || k.has("ArrowLeft") ? 1 : 0);
    const y = (k.has("KeyS") || k.has("ArrowDown") ? 1 : 0) - (k.has("KeyW") || k.has("ArrowUp") ? 1 : 0);
    const l = Math.hypot(x, y) || 1;
    return [x / l, y / l];
  };

  // touch: a joystick wherever the left side is touched
  const mouseAt = (e: React.PointerEvent) => {
    const cv = canvasRef.current;
    if (!cv) return;
    const r = cv.getBoundingClientRect();
    const m = inputRef.current.mouse;
    m.x = e.clientX - r.left;
    m.y = e.clientY - r.top;
    m.in = true;
  };
  // (2026-12-04) the buttons come from e.buttons on EVERY mouse event: a second button pressed while the first is held
  // sends no pointerdown (only a pointermove), so a right-click dash while walking with the left button was lost —
  // players let go of the left button to dash and the hero stopped
  const rightWasDown = useRef(false);
  const mouseButtons = (e: React.PointerEvent) => {
    const right = (e.buttons & 2) !== 0;
    if (mouseMoveRef.current === "off") {
      rightWasDown.current = right;
      return;
    }
    inputRef.current.mouse.down = (e.buttons & 1) !== 0;
    if (right && !rightWasDown.current) inputRef.current.dash++;
    rightWasDown.current = right;
  };
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === "mouse") {
      mouseAt(e);
      mouseButtons(e);
      return;
    }
    const r = wrapRef.current!.getBoundingClientRect();
    const j = inputRef.current.joy;
    if (j.on) return;
    j.on = true;
    j.id = e.pointerId;
    j.ox = e.clientX - r.left;
    j.oy = e.clientY - r.top;
    j.x = 0;
    j.y = 0;
    setJoyView({ x: j.ox, y: j.oy, dx: 0, dy: 0 });
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (e.pointerType === "mouse") {
      mouseAt(e);
      mouseButtons(e);
      return;
    }
    const j = inputRef.current.joy;
    if (!j.on || e.pointerId !== j.id) return;
    const r = wrapRef.current!.getBoundingClientRect();
    const dx = e.clientX - r.left - j.ox;
    const dy = e.clientY - r.top - j.oy;
    const l = Math.hypot(dx, dy);
    const k = Math.min(1, l / 50);
    j.x = l ? (dx / l) * k : 0;
    j.y = l ? (dy / l) * k : 0;
    // the knob moves straight in the DOM: a React state change re-rendered the WHOLE game view on every finger move
    // (60–120 a second on a phone — the long "freezes" in a friend's perf report, 2026-12-10)
    const knob = joyKnobRef.current;
    if (knob) knob.style.transform = `translate(${(j.x * 40).toFixed(1)}px, ${(j.y * 40).toFixed(1)}px)`;
  };
  const onPointerUp = (e: React.PointerEvent) => {
    if (e.pointerType === "mouse") {
      mouseButtons(e);
      return;
    }
    const j = inputRef.current.joy;
    if (e.pointerId !== j.id) return;
    j.on = false;
    j.x = 0;
    j.y = 0;
    setJoyView(null);
  };
  /** HUD buttons: a finger acts on touch-down — while another finger holds the joystick the browser makes no click */
  const tapButton = (fn: () => void) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.stopPropagation();
      if (e.pointerType === "mouse") return;
      e.preventDefault();
      fn();
    },
    onClick: (e: React.MouseEvent) => {
      // a tap's own click (detail ≥ 1 from a touch) was already handled on touch-down
      if ((e.nativeEvent as PointerEvent).pointerType && (e.nativeEvent as PointerEvent).pointerType !== "mouse") return;
      fn();
    },
  });
  /** End-screen buttons on a phone: act when the SAME finger that pressed the button lifts. If the hero died while a finger
   *  held the joystick, Chrome swallowed the click of the next tap ("Пак" needed two taps, e2e 30); a finger that only
   *  LIFTS over the button (the joystick one) does nothing. */
  const touchDownOn = useRef<{ el: EventTarget; id: number } | null>(null);
  const touchSafe = (fn: () => void) => ({
    onPointerDown: (e: React.PointerEvent) => {
      if (e.pointerType !== "mouse") touchDownOn.current = { el: e.currentTarget, id: e.pointerId };
    },
    onPointerUp: (e: React.PointerEvent) => {
      const d = touchDownOn.current;
      touchDownOn.current = null;
      if (e.pointerType === "mouse" || !d || d.el !== e.currentTarget || d.id !== e.pointerId) return;
      e.preventDefault();
      fn();
    },
    onClick: (e: React.MouseEvent) => {
      const pt = (e.nativeEvent as PointerEvent).pointerType;
      if (pt && pt !== "mouse") return; // a touch: handled on pointerup
      fn();
    },
  });
  const [joyView, setJoyView] = useState<{ x: number; y: number; dx: number; dy: number } | null>(null);
  const joyKnobRef = useRef<HTMLDivElement>(null);

  /* ───────── level-up cards ───────── */

  const pick = (i: number) => {
    const s = sessRef.current;
    const o = offersRef.current;
    if (!s || !o) return;
    // -1 = skip (+3 gold); any other index must be one of the cards (keys 1–4 past the end do nothing)
    if (i !== -1 && (i < 0 || i >= o.offers.length)) return;
    // 🔁 a swap / 🛒 a purchase you can't pay for (keys skip the disabled button)
    const so = o.offers[i];
    if (so && offerCost(so) > (s.world ? s.world.gold : (hud?.gold ?? 0))) return;
    setOffers(null);
    if (s.world) {
      s.world.pick(myId, i);
      // 🛒 the merchant stays open after a purchase
      const left = s.world.offers.get(myId);
      if (s.world.choosing && s.world.roundKind === "shop" && !s.world.picked.has(myId) && left) setOffers({ ...o, offers: left });
      return;
    }
    else if (s.partyId) getSocket()?.emit(SocketEvents.SurvMsg, { partyId: s.partyId, d: { k: "pick", i } satisfies GuestMsg });
  };
  const pickRef = useRef(pick);
  pickRef.current = pick;
  const reroll = () => {
    const s = sessRef.current;
    if (!s) return;
    if (s.world) {
      const o = s.world.reroll(myId);
      const p = s.world.players.find((q) => q.uid === myId);
      if (o && p) setOffers({ offers: o, rerolls: p.rerolls, level: s.world.level });
    } else if (s.partyId) getSocket()?.emit(SocketEvents.SurvMsg, { partyId: s.partyId, d: { k: "reroll" } satisfies GuestMsg });
  };

  /* ───────── the loop ───────── */

  useEffect(() => {
    if (phase !== "playing") return;
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const r = new Renderer(canvas);
    r.quality = (localStorage.getItem("survQuality") as "auto" | "high" | "low" | null) ?? "auto";
    rendererRef.current = r;
    const fpsTimer = window.setInterval(() => setFpsView(r.perf), 1000);
    const meter = new PerfMeter();
    perfRef.current = meter;
    const c3 = canvas3dRef.current;
    let r3: Renderer3D | null = null;
    let gone = false;
    if (gfx === "3d" && c3) {
      import("./render3d")
        .then((m) => {
          if (gone) return;
          r3 = new m.Renderer3D(c3);
          r3.resize(wrap.clientWidth, wrap.clientHeight);
          renderer3dRef.current = r3;
          if (import.meta.env.DEV) (window as unknown as { __surv3d?: unknown }).__surv3d = r3;
        })
        .catch(() => {});
    }
    const fit = () => {
      r.resize(wrap.clientWidth, wrap.clientHeight);
      r3?.resize(wrap.clientWidth, wrap.clientHeight);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(wrap);

    const s0 = sessRef.current;
    if (s0?.paused) {
      s0.paused = false;
      setPaused(true);
    }

    let raf = 0;
    let last = performance.now();
    let lastHud = 0;
    let qwAt = -1e9;
    let qwPx = 0;
    const inputs = new Map<string, Input>();

    let tStep = 0;
    let tDraw = 0;
    let tDraw3 = 0;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (last < now) meter.add(now - last, tStep, tDraw, tDraw3);
      tStep = tDraw = tDraw3 = 0;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const s = sessRef.current;
      if (!s || s.ended) return;
      const [mx, my] = readMove();
      const inp = inputRef.current;
      let view: RView | null = null;
      let camX = 0;
      let camY = 0;
      let goals: QuestGoal[] = [];
      // the open goals panel covers the right edge: the arrows move in (its width, read at most every 250 ms)
      const questW = () => {
        if (now - qwAt > 250) {
          qwAt = now;
          const el = wrapRef.current?.querySelector(".sv-quests:not(.min)") as HTMLElement | null;
          qwPx = el ? el.offsetWidth + 16 : 0;
        }
        return qwPx;
      };
      let hudSrc: Omit<Hud, "me" | "team" | "aims"> & { players: NetPlayer[] } | null = null;

      if (s.world) {
        const w = s.world;
        const stop = s.mode === "solo" && (pausedRef.current || !!offersRef.current);
        // the dash / skill counters of this view and of the world must start together: a game kept while you
        // were in another channel came back with fresh counters (0) and Space / Q / E did nothing until you had
        // pressed them as many times as before; a new game would dash at once
        if (synced.get(w) !== inputRef.current) {
          synced.set(w, inputRef.current);
          const me = w.players.find((p) => p.uid === myId);
          if (me) {
            me.lastDash = inp.dash;
            me.lastSkill = inp.skill;
            me.lastUse = inp.use;
          }
        }
        if (!stop) {
          inputs.set(myId, { mx, my, dash: inp.dash, skill: inp.skill, use: inp.use });
          const t0 = performance.now();
          w.step(dt, inputs);
          tStep = performance.now() - t0;
        }
        // deal level-up cards (again, if the world waits for my pick but no cards are shown — e.g. I left the
        // channel with the cards open: the view came back without them and the game stood still for good)
        if (w.choosing && s.sentRound === w.round && !offersRef.current && !w.picked.has(myId) && w.offers.get(myId) && now - s.roundAt > 800) s.sentRound = -1;
        if (w.choosing && s.sentRound !== w.round) {
          s.sentRound = w.round;
          s.roundAt = now;
          const mineOffers = w.offers.get(myId);
          const p = w.players.find((q) => q.uid === myId);
          if (mineOffers && p && !w.picked.has(myId)) setOffers({ offers: mineOffers, rerolls: p.rerolls, level: w.level, rk: w.roundKind });
          s.shopVer = w.shopVer;
          if (s.mode === "host") {
            for (const q of w.players) {
              if (!q.remote || q.gone || w.picked.has(q.uid)) continue;
              getSocket()?.emit(SocketEvents.SurvMsg, { partyId: s.partyId, to: q.uid, d: { k: "offer", offers: w.offers.get(q.uid) ?? [], level: w.level, rerolls: q.rerolls, rk: w.roundKind } satisfies HostMsg });
            }
          }
        }
        // 🛒 someone bought something: the guests see the merchant's cards that are left
        if (w.choosing && w.roundKind === "shop" && s.shopVer !== w.shopVer) {
          s.shopVer = w.shopVer;
          if (s.mode === "host")
            for (const q of w.players) {
              if (!q.remote || q.gone || w.picked.has(q.uid)) continue;
              getSocket()?.emit(SocketEvents.SurvMsg, { partyId: s.partyId, to: q.uid, d: { k: "offer", offers: w.offers.get(q.uid) ?? [], level: w.level, rerolls: q.rerolls, rk: "shop" } satisfies HostMsg });
            }
        }
        // co-op: nobody waits forever for a slow picker (the merchant / a deal: they just leave)
        if (w.choosing && s.mode === "host" && now - s.roundAt > (w.roundKind === "level" ? 15000 : 25000)) {
          for (const q of w.players) if (!w.picked.has(q.uid)) w.pick(q.uid, w.roundKind === "level" ? 0 : -1);
          if (offersRef.current) setOffers(null);
        }
        const fx = w.drainFx();
        handleFxRef.current(fx, w);
        if (s.mode === "host") {
          s.fxBuf.push(...fx);
          if (now - s.lastSnap >= 1000 / SNAP_HZ) {
            s.lastSnap = now;
            s.snapN++;
            const d = encodeSnapshot(w, s.fxBuf, s.snapN % 3 === 1);
            s.fxBuf = [];
            getSocket()?.emit(SocketEvents.SurvState, { partyId: s.partyId, d });
          }
          if (now - s.lastProgress > 5000) {
            s.lastProgress = now;
            getSocket()?.emit(SocketEvents.SurvProgress, { partyId: s.partyId, seconds: Math.floor(w.t), kills: w.kills });
          }
        }
        view = w;
        const mine = w.players.find((p) => p.uid === myId) ?? w.players[0]!;
        camX = mine.x;
        camY = mine.y;
        hudSrc = {
          blood: w.bloodMoonT > 0,
          t: w.t,
          level: w.level,
          xp: w.xp,
          xpNext: w.xpNext,
          kills: w.kills,
          gold: w.gold,
          boss: w.boss && !w.boss.dead ? { name: ENEMIES[w.boss.type].name + (w.boss.phase > 1 ? ` · фаза ${w.boss.phase}` : ""), hp: w.boss.hp, max: w.boss.maxHp } : null,
          blessing: w.blessing?.id ?? null,
          waiting: w.choosing ? w.players.filter((p) => !p.gone && !w.picked.has(p.uid)).map((p) => p.name) : [],
          choosing: w.choosing,
          wave: w.wave,
          waveT: w.waveT,
          breakT: w.breakT,
          waveLeft: w.waveLeft,
          waveTotal: w.waveTotal,
          streak: w.streak,
          task: w.task ? { text: w.task.text, progress: Math.floor(w.task.progress), target: w.task.target, state: w.task.state, kind: w.task.kind, type: w.task.type } : null,
          event: w.event ? { id: w.event.id, t: w.event.t } : null,
          theme: w.theme,
          mission: w.missionView,
          players: w.players.map((p) => ({ ...p, speed: p.st.speed, skillMax: HEROES[p.hero].skill.cd, weapons: p.weapons })) as unknown as NetPlayer[],
        };
        if (w.over && !s.ended) finishRef.current();
      } else if (s.cur) {
        const k = (now - s.curAt) / Math.max(30, s.interval);
        view = lerpView(s.prev, s.cur, k);
        if (s.mode === "guest") {
          const mine = s.cur.view.players.find((p) => p.uid === myId);
          const L = s.local;
          if (mine && !mine.dead && L.init) {
            L.dashCd = Math.max(0, L.dashCd - dt);
            if (L.lastDash < 0) L.lastDash = inp.dash;
            // the host counts my skill presses from 0 in each new game
            if (L.skBase === undefined) L.skBase = inp.skill;
            if (L.usBase === undefined) L.usBase = inp.use;
            if (inp.dash > L.lastDash) {
              L.lastDash = inp.dash;
              if (L.dashCd <= 0) {
                L.dashT = 0.18;
                L.dashCd = 2.2;
                survSound.dash();
              }
            }
            const moving = Math.hypot(mx, my) > 0.05;
            L.moving = moving;
            if (moving) {
              L.dirX = mx;
              L.dirY = my;
              if (Math.abs(mx) > 0.1) L.face = mx < 0 ? -1 : 1;
            }
            if (L.dashT > 0) {
              L.dashT -= dt;
              L.x += L.dirX * 900 * dt;
              L.y += L.dirY * 900 * dt;
            } else {
              const sp = BASE_SPEED * (mine.speed || 1);
              L.x += mx * sp * dt;
              L.y += my * sp * dt;
            }
            // 🪨 the boss arena: guests can't walk out either
            const A = s.cur.view.arena;
            if (A) {
              const ax = L.x - A.x;
              const ay = L.y - A.y;
              const d = Math.hypot(ax, ay);
              const lim = A.r - 18;
              if (d > lim) {
                L.x = A.x + (ax / d) * lim;
                L.y = A.y + (ay / d) * lim;
              }
            }
          }
          if (now - s.lastInput > 50 && s.partyId) {
            s.lastInput = now;
            const gi: GuestInput = { x: Math.round(L.x * 10) / 10, y: Math.round(L.y * 10) / 10, f: L.face, m: L.moving ? 1 : 0, dx: Math.round(L.dirX * 100) / 100, dy: Math.round(L.dirY * 100) / 100, dash: L.dashT > 0 ? 1 : 0, sk: inp.skill - (L.skBase ?? inp.skill), us: inp.use - (L.usBase ?? inp.use) };
            getSocket()?.emit(SocketEvents.SurvInput, { partyId: s.partyId, d: gi });
          }
          view = { ...view, players: view.players.map((p) => (p.uid === myId && !p.dead ? { ...p, x: L.x, y: L.y, face: L.face, moving: L.moving, dashT: L.dashT } : p)) };
          camX = L.x;
          camY = L.y;
        } else {
          const alive = view.players.filter((p) => !(p as { gone?: boolean }).gone);
          const p = alive[s.specIdx % Math.max(1, alive.length)];
          camX = p?.x ?? 0;
          camY = p?.y ?? 0;
        }
        const c = s.cur;
        hudSrc = {
          blood: !!c.view.blood,
          t: c.view.t,
          level: c.level,
          xp: c.xp,
          xpNext: c.xpNext,
          kills: c.kills,
          gold: c.gold,
          boss: c.boss ? { name: (ENEMIES[c.boss.type as EnemyId]?.name ?? "") + ((c.boss.phase ?? 1) > 1 ? ` · фаза ${c.boss.phase}` : ""), hp: c.boss.hp, max: c.boss.max } : null,
          blessing: c.blessing,
          waiting: c.waiting.map((u) => c.view.players.find((p) => p.uid === u)?.name ?? ""),
          choosing: c.choosing,
          wave: c.wave,
          waveT: c.waveT,
          breakT: c.breakT,
          waveLeft: c.waveLeft,
          waveTotal: c.waveTotal,
          streak: c.streak,
          task: c.task,
          event: c.event,
          theme: c.theme,
          mission: c.mission,
          players: c.view.players,
        };
      }

      if (view) {
        const g3 = r3 as Renderer3D | null;
        const three = !!g3 && g3.ready && !g3.failed;
        const night = s.curses.includes("night");
        const me = s.mode === "spec" ? null : myId;
        const dn = dayCycle(hudSrc?.t ?? 0);
        const day = { k: dn.k, dusk: dn.dusk, blood: !!view.blood };
        // 🎯 where the goals are: big arrows at the screen edge + the panel's compass
        goals = hudSrc ? questGoals(view, { task: hudSrc.task as never, event: hudSrc.event as never, mission: hudSrc.mission }) : [];
        const t1 = performance.now();
        r.draw(view, { me, night, numbers: numbersRef.current, fxAlpha: fxAlphaRef.current, camX, camY, three, map: s.map, day, goals, insetR: questW(), ui: phoneRef.current ? 0.6 : 1, avoidBR: phoneRef.current ? abilitiesBox() : undefined }, dt);
        const t2 = performance.now();
        tDraw = t2 - t1;
        if (three) {
          g3!.render(view, { me, camX: camX + r.shakeX, camY: camY + r.shakeY, zoom: r.zNow, night, map: s.map, dayK: dn.k }, dt);
          tDraw3 = performance.now() - t2;
        }
      }

      // music follows the boss
      if (musicRef.current && !pausedRef.current) survMusic.play(!!hudSrc?.boss);
      else survMusic.pause();

      if (hudSrc && now - lastHud > 100) {
        lastHud = now;
        const players = hudSrc.players;
        const mine = players.find((p) => p.uid === myId) ?? null;
        setHud({
          ...hudSrc,
          aims: questAims(goals, camX, camY),
          me: mine ? { ...mine, skillMax: HEROES[mine.hero].skill.cd } : null,
          team: players.map((p) => ({ uid: p.uid, name: p.name, hero: p.hero, hp: p.hp, maxHp: p.maxHp, dead: p.dead, gone: !!(p as { gone?: boolean }).gone })),
        });
      }
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      window.clearInterval(fpsTimer);
      meter.dispose();
      if (perfRef.current === meter) perfRef.current = null;
      ro.disconnect();
      survMusic.pause();
      gone = true;
      r3?.dispose();
      if (renderer3dRef.current === r3) renderer3dRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, myId, gfx]);

  // dev-only hooks for the e2e tests
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const w = window as unknown as Record<string, unknown>;
    w.__surv = () => {
      const s = sessRef.current;
      const world = s?.world;
      const v = world ?? s?.cur?.view;
      return {
        mode: s?.mode ?? null,
        t: v?.t ?? 0,
        enemies: v?.enemies.length ?? 0,
        level: world?.level ?? s?.cur?.level ?? 0,
        choosing: world?.choosing ?? s?.cur?.choosing ?? false,
        players: (v?.players ?? []).map((p) => ({ uid: p.uid, x: p.x, y: p.y, dead: p.dead })),
        local: s?.local ?? null,
      };
    };
    w.__survWorld = () => sessRef.current?.world ?? null;
    w.__survHeroSprite = heroSprite;
    w.__survXp = (n: number) => {
      const world = sessRef.current?.world;
      if (world) world.xp += n;
    };
  }, []);

  /* ───────── menu actions ───────── */

  const toggleCurse = (id: SurvCurseId) => {
    const next = curses.includes(id) ? curses.filter((c) => c !== id) : [...curses, id];
    setCurses(next);
    if (myParty && myParty.hostId === myId && myParty.state === "lobby") getSocket()?.emit(SocketEvents.SurvSetup, { partyId: myParty.id, curses: next });
  };
  const chooseHero = (id: SurvHeroId) => {
    if (!unlocked.has(id)) return;
    setHero(id);
    if (myParty && myParty.state === "lobby") getSocket()?.emit(SocketEvents.SurvSetup, { partyId: myParty.id, hero: id, skin: skinOf(id) });
  };
  const buy = (key: string) =>
    http
      .post<SurvListsDTO>(`/api/text-channels/${channelId}/survivors/buy`, { key })
      .then((r) => setLists(r.data))
      .catch(() => setError("Не стига златото."));
  const refund = () => {
    if (!window.confirm("Да върна ли всички подобрения срещу златото им?")) return;
    http
      .post<SurvListsDTO>(`/api/text-channels/${channelId}/survivors/refund`, {})
      .then((r) => setLists(r.data))
      .catch(() => {});
  };
  const buyHero = (id: SurvHeroId) =>
    http
      .post<SurvListsDTO>(`/api/text-channels/${channelId}/survivors/hero`, { hero: id })
      .then((r) => setLists(r.data))
      .catch(() => setError("Не стига златото."));

  const createParty = () => getSocket()?.emit(SocketEvents.SurvCreate, { channelId, hero, curses, meta: profile?.upgrades ?? {}, skin: skinOf(hero), map: mapNow, mission: missionSel, diff: diffNow });
  const chooseMap = (m: SurvMapId, mission: boolean) => {
    setMapSel(m);
    setMissionSel(mission);
    if (myParty && myParty.hostId === myId && myParty.state === "lobby") getSocket()?.emit(SocketEvents.SurvSetup, { partyId: myParty.id, map: m, mission, diff: Math.min(diffSel[m] ?? 0, survDiffOpen(profile?.diffs, m)) });
  };
  const chooseDiff = (d: number) => {
    setDiffSel((m) => ({ ...m, [mapNow]: d }));
    if (myParty && myParty.hostId === myId && myParty.state === "lobby") getSocket()?.emit(SocketEvents.SurvSetup, { partyId: myParty.id, diff: d });
  };
  const equip = (h: SurvHeroId, slot: SurvGearSlot, item: string | null) =>
    http
      .post<SurvListsDTO>(`/api/text-channels/${channelId}/survivors/equip`, { hero: h, slot, item })
      .then((r) => setLists(r.data))
      .catch(() => setError("Не става."));
  /** 🌳 talents */
  const talentAdd = (h: SurvHeroId, id: string) =>
    http
      .post<SurvListsDTO>(`/api/text-channels/${channelId}/survivors/talent`, { hero: h, id })
      .then((r) => setLists(r.data))
      .catch(() => setError("Не става."));
  const talentReset = (h: SurvHeroId) => {
    if (!window.confirm("Да върна всички точки на този герой срещу злато?")) return;
    http
      .post<SurvListsDTO>(`/api/text-channels/${channelId}/survivors/talent-reset`, { hero: h })
      .then((r) => setLists(r.data))
      .catch(() => setError("Не стига златото."));
  };
  /** ♻️ break items into ✨ dust */
  const salvage = (all: SurvItem[]) => {
    // never a worn item (marked earlier and put on since, or a stale popover)
    const worn = new Set(Object.values(profile?.gear ?? {}).flatMap((g) => Object.values(g ?? {})));
    const items = all.filter((it) => !worn.has(it.id));
    if (!items.length) return;
    const dust = items.reduce((a, it) => a + survSalvageDust(it), 0);
    const rare = items.filter((it) => it.r >= 2).length;
    if ((rare || items.length > 1) && !window.confirm(`Да рециклирам ${items.length} предмета${rare ? ` (${rare} редки/уникални)` : ""} за ${dust} ✨ прах?`)) return;
    http
      .post<SurvListsDTO>(`/api/text-channels/${channelId}/survivors/salvage`, { items: items.map((it) => it.id) })
      .then((r) => {
        setLists(r.data);
        setRecSel([]);
        setPopItem(null);
      })
      .catch(() => setError("Не става."));
  };
  /** ⬆️ +1 to an item for gold (2026-12-06) */
  const upgrade = (it: SurvItem) =>
    http
      .post<SurvListsDTO>(`/api/text-channels/${channelId}/survivors/upgrade`, { item: it.id })
      .then((r) => setLists(r.data))
      .catch(() => setError("Не стига златото."));
  /** ⚒️ make a thing of the chosen kind */
  const craft = (h: SurvHeroId, kind: SurvItemKind, tier: number, gold = false) =>
    http
      .post<SurvListsDTO & { item: SurvItem }>(`/api/text-channels/${channelId}/survivors/craft`, { hero: h, kind, tier, ...(gold ? { pay: "gold" } : {}) })
      .then((r) => {
        setLists(r.data);
        setCrafted(r.data.item);
      })
      .catch((e: { response?: { data?: { error?: string } } }) => setError(e.response?.data?.error === "Bag full" ? "Торбата е пълна." : gold ? "Не стига златото." : "Не стига прахът."));
  /** 🟢 how many pieces of their set a hero wears */
  const setWorn = (h: SurvHeroId) => {
    const ids = new Set(Object.values(profile?.gear?.[h] ?? {}));
    return (profile?.items ?? []).filter((it) => ids.has(it.id) && isSetPiece(it, h)).length;
  };
  /** 🟢 a set's bonuses, the ones you have lit */
  const setBox = (h: SurvHeroId) => {
    const s = SURV_SETS[h];
    const n = setWorn(h);
    return (
      <div className="poe-set" style={{ ["--sc" as string]: s.glow }}>
        <div className="poe-set-head">
          {s.emblem} {s.name} <small>({n}/10)</small>
        </div>
        {SURV_SET_TIERS.map((k, i) => (
          <div key={k} className={`poe-set-row ${n >= k ? "on" : ""} ${k === 10 ? "ten" : ""}`}>
            <b>{k}:</b> {s.bonus[i]}
          </div>
        ))}
      </div>
    );
  };
  /** an item the way the classic loot games show it: coloured header, properties, blue mods */
  const itemView = (it: SurvItem, extra?: React.ReactNode, vs?: SurvItem) => {
    const b = survItemBase(it.b);
    const t = ITEM_TEXT[it.b] ?? { name: it.b, icon: "❔" };
    const kind = b?.slot ?? "armor";
    const set = it.r === 5 && it.h ? SURV_SETS[it.h] : null;
    return (
      <div key={it.id} className={`poe-tip r${it.r}`} style={{ ["--rc" as string]: RARITY[it.r]!.color }}>
        <div className="poe-head">
          <b>
            {set ? `${SET_PIECE[kind] ?? t.name} ${set.of}` : t.name}
            {it.u ? <span className="poe-up"> +{it.u}</span> : null}
          </b>
          {it.r >= 2 && <span>{KIND_TEXT[kind]}</span>}
        </div>
        <div className="poe-body">
          <div className="poe-prop">
            {RARITY[it.r]!.name} {KIND_TEXT[kind]?.toLowerCase()}
            {b?.hero || it.h ? <em> · само за {HEROES[(b?.hero ?? it.h)!].name}</em> : null}
          </div>
          <div className="poe-prop">
            Ниво на предмета: <b>{1 + it.d * 8 + it.r * 2}</b>
            {it.d ? <> · ☠️ {DIFF_NAMES[it.d]}</> : null}
          </div>
          <div className="poe-sep" />
          {survItemStats(it).map(([k, v], i) => (isDeadPower(k) || (k === "amount" && kind !== "weapon") ? null :
            <div key={i} className={`poe-mod ${i === 0 ? "implicit" : ""} ${isUniquePower(k) ? (k.startsWith("m") ? "myth" : "uniq") : ""}`}>
              {GEAR_STAT_TEXT[k]?.(survMythicValue(k, v)) ?? k}
            </div>
          ))}
          {set && it.h && setBox(it.h)}
          {it.r >= 3 && it.r !== 5 && (
            <>
              <div className="poe-sep" />
              <div className="poe-flavour">{it.r === 4 ? MYTHIC_FLAVOUR : ITEM_FLAVOUR[kind]}</div>
            </>
          )}
          {vs && vs.id !== it.id && (
            <>
              <div className="poe-sep" />
              <div className="poe-cmp">
                <small>
                  спрямо носения <b style={{ color: RARITY[vs.r]!.color }}>{ITEM_TEXT[vs.b]?.name ?? vs.b}</b>:
                </small>
                {(() => {
                  const live = (s: SurvItem["s"]) => s.filter(([k]) => !isDeadPower(k) && (k !== "amount" || kind === "weapon"));
                  const a = new Map(live(survItemStats(it)));
                  const b2 = new Map(live(survItemStats(vs)));
                  const keys = [...new Set([...a.keys(), ...b2.keys()])];
                  return keys.map((k) => {
                    const d = Math.round(((a.get(k) ?? 0) - (b2.get(k) ?? 0)) * 100) / 100;
                    if (!d) return null;
                    const txt = GEAR_STAT_TEXT[k]?.(Math.abs(d)) ?? k;
                    return (
                      <div key={k} className={d > 0 ? "up" : "down"}>
                        {d > 0 ? "▲" : "▼"} {d > 0 ? txt : txt.replace(/^\+/, "−")}
                      </div>
                    );
                  });
                })()}
              </div>
            </>
          )}
        </div>
        {extra}
      </div>
    );
  };
  /** one cell of the bag grid: the picture, a rarity frame, the tooltip on hover */
  const itemCell = (it: SurvItem, on: boolean, worn: boolean, click: (el: HTMLElement) => void, picked = false) => (
    <button
      key={it.id}
      className={`poe-cell r${it.r} ${on ? "on" : ""} ${worn ? "worn" : ""} ${picked ? "picked" : ""}`}
      style={{ ["--rc" as string]: RARITY[it.r]!.color }}
      onClick={(e) => click(e.currentTarget)}
      onMouseEnter={(e) => {
        setHoverItem(it.id);
        hoverIn(it.id, e.currentTarget);
      }}
      onMouseLeave={() => {
        setHoverItem((h) => (h === it.id ? null : h));
        hoverOut(it.id);
      }}
      draggable
      onDragStart={(e) => {
        dragRef.current = it.id;
        e.dataTransfer.setData("text/plain", it.id);
        e.dataTransfer.effectAllowed = "move";
        setPopItem(null);
      }}
      onDragEnd={() => (dragRef.current = null)}
      title={ITEM_TEXT[it.b]?.name}
    >
      <img src={itemIcon(it.b, it.r)} alt="" draggable={false} />
      {worn && <i className="poe-worn">✔</i>}
      {picked && <i className="poe-pick">♻️</i>}
      {it.u ? <i className="poe-cell-up">+{it.u}</i> : null}
    </button>
  );
  /** open an item's details right under (or over) the element clicked */
  /** details next to an item: on hover (pinned = false) or on a click (pinned, so its buttons can be used) */
  const popAt = (id: string, el: HTMLElement, pinned = true) => {
    if (pinned && popItem?.id === id && popItem.pinned) return setPopItem(null);
    const r = el.getBoundingClientRect();
    const up = r.bottom + 330 > window.innerHeight;
    setPopItem({ id, x: Math.max(8, Math.min(window.innerWidth - 328, r.left + r.width / 2 - 160)), y: up ? r.top - 6 : r.bottom + 6, up, pinned });
  };
  const hoverIn = (id: string, el: HTMLElement) => {
    if (!popItem?.pinned) popAt(id, el, false);
  };
  const hoverOut = (id: string) => {
    window.setTimeout(() => setPopItem((p) => (p && !p.pinned && p.id === id && !popHoverRef.current ? null : p)), 140);
  };
  const petAction = (pet: string | null) =>
    http
      .post<SurvListsDTO>(`/api/text-channels/${channelId}/survivors/pet`, { pet })
      .then((r) => setLists(r.data))
      .catch(() => setError("Не стига златото."));
  const buyRune = (id: SurvRuneId) =>
    http
      .post<SurvListsDTO>(`/api/text-channels/${channelId}/survivors/rune`, { rune: id })
      .then((r) => setLists(r.data))
      .catch(() => setError("Не стига златото."));
  const wearRunes = (equipped: SurvRuneId[]) =>
    http
      .post<SurvListsDTO>(`/api/text-channels/${channelId}/survivors/runes`, { equipped })
      .then((r) => setLists(r.data))
      .catch(() => setError("Няма свободно място за руна."));
  const joinParty = (partyId: string) => getSocket()?.emit(SocketEvents.SurvJoin, { partyId, hero, meta: profile?.upgrades ?? {}, skin: skinOf(hero) });
  const pickSkin = (sk: SurvSkinId) => {
    setSkinSel((m) => ({ ...m, [hero]: sk }));
    if (myParty && myParty.state === "lobby") getSocket()?.emit(SocketEvents.SurvSetup, { partyId: myParty.id, hero, skin: sk });
  };
  const buySkin = (sk: SurvSkinId) =>
    http
      .post<SurvListsDTO>(`/api/text-channels/${channelId}/survivors/skin`, { hero, skin: sk })
      .then((r) => {
        setLists(r.data);
        setSkinSel((m) => ({ ...m, [hero]: sk }));
      })
      .catch(() => setError("Не стига златото."));
  const leaveParty = () => myParty && getSocket()?.emit(SocketEvents.SurvLeave, { partyId: myParty.id });
  const startParty = () => myParty && getSocket()?.emit(SocketEvents.SurvStart, { partyId: myParty.id });
  const spectate = (partyId: string) => getSocket()?.emit(SocketEvents.SurvSpectate, { partyId });

  const goldMul = survGoldMul(curses, survGreedOf(profile?.upgrades ?? {}));

  /* ───────── render ───────── */

  const heroCard = (id: SurvHeroId) => {
    const h = HEROES[id];
    const info = SURV_HEROES.find((x) => x.id === id)!;
    const open = unlocked.has(id);
    let lockText = "";
    if (!open) {
      const u = info.unlock;
      if (u.kind === "gold") lockText = `🪙 ${u.cost}`;
      else if (u.kind === "stat") {
        lockText =
          u.stat === "bestSeconds" ? `Оцелей ${fmtTime(u.value)}` : u.stat === "bosses" ? "Повали бос" : u.stat === "bestLevel" ? `Стигни ниво ${u.value}` : u.stat === "kills" ? `${u.value} убити общо` : "";
      }
    }
    return (
      <button key={id} className={`sv-hero ${hero === id ? "on" : ""} ${open ? "" : "locked"}`} onClick={() => (open ? chooseHero(id) : info.unlock.kind === "gold" ? buyHero(id) : undefined)} title={open ? `${h.title} ${h.name}` : lockText}>
        <img src={heroIcon(id, open ? skinOf(id) : "classic")} alt="" />
        <span className="sv-hero-name">{h.name}</span>
        {!open && <span className="sv-hero-lock">🔒 {lockText}</span>}
      </button>
    );
  };

  const sel = HEROES[hero];

  /** 📖 every evolution and combo: what goes with what, and what it does (mine = the weapons I have: highlighted) */
  const guide = (mine: { id: WeaponId; lvl: number; evo: boolean }[] | null, passives?: Partial<Record<PassiveId, number>>) => {
    const has = (id: WeaponId) => mine?.find((w) => w.id === id);
    const passive = (pid: PassiveId) => passives?.[pid] ?? 0;
    const cIds = COMBO_IDS.slice().sort((a, b) => Number(!!(has(COMBOS[b].a) || has(COMBOS[b].b))) - Number(!!(has(COMBOS[a].a) || has(COMBOS[a].b))));
    return (
      <div className="sv-guide">
        <h3>🔗 Съчетания <span className="sv-dim">— две определени оръжия заедно: и двете на ниво 4 = I, и двете на ниво 8 (или еволюирали) = II</span></h3>
        <div className="sv-guide-grid">
          {cIds.map((c) => {
            const C = COMBOS[c];
            const t = mine ? comboTier(mine, c) : 0;
            const a = has(C.a);
            const b = has(C.b);
            return (
              <div key={c} className={`sv-guide-card ${t ? "active" : a || b ? "half" : ""}`}>
                <div className="sv-guide-pair">
                  <span className={a ? "own" : ""}>
                    <img src={weaponIcon(C.a)} alt="" /> {WEAPONS[C.a].name}
                    {a ? <em>ур.{a.lvl}</em> : null}
                  </span>
                  <b>+</b>
                  <span className={b ? "own" : ""}>
                    <img src={weaponIcon(C.b)} alt="" /> {WEAPONS[C.b].name}
                    {b ? <em>ур.{b.lvl}</em> : null}
                  </span>
                </div>
                <b className="sv-guide-name">
                  {C.icon} {C.name} {t ? <span className="sv-guide-tier">{TIER_ROMAN[t]} — действа!</span> : null}
                </b>
                <small>
                  <b>I:</b> {C.desc(1)}
                </small>
                <small>
                  <b>II:</b> {C.desc(2)}
                </small>
              </div>
            );
          })}
        </div>
        <h3>🌟 Еволюции <span className="sv-dim">— оръжие на ниво 8 + неговият пасив → следващият сандък го еволюира</span></h3>
        <div className="sv-guide-grid">
          {WEAPON_IDS.map((id) => {
            const W = WEAPONS[id];
            const w = has(id);
            const pv = passive(W.evo.passive);
            return (
              <div key={id} className={`sv-guide-card ${w?.evo ? "active" : w ? "half" : ""}`}>
                <div className="sv-guide-pair">
                  <span className={w ? "own" : ""}>
                    <img src={weaponIcon(id)} alt="" /> {W.name}
                    {w ? <em>{w.evo ? "🌟" : `ур.${w.lvl}/8`}</em> : null}
                  </span>
                  <b>+</b>
                  <span className={pv ? "own" : ""}>
                    <i>{pIcon(W.evo.passive)}</i> {PASSIVES[W.evo.passive].name}
                    {pv ? <em>✔</em> : null}
                  </span>
                </div>
                <b className="sv-guide-name">🌟 {W.evo.name}</b>
                <small>{W.evo.desc}</small>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const [seasonSeen, setSeasonSeen] = useState(() => localStorage.getItem("survSeason4") === "1");
  const menu = (
    <div className="sv-menu">
      {!seasonSeen && (
        <div className="sv-season">
          <b>🌱 Нов сезон</b>
          <span>Всички започват отначало: предметите, прахът, златото, подобренията от магазина, любимците, руните, талантите (и нивата на героите), трудностите и мисиите са изчистени. Има 3 нови карти — 🔥 Странджа, 🕯️ Родопските пещери и 🌊 Черноморието — със свои великани, ден и нощ и нови босове. Героите, костюмите и постиженията остават.</span>
          <button
            onClick={() => {
              localStorage.setItem("survSeason4", "1");
              setSeasonSeen(true);
            }}
          >
            Ясно
          </button>
        </div>
      )}
      <div className="sv-title">
        <h2>
          <span className="sv-emoji">🧟</span> <span className="sv-name">Шмиркленд</span>
        </h2>
        <span className="sv-sub">Оцелей колкото можеш срещу таласъми, вампири и змейове. Ордите идват на вълни, всяка по-силна — а от 4-та вълна нататък на всяка {BOSS_WAVE_EVERY}-а идва бос.</span>
        <span className="sv-gold">🪙 {profile?.gold ?? 0}</span>
      </div>
      <div className="sv-tabs">
        <button className={tab === "play" ? "on" : ""} onClick={() => setTab("play")}>
          ⚔️ Игра
        </button>
        <button className={tab === "shop" ? "on" : ""} onClick={() => setTab("shop")}>
          🛒 Магазин
        </button>
        <button className={tab === "runes" ? "on" : ""} onClick={() => setTab("runes")}>
          ᚱ Руни
        </button>
        <button className={tab === "gear" ? "on" : ""} onClick={() => setTab("gear")}>
          🎒 Снаряжение {profile?.items?.length ? `(${profile.items.length})` : ""}
        </button>
        <button className={tab === "guide" ? "on" : ""} onClick={() => setTab("guide")}>
          📖 Наръчник
        </button>
        <button className={tab === "top" ? "on" : ""} onClick={() => setTab("top")}>
          🏆 Класация
        </button>
        <button className={tab === "ach" ? "on" : ""} onClick={() => setTab("ach")}>
          🏅 Подвизи {profile ? `${profile.achievements.length}/${SURV_ACHIEVEMENTS.length}` : ""}
        </button>
      </div>
      {error && (
        <div className="sv-error" onClick={() => setError(null)}>
          {error}
        </div>
      )}

      {tab === "play" && (
        <div className="sv-play">
          <section className="sv-col">
            <h3>Герой</h3>
            <div className="sv-heroes">{HERO_IDS.map(heroCard)}</div>
            <div className="sv-hero-info">
              <img src={heroIcon(hero, skinOf(hero), myLook(hero))} alt="" />
              <div>
                <b>
                  {sel.title} {sel.name}
                </b>
                <div>
                  <img className="sv-wicon" src={weaponIcon(sel.weapon)} alt="" /> <b>Оръжие:</b> {WEAPONS[sel.weapon].name} — {WEAPONS[sel.weapon].desc} <span className="sv-dim">({dmgLine(sel.weapon, 1, true)})</span>
                </div>
                <div>
                  ✨ <b>Бонус:</b> {sel.bonus}
                </div>
                <div>
                  🔮 <b>Умение — {sel.skill.name}</b> (бутон Q или E, зарежда се {sel.skill.cd} с): {sel.skill.desc}
                </div>
              </div>
            </div>
            {(() => {
              // 🌳 talents of the chosen hero
              const xp = profile?.heroXp?.[hero] ?? 0;
              const lvl = survHeroLevel(xp);
              const t = profile?.talents?.[hero] ?? {};
              const free = lvl - survTalentSpent(hero, t);
              const next = lvl < SURV_HERO_MAX_LVL ? survHeroXpFor(lvl + 1) : 0;
              const tree = survTalentTree(hero);
              const byId = new Map(tree.map((n) => [n.id, n]));
              // the picture: x 0..8, y 0..3.4 with a margin around
              const VX = 9.4;
              const VY = 4.6;
              const px = (x: number) => `${((x + 0.7) / VX) * 100}%`;
              const py = (y: number) => `${((y + 0.6) / VY) * 100}%`;
              const full = (id: string) => (t[id] ?? 0) >= (byId.get(id)?.max ?? 1);
              const nameOf = (n: (typeof tree)[number]) =>
                n.tier === 4 && n.branch !== "x" ? TALENT_KEY_NAME[hero][n.branch] : TALENT_STAT[n.stat] ?? { name: n.stat, icon: "•" };
              const heads = [
                { x: 1, t: `⚔️ ${WEAPONS[HEROES[hero].weapon].name}` },
                { x: 4, t: `🔮 ${HEROES[hero].skill.name}` },
                { x: 7, t: "🛡️ Оцеляване" },
              ];
              return (
                <div className="sv-talents">
                  <h3>
                    🌳 Таланти на {HEROES[hero].name} — ниво {lvl}
                    <span className="sv-dim">
                      {" "}
                      ({next ? `опит ${Math.floor(xp)} / ${next}` : "макс."}) · свободни точки: <b className={free > 0 ? "sv-free" : ""}>{free}</b>
                    </span>
                  </h3>
                  <div className="sv-dim">
                    Всяка игра с героя му дава опит; всяко ниво = 1 точка. Напълнен възел отваря следващите по линиите. По-дълбоките струват повече точки, но дават повече, а
                    ★ в края на всеки клон е специална сила. Мостовете в средата свързват клоновете.
                  </div>
                  <div className="sv-ttree">
                    {heads.map((h) => (
                      <div key={h.x} className="sv-ttree-head" style={{ left: px(h.x) }}>
                        {h.t}
                      </div>
                    ))}
                    <svg className="sv-ttree-lines" viewBox={`0 0 ${VX} ${VY}`} preserveAspectRatio="none" aria-hidden="true">
                      {tree.flatMap((n) =>
                        n.req.map((r) => {
                          const q = byId.get(r)!;
                          const lit = full(r);
                          const has = lit && (t[n.id] ?? 0) > 0;
                          return (
                            <line
                              key={r + n.id}
                              x1={q.x + 0.7}
                              y1={q.y + 0.6}
                              x2={n.x + 0.7}
                              y2={n.y + 0.6}
                              className={has ? "has" : lit ? "lit" : ""}
                              vectorEffect="non-scaling-stroke"
                            />
                          );
                        }),
                      )}
                    </svg>
                    {tree.map((n) => {
                      const r = t[n.id] ?? 0;
                      const open = survTalentOpen(hero, t, n.id);
                      const can = survTalentCanAdd(hero, t, n.id, lvl);
                      const nm = nameOf(n);
                      const per = (v: number) => GEAR_STAT_TEXT[n.stat]?.(Math.round(v * 100) / 100) ?? `${n.stat} +${v}`;
                      const key = n.tier === 4;
                      const reqNames = n.req.map((id) => nameOf(byId.get(id)!).name);
                      return (
                        <div
                          key={n.id}
                          onMouseEnter={(ev) => {
                            const r = ev.currentTarget.getBoundingClientRect();
                            setTTip({ id: n.id, x: r.left + r.width / 2, top: r.top, bottom: r.bottom });
                          }}
                          onMouseLeave={() => setTTip((o) => (o?.id === n.id ? null : o))}
                          className={`sv-tn ${key ? "key" : ""} ${n.y < 0.5 ? "top" : ""} ${n.branch === "x" ? "bridge" : ""} ${r >= n.max ? "max" : r ? "has" : open ? "open" : "locked"} ${can ? "can" : ""}`}
                          style={{ left: px(n.x), top: py(n.y) }}
                        >
                          <button aria-disabled={!can} onClick={() => can && talentAdd(hero, n.id)} aria-label={nm.name}>
                            <span>{nm.icon}</span>
                            <i>
                              {r}/{n.max}
                            </i>
                            {n.cost > 1 && <b className="sv-tn-cost">{n.cost}т</b>}
                          </button>
                          {tTip?.id === n.id && (
                          <FloatTip at={tTip} className={`sv-tn-tip ${key ? "key" : ""}`}>
                            <strong>
                              {key ? "★ " : ""}
                              {nm.name}
                            </strong>
                            <div>{per(n.per * Math.max(1, r))}</div>
                            {n.max > 1 && r < n.max && <div className="sv-dim">на ранг: {per(n.per)} · рангове {r}/{n.max}</div>}
                            <div className="sv-dim">цена: {n.cost} {n.cost === 1 ? "точка" : "точки"} на ранг</div>
                            {!open && <div className="sv-tn-need">🔒 Напълни {reqNames.length > 1 ? `един от: ${reqNames.join(", ")}` : reqNames[0]}</div>}
                            {open && r < n.max && !can && <div className="sv-tn-need">Нямаш достатъчно свободни точки</div>}
                          </FloatTip>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  {survTalentSpent(hero, t) > 0 && (
                    <button className="sv-link" onClick={() => talentReset(hero)} disabled={(profile?.gold ?? 0) < survTalentResetCost(lvl)}>
                      ↺ Върни точките (🪙 {survTalentResetCost(lvl)})
                    </button>
                  )}
                </div>
              );
            })()}
            <h3>🎨 Скинове</h3>
            <div className="sv-skins">
              {SURV_SKINS.filter((k) => !k.heroes || k.heroes.includes(hero) || owns(hero, k.id)).map((k) => {
                const have = owns(hero, k.id);
                const on = skinOf(hero) === k.id;
                return (
                  <button
                    key={k.id}
                    className={`sv-skin ${on ? "on" : ""} ${have ? "" : "locked"}`}
                    disabled={!have && !k.cost}
                    title={!have && k.ach ? SKIN_TEXT[k.id].how : SKIN_TEXT[k.id].name}
                    onClick={() => (have ? pickSkin(k.id) : k.cost ? buySkin(k.id) : undefined)}
                  >
                    <img src={heroIcon(hero, k.id)} alt="" />
                    <span>{SKIN_TEXT[k.id].name}</span>
                    {!have && <small>{k.cost ? `🪙 ${k.cost}` : "🔒 подвиг"}</small>}
                  </button>
                );
              })}
            </div>
          </section>
          <section className="sv-col">
            <h3>🎮 Режим</h3>
            <div className="sv-modes sv-kinds">
              <button className={playKind === "normal" ? "on" : ""} onClick={() => setPlayKind("normal")}>
                ⚔️ Обикновена игра
                <small>Карта, трудност и проклятия по избор — с всичко твое.</small>
              </button>
              <button className={playKind === "rush" ? "on" : ""} onClick={() => setPlayKind("rush")} disabled={!!myParty}>
                💀 Само босове
                <small>Всяка вълна е бос (от 12-та — двама). Класацията е по повалени босове.</small>
              </button>
              <button className={playKind === "weekly" ? "on" : ""} onClick={() => setPlayKind("weekly")} disabled={!!myParty || !lists?.weekly}>
                📅 Седмично предизвикателство
                <small>Една и съща игра за всички тази седмица. Първите трима печелят злато.</small>
              </button>
            </div>
            {playKind === "weekly" && lists?.weekly && (() => {
              const wk = lists.weekly.info;
              const left = Math.max(0, survWeekEnds(wk.key) - Date.now());
              const prize = profile?.weekPrizes?.find((p) => p.key === wk.key - 1);
              return (
                <div className="sv-weekly">
                  {prize && (
                    <div className="sv-weekly-prize">
                      🏆 Миналата седмица си {prize.place}-и — получи 🪙 {prize.gold}!
                    </div>
                  )}
                  <div className="sv-weekly-head">
                    <img src={heroIcon(wk.hero, "classic")} alt="" />
                    <div>
                      <b>{HEROES[wk.hero].name}</b> · {MAPS[wk.map].icon} {MAPS[wk.map].name} · ☠️ {wk.diff}
                      <div className="sv-dim">
                        {wk.curses.map((c) => `${CURSE_TEXT[c].icon} ${CURSE_TEXT[c].name}`).join(" · ")} · без магазин, предмети, руни и любимци
                      </div>
                      <div className="sv-dim">
                        Свършва след {Math.floor(left / 86_400_000)} д {Math.floor((left % 86_400_000) / 3_600_000)} ч · награди 🥇 {SURV_WEEK_PRIZE[0]} · 🥈 {SURV_WEEK_PRIZE[1]} · 🥉 {SURV_WEEK_PRIZE[2]} 🪙
                      </div>
                    </div>
                  </div>
                  <ol className="sv-weekly-top">
                    {lists.weekly.top.slice(0, 5).map((r, i) => (
                      <li key={r.userId} className={r.userId === myId ? "me" : ""}>
                        {["🥇", "🥈", "🥉"][i] ?? `${i + 1}.`} {r.username} — ⏱ {fmtTime(r.best)}
                      </li>
                    ))}
                    {!lists.weekly.top.length && <li className="sv-dim">Още никой не е играл тази седмица — бъди пръв!</li>}
                  </ol>
                </div>
              );
            })()}
            {playKind !== "weekly" && (
              <>
            <h3>🗺️ Карта</h3>
            <div className="sv-maps">
              {SURV_MAPS.map((m) => {
                const open = openMaps.includes(m.id);
                const d = MAPS[m.id];
                const wins = profile?.missions?.[m.id] ?? 0;
                return (
                  <button
                    key={m.id}
                    className={`sv-map ${mapNow === m.id ? "on" : ""} ${open ? "" : "locked"}`}
                    disabled={!open || (!!myParty && myParty.hostId !== myId)}
                    onClick={() => chooseMap(m.id, missionSel)}
                    title={open ? d.desc : "Спечели мисията на предишната карта"}
                    style={{ ["--map-c" as string]: d.ground.base }}
                  >
                    <span className="sv-map-icon">{d.icon}</span>
                    <b>{d.name}</b>
                    <small>{open ? (wins ? `🏆 ×${wins}` : d.desc) : "🔒 спечели предишната мисия"}</small>
                  </button>
                );
              })}
            </div>
            <div className="sv-modes">
              <button className={missionSel ? "on" : ""} onClick={() => chooseMap(mapNow, true)} disabled={!!myParty && myParty.hostId !== myId}>
                🎯 Мисия
                <small>
                  Разбий {MISSION_ALTARS} капища (всяко дава дар от боговете), призови {ENEMIES[MAPS[mapNow].final].name} и го повали — до {12} мин. Награда 🪙 {SURV_MAPS.find((m) => m.id === mapNow)?.winGold}
                  (×2 първия път)
                </small>
              </button>
              <button className={!missionSel ? "on" : ""} onClick={() => chooseMap(mapNow, false)} disabled={!!myParty && myParty.hostId !== myId}>
                ♾️ Безкрайно
                <small>Вълна след вълна, докато паднеш.</small>
              </button>
            </div>
            <h3>
              ☠️ Трудност <span className="sv-dim">(всяка спечелена мисия отваря следващата на тази карта)</span>
            </h3>
            <div className="sv-diffs">
              {Array.from({ length: SURV_DIFF_MAX + 1 }, (_, d) => (
                <button
                  key={d}
                  className={`sv-diff ${diffNow === d ? "on" : ""} ${d > diffOpen ? "locked" : ""}`}
                  disabled={d > diffOpen || (!!myParty && myParty.hostId !== myId)}
                  onClick={() => chooseDiff(d)}
                  title={d > diffOpen ? "Спечели мисията на предишната трудност" : diffText(d)}
                >
                  {d === 0 ? "😊" : d > diffOpen ? "🔒" : d}
                </button>
              ))}
            </div>
            <div className={`sv-diff-info d${Math.min(3, Math.ceil(diffNow / 3))}`}>
              <b>{DIFF_NAMES[diffNow]}</b> — {diffText(diffNow)}
              {diffNow >= 4 && (
                <div className="sv-mechs">
                  {DIFF_MECHANICS.filter((m) => m.from <= diffNow).map((m) => (
                    <span key={m.from} title={m.desc}>
                      {m.name}
                    </span>
                  ))}
                </div>
              )}
            </div>
            <h3>
              Проклятия <span className="sv-dim">— по избор: играта става по-трудна, а ти печелиш повече злато</span>
            </h3>
            <div className="sv-curses">
              {SURV_CURSES.map((c) => (
                <button key={c.id} className={`sv-curse ${curses.includes(c.id) ? "on" : ""}`} onClick={() => toggleCurse(c.id)} disabled={!!myParty && myParty.hostId !== myId}>
                  <span>{CURSE_TEXT[c.id].icon}</span>
                  <b>
                    {CURSE_TEXT[c.id].name} <em className="sv-curse-gold">+{c.gold}% 🪙</em>
                  </b>
                  <small>{CURSE_TEXT[c.id].desc}</small>
                </button>
              ))}
            </div>
            <div className="sv-curse-sum">
              {curses.length ? (
                <>
                  Избрани: {curses.length} · златото в края на играта <b>×{goldMul.toFixed(2)}</b>
                </>
              ) : (
                <>Няма избрани — цъкни някое, за да го включиш (пак цъкни = махаш го).</>
              )}
            </div>
              </>
            )}
            <button className="sv-big" onClick={startSolo} disabled={!!myParty}>
              ▶ Играй сам{playKind === "weekly" ? " — седмичното" : playKind === "rush" ? " — само босове" : ""}
            </button>
            {savedGames.has(channelId) && <div className="sv-dim">Имаш недовършена игра — влез пак в канала.</div>}
            <div className="sv-help">
              <b>Как се играе:</b> WASD / стрелки — движение (на телефон: плъзни с пръст). Оръжията стрелят сами. <b>Space</b> — претъркулване (за миг нищо не те лови). <b>Q / E</b> — умението на героя (на всеки 20 с). На всяка вълна има 🎯 задача с награда. <b>P</b> — пауза. При ново ниво
              избираш подобрение (1–4). Оръжие на ниво 8 + неговият предмет = 🌟 еволюция от сандък на бос.
            </div>
          </section>
          <section className="sv-col">
            <h3>🤝 Кооп (до {SURV_MAX_PLAYERS})</h3>
            {myParty ? (
              <div className="sv-party mine">
                <div className="sv-party-head">
                  {myParty.hostId === myId ? "Твоята дружина" : `Дружината на ${myParty.players.find((p) => p.userId === myParty.hostId)?.username}`}
                  <span className="sv-party-map">
                    {MAPS[myParty.map ?? "polyana"].icon} {MAPS[myParty.map ?? "polyana"].name} · {myParty.mission ? "🎯 мисия" : "♾️"}
                  </span>
                  {myParty.curses.length > 0 && <span className="sv-party-curses">{myParty.curses.map((c) => CURSE_TEXT[c].icon).join("")}</span>}
                </div>
                {myParty.players.map((p) => (
                  <div key={p.userId} className="sv-party-member">
                    <img src={heroIcon(p.hero)} alt="" /> {p.username} <span className="sv-dim">— {HEROES[p.hero].title} {HEROES[p.hero].name}</span> {p.userId === myParty.hostId && "👑"}
                  </div>
                ))}
                <div className="sv-row">
                  {myParty.hostId === myId && (
                    <button className="sv-big" onClick={startParty}>
                      ▶ Започни ({myParty.players.length})
                    </button>
                  )}
                  <button onClick={leaveParty}>Напусни</button>
                </div>
                {myParty.hostId !== myId && <div className="sv-dim">Чакаме домакина да започне…</div>}
              </div>
            ) : (
              <button className="sv-big alt" onClick={createParty}>
                🤝 Създай кооп игра
              </button>
            )}
            {lobby?.parties
              .filter((p) => p.id !== myParty?.id)
              .map((p) => (
                <div key={p.id} className="sv-party">
                  <div className="sv-party-head">
                    {p.players.map((m) => (
                      <img key={m.userId} src={heroIcon(m.hero)} alt="" title={m.username} />
                    ))}
                    <span>{p.players.map((m) => m.username).join(", ")}</span>
                    {p.curses.length > 0 && <span className="sv-party-curses">{p.curses.map((c) => CURSE_TEXT[c].icon).join("")}</span>}
                  </div>
                  {p.state === "lobby" ? (
                    <button onClick={() => joinParty(p.id)} disabled={p.players.length >= SURV_MAX_PLAYERS}>
                      {p.players.length >= SURV_MAX_PLAYERS ? "Пълна" : "Влез"}
                    </button>
                  ) : (
                    <button onClick={() => spectate(p.id)}>
                      👁 Гледай · {fmtTime(p.seconds ?? 0)} · 💀{p.kills ?? 0} {p.spectators ? `· 👁${p.spectators}` : ""}
                    </button>
                  )}
                </div>
              ))}
            {!lobby?.parties.length && !myParty && <div className="sv-dim">Няма отворени дружини. Създай една и кажи на приятелите!</div>}
            <div className="sv-dim">Опитът е общ — при ново ниво всеки си избира свое подобрение. Падналите се съживяват, като застанеш до тях.</div>
          </section>
        </div>
      )}

      {tab === "shop" && (
        <div className="sv-shop">
          {SURV_META.filter((m) => !m.after).map((m) => {
            const lvl = profile?.upgrades[m.key] ?? 0;
            const max = lvl >= m.max;
            const cost = survMetaCost(m, lvl);
            return (
              <div key={m.key} className="sv-meta">
                <span className="sv-meta-icon">{META_TEXT[m.key].icon}</span>
                <b>{META_TEXT[m.key].name}</b>
                <small>{META_TEXT[m.key].per}</small>
                <div className="sv-pips">
                  {Array.from({ length: m.max }, (_, i) => (
                    <i key={i} className={i < lvl ? "on" : ""} />
                  ))}
                </div>
                <button onClick={() => buy(m.key)} disabled={max || (profile?.gold ?? 0) < cost}>
                  {max ? "Макс." : `🪙 ${cost}`}
                </button>
              </div>
            );
          })}
          <h3 className="sv-pets-title">
            ⭐ Слава <span className="sv-dim">(за дълго играещите: много нива, всяко малко по-силно и по-скъпо — отваря се, когато обикновеното подобрение е на макс.)</span>
          </h3>
          {SURV_META.filter((m) => m.after).map((m) => {
            const up = profile?.upgrades ?? {};
            const lvl = up[m.key] ?? 0;
            const max = lvl >= m.max;
            const open = survMetaOpen(m, up);
            const cost = survMetaCost(m, lvl);
            return (
              <div key={m.key} className={`sv-meta sv-glory ${open ? "" : "locked"}`}>
                <span className="sv-meta-icon">{META_TEXT[m.key].icon}</span>
                <b>⭐ {META_TEXT[m.key].name}</b>
                <small>{META_TEXT[m.key].per}</small>
                <div className="sv-glory-bar" title={`ниво ${lvl} от ${m.max}`}>
                  <i style={{ width: `${(lvl / m.max) * 100}%` }} />
                  <span>
                    {lvl} / {m.max}
                  </span>
                </div>
                {open ? (
                  <button onClick={() => buy(m.key)} disabled={max || (profile?.gold ?? 0) < cost}>
                    {max ? "Макс." : `🪙 ${cost}`}
                  </button>
                ) : (
                  <small className="sv-dim">🔒 първо {META_TEXT[m.after!].name} на макс.</small>
                )}
              </div>
            );
          })}
          <button className="sv-refund" onClick={refund}>
            ↩ Върни всичко (пълна сума)
          </button>
          <h3 className="sv-pets-title">🐾 Любимци <span className="sv-dim">(един идва с теб в играта и ти носи нещата)</span></h3>
          <div className="sv-pets">
            {SURV_PETS.map((pt) => {
              const own = profile?.pets?.includes(pt.id);
              const on = profile?.pet === pt.id;
              const t = PET_TEXT[pt.id]!;
              return (
                <div key={pt.id} className={`sv-pet ${on ? "on" : ""} ${own ? "" : "locked"}`}>
                  <img src={petIcon(pt.id)} alt="" />
                  <b>
                    {t.name}
                    {own && <span className="sv-pet-lvl"> · ниво {survPetLevel(profile?.petXp?.[pt.id] ?? 0)}</span>}
                  </b>
                  <small>{t.desc}</small>
                  <small className="sv-dim">
                    Расте с игрите, в които идва (ниво 5 макс.). От ниво 3: {PET_TRICK[pt.id]}
                    {own && survPetLevel(profile?.petXp?.[pt.id] ?? 0) < 5 ? ` · опит ${profile?.petXp?.[pt.id] ?? 0}/${survPetXpFor(survPetLevel(profile?.petXp?.[pt.id] ?? 0) + 1)}` : ""}
                  </small>
                  {on ? (
                    <button onClick={() => petAction(null)}>✔ С теб е (остави го)</button>
                  ) : own ? (
                    <button onClick={() => petAction(pt.id)}>Вземи го</button>
                  ) : (
                    <button onClick={() => petAction(pt.id)} disabled={(profile?.gold ?? 0) < pt.cost}>
                      🪙 {pt.cost}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === "runes" && profile && (
        <div className="sv-runes">
          <div className="sv-runes-head">
            ᚱ Руните се носят във всяка игра. Места: <b>{(profile.equipped ?? []).length}/{runeSlots}</b>
            <span className="sv-dim"> (+1 място след 3 повалени боса, +1 след първата спечелена мисия)</span>
          </div>
          <div className="sv-rune-list">
            {SURV_RUNES.map((r) => {
              const lvl = profile.runes?.[r.id] ?? 0;
              const on = (profile.equipped ?? []).includes(r.id);
              const cost = survRuneCost(r.id, lvl);
              const t = RUNE_TEXT[r.id];
              return (
                <div key={r.id} className={`sv-rune ${on ? "on" : ""} ${lvl ? "" : "none"}`}>
                  <span className="sv-rune-glyph">{t.glyph}</span>
                  <b>{t.name}</b>
                  <small>{t.desc(Math.max(1, lvl))}</small>
                  <div className="sv-pips">
                    {Array.from({ length: r.max }, (_, i) => (
                      <i key={i} className={i < lvl ? "on" : ""} />
                    ))}
                  </div>
                  <div className="sv-row">
                    <button onClick={() => buyRune(r.id)} disabled={lvl >= r.max || profile.gold < cost}>
                      {lvl >= r.max ? "Макс." : `${lvl ? "⬆" : "Купи"} 🪙 ${cost}`}
                    </button>
                    {lvl > 0 && (
                      <button
                        className={on ? "on" : ""}
                        disabled={!on && (profile.equipped ?? []).length >= runeSlots}
                        onClick={() => wearRunes(on ? (profile.equipped ?? []).filter((x) => x !== r.id) : [...(profile.equipped ?? []), r.id])}
                      >
                        {on ? "✅ Носиш я" : "Сложи"}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          <h3>⚡ Боговете</h3>
          <div className="sv-gods">
            {(Object.keys(GODS) as (keyof typeof GODS)[]).map((g) => (
              <div key={g} className="sv-god" style={{ ["--god" as string]: GODS[g].color }}>
                <b>
                  {GODS[g].icon} {GODS[g].name}
                </b>
                <small>3 негови дара = благословия: {GODS[g].blessing}.</small>
                <div className="sv-god-gifts">
                  {(Object.keys(GIFTS) as GiftId[])
                    .filter((id) => GIFTS[id].god === g)
                    .map((id) => (
                      <span key={id} title={GIFTS[id].desc(1)}>
                        {GIFTS[id].icon} {GIFTS[id].name}
                      </span>
                    ))}
                </div>
              </div>
            ))}
          </div>
          <div className="sv-dim">Даровете идват от картите при ново ниво (всяко 5-о ниво са само дарове) и от всяко разбито капище в мисиите.</div>
        </div>
      )}

      {tab === "ach" && (
        <div className="sv-achs">
          <div className="sv-ach-list">
            {SURV_ACHIEVEMENTS.map((a) => {
              const got = profile?.achievements.includes(a.id);
              return (
                <div key={a.id} className={`sv-ach ${got ? "got" : ""}`}>
                  <span className="sv-ach-icon">{ACH_TEXT[a.id].icon}</span>
                  <div>
                    <b>{ACH_TEXT[a.id].name}</b>
                    <small>{ACH_TEXT[a.id].desc}</small>
                  </div>
                  <em>{got ? "✅" : `🪙 ${a.gold}`}</em>
                </div>
              );
            })}
          </div>
          <h3>
            📜 Повалени босове: {profile?.bossTypes.length ?? 0}/{BOSS_ORDER.length}
          </h3>
          <div className="sv-bestiary">
            {BOSS_ORDER.map((id) => {
              const got = profile?.bossTypes.includes(id);
              return (
                <div key={id} className={`sv-beast ${got ? "" : "unseen"}`} title={got ? "повален" : "още не е повален"}>
                  <img src={enemyIcon(id)} alt="" />
                  <span>{got ? ENEMIES[id].name : "???"}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === "gear" && profile && (() => {
        const gh = gearHero ?? hero;
        const worn = profile.gear?.[gh] ?? {};
        const wornIds = new Set(Object.values(profile.gear ?? {}).flatMap((g) => Object.values(g ?? {})));
        const total = survGearStats(profile.items, worn, gh);
        const all = profile.items ?? [];
        const sorted = [...all].sort((x, y) => y.r - x.r || y.d - x.d);
        const fitsHere = (it: SurvItem) => (gearSlot ? survItemFits(it, gh, gearSlot) : gearAll || SURV_GEAR_SLOTS.some((sl) => survItemFits(it, gh, sl)));
        const kindOrder = (it: SurvItem) => SURV_ITEM_KINDS.indexOf((survItemBase(it.b)?.slot ?? "armor") as SurvItemKind);
        const order = (x: SurvItem, y: SurvItem) =>
          bagSort === "level" ? y.d - x.d || y.r - x.r : bagSort === "slot" ? kindOrder(x) - kindOrder(y) || y.r - x.r || y.d - x.d : y.r - x.r || y.d - x.d;
        /** 🔎 the chosen stat's value on an item (upgrades folded in; 0 = doesn't have it) */
        const statOf = (it: SurvItem) => (bagStat ? survItemStats(it).find(([k]) => k === bagStat)?.[1] ?? 0 : 0);
        const hasStat = (it: SurvItem) => !bagStat || statOf(it) > 0;
        const order2 = (x: SurvItem, y: SurvItem) => (bagStat ? statOf(y) - statOf(x) || order(x, y) : order(x, y));
        /** the bag: only what nobody wears */
        const bag = [...all].filter((it) => !wornIds.has(it.id) && fitsHere(it) && hasStat(it)).sort(order2);
        /** worn by this hero's teammates in your account (other heroes) — they can be moved over */
        const othersWorn = [...all].filter((it) => wornIds.has(it.id) && !Object.values(worn).includes(it.id) && fitsHere(it) && hasStat(it)).sort(order2);
        /** stats found on free items, with counts, for the filter */
        const statCounts = new Map<SurvGearStat, number>();
        for (const it of all) if (!wornIds.has(it.id)) for (const [k] of survItemStats(it)) if (STAT_SHORT[k]) statCounts.set(k, (statCounts.get(k) ?? 0) + 1);
        const freeCount = (sl: SurvGearSlot) => all.filter((it) => !wornIds.has(it.id) && survItemFits(it, gh, sl)).length;
        /** fill the empty slots with the best free piece (rarity, then item level) */
        const equipBest = async () => {
          const used = new Set<string>();
          for (const sl of SURV_GEAR_SLOTS) {
            if (worn[sl]) continue;
            const best = all.filter((it) => !wornIds.has(it.id) && !used.has(it.id) && survItemFits(it, gh, sl)).sort((x, y) => y.r - x.r || y.d - x.d)[0];
            if (!best) continue;
            used.add(best.id);
            await equip(gh, sl, best.id);
          }
        };
        /** where an item goes: the picked slot, else its own (a ring: the free finger first) */
        const target = (it: SurvItem): SurvGearSlot | undefined => {
          if (gearSlot && survItemFits(it, gh, gearSlot)) return gearSlot;
          const fits = SURV_GEAR_SLOTS.filter((sl) => survItemFits(it, gh, sl));
          return fits.find((sl) => !worn[sl]) ?? fits[0];
        };
        const dragged = () => all.find((x) => x.id === dragRef.current);
        const wornSlotOf = (id: string) => SURV_GEAR_SLOTS.find((sl) => worn[sl] === id);
        const dropOk = (e: React.DragEvent<HTMLElement>, ok: boolean) => {
          if (!ok) return;
          e.preventDefault();
          e.currentTarget.classList.add("drop-ok");
        };
        const slotBox = (slot: SurvGearSlot) => {
          const it = all.find((i) => i.id === worn[slot]);
          const t = it ? (ITEM_TEXT[it.b] ?? { name: it.b, icon: "❔" }) : null;
          return (
            <div
              key={slot}
              className={`sv-doll-slot s-${slot} ${gearSlot === slot ? "on" : ""} ${it ? `r${it.r}` : "empty"}`}
              style={it ? { ["--rc" as string]: RARITY[it.r]!.color } : undefined}
              onClick={(e) => (it ? popAt(it.id, e.currentTarget) : setGearSlot(gearSlot === slot ? null : slot))}
              onMouseEnter={(e) => it && hoverIn(it.id, e.currentTarget)}
              onMouseLeave={() => it && hoverOut(it.id)}
              onDragOver={(e) => {
                const d = dragged();
                dropOk(e, !!d && survItemFits(d, gh, slot));
              }}
              onDragLeave={(e) => e.currentTarget.classList.remove("drop-ok")}
              onDrop={(e) => {
                e.preventDefault();
                e.currentTarget.classList.remove("drop-ok");
                const d = dragged();
                if (d && survItemFits(d, gh, slot)) equip(gh, slot, d.id);
              }}
              draggable={!!it}
              onDragStart={(e) => {
                if (!it) return;
                dragRef.current = it.id;
                e.dataTransfer.setData("text/plain", it.id);
                setPopItem(null);
              }}
              title={it ? "" : `${SLOT_TEXT[slot]} — празно (пусни предмет тук или цъкни, за да видиш какво става)`}
            >
              <span className="sv-doll-icon">{it ? <img src={itemIcon(it.b, it.r)} alt="" draggable={false} /> : <SlotIcon slot={slot} />}</span>
              <small>{t ? t.name : SLOT_TEXT[slot]}</small>
            </div>
          );
        };
        const pop = popItem ? all.find((x) => x.id === popItem.id) : undefined;
        const recItems = all.filter((it) => recSel.includes(it.id) && !wornIds.has(it.id));
        const markRarity = (r: number) => {
          const ids = all.filter((it) => it.r === r && !wornIds.has(it.id)).map((it) => it.id);
          const allOn = ids.length > 0 && ids.every((id) => recSel.includes(id));
          setRecSel((sel) => (allOn ? sel.filter((id) => !ids.includes(id)) : [...new Set([...sel, ...ids])]));
        };
        const dust = profile.dust ?? 0;
        // item level of forged things = the highest difficulty open (as on the server)
        const forgeDiff = Math.max(0, ...Object.values(profile.diffs ?? {}).map((d) => d ?? 0));
        return (
          <div className="sv-gear" onClick={(e) => (e.target as HTMLElement).closest(".poe-pop, .poe-cell, .sv-doll-slot") || setPopItem(null)}>
            <div className="sv-gear-tabs">
              <button className={gearView === "equip" ? "on" : ""} onClick={() => (setGearView("equip"), setPopItem(null))}>
                🧍 Екипировка
                <small>облечи героите</small>
              </button>
              <button className={gearView === "recycle" ? "on" : ""} onClick={() => (setGearView("recycle"), setPopItem(null), setRecSel([]))}>
                ♻️ Рециклиране
                <small>ненужното → ✨ прах</small>
              </button>
              <button className={gearView === "forge" ? "on" : ""} onClick={() => (setGearView("forge"), setPopItem(null))}>
                ⚒️ Ковачница
                <small>прах → нов предмет</small>
              </button>
              <span className="sv-dust big" title="Прах — от рециклиране, харчи се в Ковачницата">
                ✨ {dust}
                <small>прах</small>
              </span>
            </div>

            {gearView === "equip" && (
              <div className="sv-equip">
                <div className="sv-equip-left">
                  <div className="sv-gear-heroes">
                    {HERO_IDS.map((h) => (
                      <button key={h} className={gh === h ? "on" : ""} onClick={() => setGearHero(h)} title={HEROES[h].name}>
                        <img src={heroIcon(h, skinOf(h), myLook(h))} alt="" />
                      </button>
                    ))}
                  </div>
                  <div className="sv-doll">
                    <div className="sv-doll-col">{(["helmet", "shoulders", "armor", "gloves", "weapon"] as SurvGearSlot[]).map(slotBox)}</div>
                    <div
                      className="sv-doll-hero"
                      onDragOver={(e) => {
                        const d = dragged();
                        dropOk(e, !!d && SURV_GEAR_SLOTS.some((sl) => survItemFits(d, gh, sl)));
                      }}
                      onDragLeave={(e) => e.currentTarget.classList.remove("drop-ok")}
                      onDrop={(e) => {
                        e.preventDefault();
                        e.currentTarget.classList.remove("drop-ok");
                        const d = dragged();
                        const sl = d && target(d);
                        if (d && sl) equip(gh, sl, d.id);
                      }}
                    >
                      <img src={heroIcon(gh, skinOf(gh), myLook(gh))} alt="" draggable={false} />
                      <b>{HEROES[gh].name}</b>
                      <small className="sv-dim">{SURV_GEAR_SLOTS.filter((sl) => worn[sl]).length}/{SURV_GEAR_SLOTS.length} слота</small>
                    </div>
                    <div className="sv-doll-col">{(["amulet", "ring1", "ring2", "pants", "boots"] as SurvGearSlot[]).map(slotBox)}</div>
                  </div>
                  {(() => {
                    // 🟢 the hero's set, always shown: bonuses, which slots wear a piece, pieces waiting in the bag
                    const mine = all.filter((it) => isSetPiece(it, gh));
                    const free = mine.filter((it) => !wornIds.has(it.id)).length;
                    return (
                      <div className="sv-set-panel">
                        {setBox(gh)}
                        <div className="sv-set-slots">
                          {SURV_GEAR_SLOTS.map((sl) => {
                            const it = all.find((x) => x.id === worn[sl]);
                            const on = !!it && isSetPiece(it, gh);
                            return (
                              <span key={sl} className={on ? "on" : ""} title={SLOT_TEXT[sl] ?? sl}>
                                {on ? "🟢" : "⚪"} {SLOT_TEXT[sl] ?? sl}
                              </span>
                            );
                          })}
                        </div>
                        <small className="sv-dim">
                          {mine.length
                            ? `Имаш ${mine.length} сетови части за ${HEROES[gh].name}${free ? ` (${free} в торбата — сложи ги)` : ""}.`
                            : `Още нямаш сетови части за ${HEROES[gh].name}.`}{" "}
                          Падат зелени 🟢 рядко (двойно по-рядко от митичните, по-често на по-висока трудност) и само за героя, с когото играеш.
                        </small>
                      </div>
                    );
                  })()}
                  <div className="sv-gear-total">
                    {Object.keys(total).length ? (
                      <>
                        <b>Общо дава:</b>{" "}
                        {Object.entries(total)
                          .map(([k, v]) => GEAR_STAT_TEXT[k]?.(Math.round(v * 100) / 100) ?? k)
                          .join(" · ")}
                      </>
                    ) : (
                      <span className="sv-dim">Нищо не носи. Влачи предмет от торбата върху героя.</span>
                    )}
                  </div>
                </div>
                <div className="sv-equip-right">
                  <div className="sv-bag-head">
                    <h3>
                      🎒 Торба <span className="sv-dim" title="Пълна торба не спира нищо: най-слабите свободни предмети (без подсилените и сетовите) се рециклират сами за прах">{all.filter((i) => !wornIds.has(i.id)).length}/{SURV_INV_MAX} в торбата · {all.filter((i) => wornIds.has(i.id)).length} облечени</span>
                    </h3>
                    <select className="sv-sort" value={bagSort} onChange={(e) => setBagSort(e.target.value as "rarity" | "level" | "slot")} title="Подредба">
                      <option value="rarity">↓ по рядкост</option>
                      <option value="level">↓ по ниво</option>
                      <option value="slot">↓ по вид</option>
                    </select>
                    <select className={`sv-sort ${bagStat ? "on" : ""}`} value={bagStat} onChange={(e) => setBagStat(e.target.value as SurvGearStat | "")} title="Покажи само предмети с този показател (най-силните първи)">
                      <option value="">🔎 всички показатели</option>
                      {(Object.keys(STAT_SHORT) as SurvGearStat[]).filter((k) => statCounts.has(k) || k === bagStat).map((k) => (
                        <option key={k} value={k}>
                          {STAT_SHORT[k]} ({statCounts.get(k) ?? 0})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sv-bag-tools">
                    <button className="sv-best" onClick={() => void equipBest()} disabled={!SURV_GEAR_SLOTS.some((sl) => !worn[sl] && freeCount(sl) > 0)} title="Слага най-добрия свободен предмет във всеки празен слот">
                      ⚡ Облечи най-доброто
                    </button>
                    <label className="sv-dim">
                      <input type="checkbox" checked={gearAll} onChange={(e) => setGearAll(e.target.checked)} /> покажи и неподходящите
                    </label>
                  </div>
                  <div className="sv-slot-chips">
                    <button className={!gearSlot ? "on" : ""} onClick={() => setGearSlot(null)}>
                      Всички
                    </button>
                    {SURV_GEAR_SLOTS.filter((sl) => sl !== "ring2").map((sl) => {
                      const n = freeCount(sl);
                      return (
                        <button key={sl} className={`${gearSlot === sl ? "on" : ""} ${n ? "" : "none"}`} onClick={() => setGearSlot(gearSlot === sl ? null : sl)} title={`${SLOT_TEXT[sl]}: ${n} свободни`}>
                          <SlotIcon slot={sl} />
                          {n > 0 && <em>{n}</em>}
                        </button>
                      );
                    })}
                  </div>
                  <div
                    className="poe-grid"
                    onDragOver={(e) => {
                      if (dragRef.current && wornSlotOf(dragRef.current)) e.preventDefault();
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      const id = dragRef.current;
                      const sl = id && wornSlotOf(id);
                      if (sl) equip(gh, sl, null);
                    }}
                  >
                    {bag.map((it) => itemCell(it, popItem?.id === it.id, false, (el) => popAt(it.id, el)))}
                    {!bag.length && (
                      <div className="sv-dim sv-empty">
                        {all.length ? "Няма свободни предмети за този слот." : "Празно. Повали бос и вземи раницата 🎒 — или изкови нещо в ⚒️ Ковачницата."}
                      </div>
                    )}
                  </div>
                  {othersWorn.length > 0 && (
                    <div className="sv-others">
                      <button className="sv-link" onClick={() => setOthersOpen(!othersOpen)}>
                        {othersOpen ? "▾" : "▸"} Носят ги други твои герои ({othersWorn.length}) — може да ги преместиш
                      </button>
                      {othersOpen && <div className="poe-grid others">{othersWorn.map((it) => itemCell(it, popItem?.id === it.id, true, (el) => popAt(it.id, el)))}</div>}
                    </div>
                  )}
                  <small className="sv-dim">Посочи предмет — какво дава и сравнение с носения · цъкни — Сложи / ♻️ · влачи върху героя · пусни носен предмет тук — сваля се</small>
                </div>
              </div>
            )}

            {gearView === "recycle" && (
              <div className="sv-recycle-view">
                <div className="sv-recycle">
                  <span>Маркирай всички:</span>
                  {[0, 1, 2, 3, 4, 5].map((r) => {
                    const n = all.filter((it) => it.r === r && !wornIds.has(it.id)).length;
                    return (
                      <button key={r} style={{ ["--rc" as string]: RARITY[r]!.color }} className="sv-rar-btn" disabled={!n} onClick={() => markRarity(r)}>
                        {RARITY[r]!.name} <small>({n})</small>
                      </button>
                    );
                  })}
                  {recSel.length > 0 && (
                    <button className="sv-dim" onClick={() => setRecSel([])}>
                      ✕ изчисти
                    </button>
                  )}
                </div>
                <small className="sv-dim">…или цъкай предмети един по един. Носените (✔) не могат да се рециклират — свали ги първо.</small>
                <div className="poe-grid">
                  {sorted.map((it) =>
                    itemCell(
                      it,
                      false,
                      wornIds.has(it.id),
                      () => {
                        if (wornIds.has(it.id)) return;
                        setRecSel((sel) => (sel.includes(it.id) ? sel.filter((x) => x !== it.id) : [...sel, it.id]));
                      },
                      recSel.includes(it.id),
                    ),
                  )}
                  {!sorted.length && <div className="sv-dim sv-empty">Торбата е празна.</div>}
                </div>
                <div className="sv-recycle-bar">
                  <span>
                    Избрани: <b>{recItems.length}</b>
                  </span>
                  <span>
                    → <b className="sv-dust">+{recItems.reduce((x, it) => x + survSalvageDust(it), 0)} ✨</b>
                  </span>
                  <small className="sv-dim">
                    {[2, 6, 16, 40, 120].map((d, r) => (
                      <span key={r}>
                        {r > 0 && " · "}
                        <b style={{ color: RARITY[r]!.color }}>{RARITY[r]!.name.toLowerCase()}</b> {d}
                      </span>
                    ))}{" "}
                    (+10% на ниво трудност)
                  </small>
                  <button className="sv-big" disabled={!recItems.length} onClick={() => salvage(recItems)}>
                    ♻️ Рециклирай
                  </button>
                </div>
              </div>
            )}

            {gearView === "forge" && (
              <div className="sv-forge">
                <div className="sv-forge-step">
                  <b>1. За кой слот да се изкове?</b>
                  <div className="sv-craft-kinds">
                    {SURV_ITEM_KINDS.map((k) => (
                      <button key={k} className={craftKind === k ? "on" : ""} onClick={() => setCraftKind(k)}>
                        <span>
                          <SlotIcon slot={k} />
                        </span>
                        <small>{KIND_TEXT[k]}</small>
                      </button>
                    ))}
                  </div>
                  {craftKind === "weapon" && (
                    <div className="sv-forge-for">
                      Оръжието е за:{" "}
                      {HERO_IDS.map((h) => (
                        <button key={h} className={gh === h ? "on" : ""} onClick={() => setGearHero(h)} title={HEROES[h].name}>
                          <img src={heroIcon(h, skinOf(h))} alt="" />
                        </button>
                      ))}
                      <b>{HEROES[gh].name}</b>
                    </div>
                  )}
                </div>
                <div className="sv-forge-step">
                  <b>2. Как да се изкове?</b> <span className="sv-dim">(по-скъпото коване дава по-редки неща)</span>
                  <div className="sv-forge-pay">
                    <span>Плащаш с:</span>
                    <button className={forgePay === "dust" ? "on" : ""} onClick={() => setForgePay("dust")}>
                      ✨ Прах <em>{dust}</em>
                    </button>
                    <button className={forgePay === "gold" ? "on" : ""} onClick={() => setForgePay("gold")}>
                      🪙 Злато <em>{profile.gold ?? 0}</em>
                    </button>
                  </div>
                  <div className="sv-craft-tiers">
                    {SURV_CRAFT.map((t, i) => {
                      const sum = t.weights.reduce((x, y) => x + y, 0);
                      const gold = forgePay === "gold";
                      const price = gold ? survCraftGold(i, forgeDiff) : t.cost;
                      const have = gold ? (profile.gold ?? 0) : dust;
                      const can = have >= price;
                      return (
                        <div key={i} className={`sv-tier ${can ? "" : "poor"}`}>
                          <b>{["🔨 Обикновено", "⚒️ Майсторско", "👑 Царско", "🟢 Сетово"][i]} коване</b>
                          {i === 3 && <small className="sv-dim">винаги сетова част за {HEROES[gh].name}</small>}
                          <div className="sv-chance-bar">
                            {t.weights.map((w, r) => (w ? <i key={r} style={{ width: `${(w / sum) * 100}%`, background: RARITY[r]!.color }} title={`${RARITY[r]!.name} ${Math.round((w / sum) * 100)}%`} /> : null))}
                          </div>
                          <small>
                            {t.weights.map((w, r) =>
                              w ? (
                                <em key={r} style={{ color: RARITY[r]!.color }}>
                                  {RARITY[r]!.name.toLowerCase()} {Math.round((w / sum) * 100)}%{" "}
                                </em>
                              ) : null,
                            )}
                          </small>
                          <button className="sv-big" disabled={!can} onClick={() => craft(gh, craftKind, i, gold)}>
                            Изкови за {price} {gold ? "🪙" : "✨"}
                          </button>
                          {!can && (
                            <small className="sv-dim">
                              не стигат {price - have} {gold ? "🪙" : "✨"}
                            </small>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
                {crafted && (
                  <div className="sv-crafted">
                    <b>3. Изкова:</b>
                    <div className="sv-crafted-item" key={crafted.id}>
                      {itemView(crafted)}
                    </div>
                    <small className="sv-dim">Отиде в торбата — сложи го в 🧍 Екипировка.</small>
                  </div>
                )}
                {forgePay === "dust" && dust < SURV_CRAFT[0]!.cost && (
                  <div className="sv-dim">
                    Нямаш достатъчно прах. Рециклирай ненужните предмети в{" "}
                    <button className="sv-link" onClick={() => setGearView("recycle")}>
                      ♻️ Рециклиране
                    </button>
                    .
                  </div>
                )}
              </div>
            )}

            {pop && popItem && (
              <div
                className={`poe-pop ${popItem.up ? "up" : ""} ${popItem.pinned ? "pinned" : ""}`}
                style={{ left: popItem.x, top: popItem.y }}
                ref={(el) => {
                  // keep the whole box on the screen (a tall one near the top / bottom edge used to be cut off)
                  if (!el) return;
                  el.style.marginTop = "0px";
                  const r = el.getBoundingClientRect();
                  const M = 8;
                  if (r.top < M) el.style.marginTop = `${M - r.top}px`;
                  else if (r.bottom > window.innerHeight - M) el.style.marginTop = `${Math.max(M - r.top, window.innerHeight - M - r.bottom)}px`;
                }}
                onMouseEnter={() => (popHoverRef.current = true)}
                onMouseLeave={() => {
                  popHoverRef.current = false;
                  setPopItem((p) => (p && !p.pinned ? null : p));
                }}
              >
                {itemView(
                  pop,
                  <div className="poe-btns">
                    {(() => {
                      const ws = wornSlotOf(pop.id);
                      if (ws) return <button onClick={() => (equip(gh, ws, null), setPopItem(null))}>Свали</button>;
                      const sl = target(pop);
                      return sl ? (
                        <button onClick={() => (equip(gh, sl, pop.id), setPopItem(null))}>
                          Сложи{sl.startsWith("ring") ? ` (${sl === "ring1" ? "лява ръка" : "дясна ръка"})` : ""}
                        </button>
                      ) : (
                        <em className="sv-dim">не става за {HEROES[gh].name}</em>
                      );
                    })()}
                    {(pop.u ?? 0) < SURV_UP_MAX && (
                      <button
                        title={`+${(pop.u ?? 0) + 1}: всички показатели +10% от основните (до +${SURV_UP_MAX})`}
                        disabled={(profile.gold ?? 0) < survUpCost(pop)}
                        onClick={() => upgrade(pop)}
                      >
                        ⬆️ +{(pop.u ?? 0) + 1} за {survUpCost(pop).toLocaleString("bg")} 🪙
                      </button>
                    )}
                    {!wornIds.has(pop.id) && (
                      <button className="sv-dim" onClick={() => salvage([pop])}>
                        ♻️ {survSalvageDust(pop)} ✨
                      </button>
                    )}
                    <button className="sv-dim" onClick={() => setPopItem(null)}>
                      ✕
                    </button>
                  </div>,
                  (() => {
                    if (wornSlotOf(pop.id)) return undefined;
                    const sl = target(pop);
                    return sl ? all.find((x) => x.id === worn[sl]) : undefined;
                  })(),
                )}
              </div>
            )}
          </div>
        );
      })()}
      {tab === "guide" && <div className="sv-guide-wrap">{guide(null)}</div>}
      {tab === "top" && (
        <div className="sv-top">
          <div className="sv-tabs small">
            <button className={topTab === "solo" ? "on" : ""} onClick={() => setTopTab("solo")}>
              Сам
            </button>
            <button className={topTab === "coop" ? "on" : ""} onClick={() => setTopTab("coop")}>
              Кооп
            </button>
            <button className={topTab === "weekly" ? "on" : ""} onClick={() => setTopTab("weekly")}>
              📅 Седмицата
            </button>
            <button className={topTab === "rush" ? "on" : ""} onClick={() => setTopTab("rush")}>
              💀 Само босове
            </button>
          </div>
          <ol>
            {(lists?.[topTab]?.top ?? []).map((r, i) => (
              <li key={r.userId} className={r.userId === myId ? "me" : ""}>
                <span className="sv-rank">{["🥇", "🥈", "🥉"][i] ?? `${i + 1}.`}</span>
                <span className="sv-top-name">{r.username}</span>
                {topTab === "rush" ? (
                  <>
                    <span>👑 {r.best} боса</span>
                    <span className="sv-dim">⏱ {fmtTime(r.kills)}</span>
                  </>
                ) : (
                  <>
                    <span>⏱ {fmtTime(r.best)}</span>
                    <span className="sv-dim">💀 {r.kills}</span>
                  </>
                )}
              </li>
            ))}
            {!lists?.[topTab]?.top.length && <li className="sv-dim">Още никой не е играл.</li>}
          </ol>
          {profile && (
            <div className="sv-stats">
              <div>
                Най-дълго: <b>{fmtTime(profile.stats.bestSeconds)}</b>
              </div>
              <div>
                Най-далечна вълна: <b>{profile.stats.bestWave ?? 0}</b>
              </div>
              <div>
                Най-високо ниво: <b>{profile.stats.bestLevel}</b>
              </div>
              <div>
                Убити общо: <b>{profile.stats.kills}</b>
              </div>
              <div>
                Повалени босове: <b>{profile.stats.bosses}</b>
              </div>
              <div>
                Игри: <b>{profile.stats.games}</b> ({profile.stats.coopGames} кооп)
              </div>
            </div>
          )}
          <h3>Бестиарий</h3>
          <div className="sv-bestiary">
            {(Object.keys(ENEMIES) as EnemyId[]).map((id) => (
              <div
                key={id}
                className="sv-beast"
                title={
                  ENEMIES[id].boss
                    ? `бос — магии:\n${(BOSS_SPELLS[id] ?? []).map(([m, n], i) => `${n}${i >= 2 ? ` (трудност ${i - 1}+)` : ""}: ${BOSS_MOVE_DESC[m]}`).join("\n")}${BOSS_ULT[id] ? `\n💀 Фаза 3: ${BOSS_ULT[id]!.name} — ${ULT_DESC[BOSS_ULT[id]!.k]}` : ""}${BOSS_TOTEMS.has(id) ? "\n🗿 Фаза 2: вдига 3 тотема — докато стоят, поема 80% по-малко" : ""}${isRelic(id) ? `\n💎 може да изпусне: ${RELICS[id].name} — ${RELICS[id].desc}` : ""}`
                    : `от ${ENEMIES[id].from < 100 ? `${ENEMIES[id].from} мин` : "събитие"}`
                }
              >
                <img src={enemyIcon(id)} alt="" />
                <span>{ENEMIES[id].name}</span>
                {(() => {
                  // 📜 how many I've killed, the damage bonus it gives and the next step
                  const n = profile?.kt?.[id] ?? 0;
                  const b = survSlayOf(n);
                  const nx = SURV_SLAY_STEPS.find(([k]) => n < k);
                  return (
                    <small className="sv-kt" title={SURV_SLAY_STEPS.map(([k, v]) => `${k} убити → +${Math.round(v * 100)}% щети срещу тях`).join("\n")}>
                      💀 {n.toLocaleString("bg-BG")}
                      {b > 0 && <b> · +{Math.round(b * 100)}% щети</b>}
                      {nx && <span className="sv-dim"> · следващо при {nx[0]}</span>}
                    </small>
                  );
                })()}
                {ENEMIES[id].boss && <small className="sv-spells">{(BOSS_SPELLS[id] ?? []).map(([, n]) => n).join(" · ")}{BOSS_ULT[id] ? ` · 💀 ${BOSS_ULT[id]!.name}` : ""}</small>}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );

  const me_ = hud?.me;
  /** ⚙️ the settings (the in-game drop-down and the pause screen share them) */
  const settingsRows = (
    <>
                  <div className="sv-set-row">
                    <b>✨ Моите ефекти</b>
                    <div className="sv-set-ctl">
                      <input type="range" min={0} max={1} step={0.05} value={fxAlpha} onChange={(e) => setFxAlpha(Number(e.target.value))} onPointerUp={(e) => e.currentTarget.blur()} />
                      <span>{Math.round(fxAlpha * 100)}%</span>
                    </div>
                    <small>По-прозрачни — за да се виждат атаките на враговете.</small>
                  </div>
                  <div className="sv-set-row">
                    <b>⚙️ Качество</b>
                    <div className="sv-seg">
                      {(["auto", "low", "high"] as const).map((q) => (
                        <button key={q} className={quality === q ? "on" : ""} onClick={() => setQuality(q)}>
                          {q === "auto" ? "Авто" : q === "low" ? "Ниско" : "Високо"}
                        </button>
                      ))}
                    </div>
                    <small>
                      {fpsView ? `Сега: ${Math.round(fpsView.fps)} кадъра/с, резолюция ${Math.round(fpsView.res * 100)}%. ` : ""}Забива ли — „Ниско“.
                    </small>
                  </div>
                  <div className="sv-set-row">
                    <b>🖼️ Графика</b>
                    <div className="sv-seg">
                      <button className={gfx === "2d" ? "on" : ""} onClick={() => setGfx("2d")}>
                        2D
                      </button>
                      <button className={gfx === "3d" ? "on" : ""} onClick={() => setGfx(canWebGL2() ? "3d" : "2d")} disabled={!canWebGL2()}>
                        3D модели
                      </button>
                    </div>
                    <small>3D е по-тежко; снаряжението личи само в 2D.</small>
                  </div>
                  {!touch && (
                    <div className="sv-set-row">
                      <b>🖱 Движение с мишката</b>
                      <div className="sv-seg">
                        {(["off", "hold", "follow"] as const).map((m) => (
                          <button key={m} className={mouseMove === m ? "on" : ""} onClick={() => setMouseMove(m)}>
                            {m === "off" ? "Изкл." : m === "hold" ? "Задържан бутон" : "Следва курсора"}
                          </button>
                        ))}
                      </div>
                      <small>Десен бутон = претъркулване. Клавишите винаги работят.</small>
                    </div>
                  )}
                  <div className="sv-set-row">
                    <b>📋 Насича ли?</b>
                    <div className="sv-seg">
                      <button onClick={() => void copyPerf()} disabled={!perfRef.current}>
                        📋 Копирай отчет
                      </button>
                    </div>
                    <small>Натисни го ДОКАТО насича и го прати в чата — показва дали е от играта, видеокартата, звука или стрийма.</small>
                    {perfText && (
                      <>
                        {perfCopied && <small className="sv-perf-ok">✓ Копирано — постави го в чата (Ctrl+V).</small>}
                        <textarea className="sv-perf-text" readOnly value={perfText} rows={8} onFocus={(e) => e.currentTarget.select()} />
                      </>
                    )}
                  </div>
                  <div className="sv-set-row">
                    <b>🔊 Звук</b>
                    <div className="sv-seg">
                      <button className={music ? "on" : ""} onClick={() => setMusic((m) => !m)}>
                        🎵 Музика {music ? "вкл." : "изкл."}
                      </button>
                      <button className={numbers ? "on" : ""} onClick={() => setNumbers((n) => !n)}>
                        🔢 Числа на щетите {numbers ? "вкл." : "изкл."}
                      </button>
                    </div>
                  </div>
    </>
  );
  const game = (
    <div
      ref={wrapRef}
      className={`sv-game ${mouseMove !== "off" ? "mouse-move" : ""}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onPointerLeave={(e) => {
        if (e.pointerType !== "mouse") return;
        inputRef.current.mouse.in = false;
        inputRef.current.mouse.down = false;
        rightWasDown.current = false;
      }}
      onContextMenu={(e) => mouseMove !== "off" && e.preventDefault()}
    >
      {gfx === "3d" && <canvas ref={canvas3dRef} className="sv-canvas3d" key="c3d" />}
      <canvas ref={canvasRef} className="sv-canvas" />
      {hud && (
        <>
          <div className="sv-xp">
            <div style={{ width: `${Math.min(100, (hud.xp / Math.max(1, hud.xpNext)) * 100)}%` }} />
            <span>Ниво {hud.level}</span>
          </div>
          {/* 🎯 (2026-12-04) the mission, wave task and event live on the side now, with a compass to their targets */}
          <QuestPanel task={hud.task} event={hud.event} mission={hud.mission} aims={hud.aims ?? {}} fmtTime={fmtTime} />
          <div className={`sv-hud-top ${offers ? "over-cards" : ""}`}>
            <div className="sv-loadout">
              <div className="sv-weapons">
                {me_?.weapons.map((w) => (
                  <div key={w.id} className={`sv-slot ${w.evo ? "evo" : ""}`} data-tip={w.evo ? `🌟 ${WEAPONS[w.id].evo.name}
${WEAPONS[w.id].evo.desc}` : `${WEAPONS[w.id].name} — ниво ${w.lvl}/8
${WEAPONS[w.id].desc}
${dmgLine(w.id, w.lvl, true)} · ${RANGE_TEXT[WEAPON_RANGE[w.id]]}
🌟 на ниво 8 + ${PASSIVES[WEAPONS[w.id].evo.passive].name}${me_.passives[WEAPONS[w.id].evo.passive] ? " ✔" : " ✘"} → ${WEAPONS[w.id].evo.name}${combosOf(w.id).map((c) => { const C = COMBOS[c]; const other = C.a === w.id ? C.b : C.a; return `
🔗 4 + ${WEAPONS[other].name} 4${me_.weapons.some((x) => x.id === other) ? " ✔" : ""} → ${C.name} · ${COMBO_SHORT[c] ?? ""}`; }).join("")}`}>
                    <img src={weaponIcon(w.id)} alt="" />
                    <span>{w.evo ? "🌟" : w.lvl}</span>
                  </div>
                ))}
              </div>
              <div className="sv-weapons">
                {me_ &&
                  (Object.entries(me_.passives) as [PassiveId, number][]).map(([id, l]) => (
                    <div key={id} className="sv-slot small" data-tip={`${PASSIVES[id].name} — ниво ${l}/${PASSIVES[id].max}
${PASSIVES[id].desc}
(всяко ниво дава толкова — сега ×${l})${WEAPON_IDS.filter((wid) => WEAPONS[wid].evo.passive === id).map((wid) => `
🌟 + ${WEAPONS[wid].name} 8${me_.weapons.some((x) => x.id === wid) ? " ✔" : ""} → ${WEAPONS[wid].evo.name}`).join("")}`}>
                      <i>{pIcon(id)}</i>
                      <span>{l}</span>
                    </div>
                  ))}
              </div>
              {me_ && Object.keys(me_.gifts ?? {}).length > 0 && (
                <div className="sv-weapons">
                  {(Object.entries(me_.gifts ?? {}) as [GiftId, number][]).map(([id, l]) => (
                    <div key={id} className="sv-slot small gift" data-tip={`${GODS[GIFTS[id].god].name}: ${GIFTS[id].name} ${l} — ${GIFTS[id].desc(l)}`} style={{ ["--god" as string]: GODS[GIFTS[id].god].color }}>
                      <i>{GIFTS[id].icon}</i>
                      <span>{l}</span>
                    </div>
                  ))}
                </div>
              )}
              {me_ && (COMBO_IDS.some((c) => comboTier(me_.weapons, c) > 0) || Object.keys(me_.tempers ?? {}).length > 0) && (
                <div className="sv-weapons">
                  {COMBO_IDS.filter((c) => comboTier(me_.weapons, c) > 0).map((c) => {
                    const t = comboTier(me_.weapons, c);
                    return (
                      <div key={c} className="sv-slot small combo" data-tip={`🔗 ${COMBOS[c].name} ${TIER_ROMAN[t]} — ${COMBOS[c].desc(t)}`}>
                        <i>{COMBOS[c].icon}</i>
                        <span>{TIER_ROMAN[t]}</span>
                      </div>
                    );
                  })}
                  {(Object.entries(me_.tempers ?? {}) as [TemperId, number][]).map(([id, n]) => (
                    <div key={id} className="sv-slot small temper" data-tip={`${TEMPERS[id].name} ${temperCount(id, n)}\n${TEMPERS[id].desc} всяка (${temperCapText(id, n)})`}>
                      <i>{TEMPERS[id].icon}</i>
                      <span>{n}</span>
                    </div>
                  ))}
                </div>
              )}
              {me_ && (me_.relics?.length ?? 0) > 0 && (
                <div className="sv-weapons">
                  {me_.relics.map((id) => (
                    <div key={id} className="sv-slot small relic" data-tip={`💎 ${RELICS[id].name} — ${RELICS[id].desc}`}>
                      <i>{RELICS[id].icon}</i>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="sv-clock">
              {hud.breakT > 0 ? (
                <b className="sv-wave next">
                  {isBossWaveIn(hud.wave + 1, !!hud.mission) ? "💀" : "⚔️"} Вълна {hud.wave + 1} след {Math.ceil(hud.breakT)}…
                </b>
              ) : (
                <b className={`sv-wave ${isBossWaveIn(hud.wave, !!hud.mission) ? "boss" : ""}`}>
                  {isBossWaveIn(hud.wave, !!hud.mission) ? "💀" : "⚔️"} Вълна {hud.wave}
                </b>
              )}
              {hordeOver(hud.level) > 0 && (
                <span className="sv-horde" title={`След ниво ${HORDE_FROM} враговете стават по-силни с всяко ниво, но пускат повече предмети`}>
                  🔥 Ордата крепне: +{4 * hordeOver(hud.level)}% живот · 🎒 повече плячка
                </span>
              )}
              {hud.breakT <= 0 && !isBossWaveIn(hud.wave, !!hud.mission) && (
                <div className="sv-wave-bar">
                  <div style={{ width: `${Math.max(0, 100 - (hud.waveT / WAVE_SECONDS) * 100)}%` }} />
                </div>
              )}
              {hud.theme && hud.breakT <= 0 && <span className="sv-theme">{hud.theme}</span>}
              <span>
                ⏱ {fmtTime(hud.t)} · 💀 {hud.kills} · 🪙 {hud.gold}
              </span>
              {hud.streak >= 10 && (
                <span className={`sv-streak ${hud.streak >= 100 ? "hot" : ""}`} key={Math.floor(hud.streak / 25)}>
                  🔥 Серия ×{hud.streak}
                </span>
              )}
              {hud.blessing && <span className="sv-bless">{BLESS_TEXT[hud.blessing]}</span>}
            </div>
            <DayDial t={hud.t} blood={!!hud.blood} />
            <div className="sv-buttons" onPointerDown={(e) => e.stopPropagation()}>
              <button
                className={`sv-settings-btn ${setOpen ? "on" : ""}`}
                onClick={() => {
                  setSetOpen((o) => !o);
                  setSetHint(false);
                  localStorage.setItem("survHintSettings", "1");
                }}
                title="Настройки: прозрачност на ефектите, качество, графика, мишка, звук"
              >
                ⚙️ Настройки
                {fpsView && <small>{Math.round(fpsView.fps)} FPS</small>}
              </button>
              {mode === "solo" && (
                <button onClick={() => setPaused(true)} title="Пауза и настройки (P / Esc)">
                  ⏸ Пауза
                </button>
              )}
              {setHint && !setOpen && !touch && (
                <div className="sv-hint-bubble" onClick={() => (setSetHint(false), localStorage.setItem("survHintSettings", "1"))}>
                  👆 Тук са настройките: колко прозрачни да са твоите атаки, качество (ако забива), 2D/3D, мишка, музика.
                </div>
              )}
              {setOpen && (
                <div className="sv-settings" onPointerUp={() => window.setTimeout(() => (document.activeElement as HTMLElement | null)?.blur?.(), 0)}>
                  {settingsRows}
                  <div className="sv-row">
                    <button className="sv-dim sv-set-close" onClick={() => setSetOpen(false)}>
                      Затвори (Esc)
                    </button>
                    {mode !== "solo" && (
                      <button className="sv-danger" onClick={quit}>
                        {mode === "spec" ? "👁 Спри да гледаш" : "✖ Напусни играта"}
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
          {hud.boss && (
            <div className="sv-boss">
              <span>💀 {hud.boss.name}</span>
              <div>
                <div style={{ width: `${Math.max(0, (hud.boss.hp / hud.boss.max) * 100)}%` }} />
              </div>
            </div>
          )}
          {hud.team.length > 1 && (
            <div className="sv-team">
              {hud.team.map((p) => (
                <div key={p.uid} className={`sv-mate ${p.dead ? "dead" : ""} ${p.gone ? "gone" : ""}`}>
                  <img src={heroIcon(p.hero)} alt="" />
                  <span>{p.name}</span>
                  <div className="sv-mate-hp">
                    <div style={{ width: `${p.dead ? 0 : (p.hp / p.maxHp) * 100}%` }} />
                  </div>
                  {p.dead && <i>🪦</i>}
                </div>
              ))}
            </div>
          )}
          {me_ && mode !== "spec" && (
            <div className="sv-abilities">
              {(me_.bag ?? []).length > 0 && (
                <button className="sv-ability sv-cons" {...tapButton(() => inputRef.current.use++)} data-tip={`🎒 [R] Използва нещо, което носиш (до 3)\n` + (me_.bag ?? []).map((k, i) => `${i === 0 ? "▶ сега: " : "после: "}${CONS[k]?.icon} ${CONS[k]?.name} — ${CONS[k]?.desc}`).join("\n")}>
                  <span>{CONS[me_.bag![0]!]?.icon}</span>
                  <small className="sv-cons-more">
                    {(me_.bag ?? []).slice(1).map((k) => CONS[k]?.icon).join("")}
                  </small>
                  <em className="sv-key">R</em>
                </button>
              )}
              <button className="sv-ability" {...tapButton(() => inputRef.current.dash++)} data-tip={`💨 [Space] Претъркулване\nСкок напред натам, накъдето вървиш — за миг не те удрят, минаваш през враговете.\nЗарежда се ${me_.relics?.includes("babakriva") ? "1,5" : "2,2"} с.`}>
                <span>💨</span>
                <em className="sv-key">␣</em>
                {me_.dashCd > 0 && <i style={{ height: `${(me_.dashCd / 2.2) * 100}%` }} />}
              </button>
              <button className={`sv-ability big ${me_.skillCd <= 0 ? "ready" : ""}`} {...tapButton(() => inputRef.current.skill++)} data-tip={`🔮 [Q / E] ${HEROES[me_.hero].skill.name} — умението на героя\n${HEROES[me_.hero].skill.desc}\nЗарежда се ${HEROES[me_.hero].skill.cd} с (светне ли — готово е).`}>
                <span>✨</span>
                <small>{HEROES[me_.hero].skill.name}</small>
                {me_.skillCd <= 0 && <em className="sv-key">Q</em>}
                {me_.skillCd > 0 && (
                  <>
                    <i style={{ height: `${(me_.skillCd / me_.skillMax) * 100}%` }} />
                    <b>{Math.ceil(me_.skillCd)}</b>
                  </>
                )}
              </button>
            </div>
          )}
          {mode === "spec" && <div className="sv-spec">👁 Гледаш · Tab — следващия играч</div>}
          {me_?.dead && hud.team.length > 1 && <div className="sv-down">🪦 Падна! Някой от дружината трябва да застане до теб.</div>}
        </>
      )}
      {!hud && mode !== "solo" && <div className="sv-wait">Свързване с дружината…</div>}
      {joyView && (
        <div className="sv-joy" style={{ left: joyView.x - 50, top: joyView.y - 50 }}>
          <div ref={joyKnobRef} style={{ transform: `translate(${joyView.dx}px, ${joyView.dy}px)` }} />
        </div>
      )}
      {banner && (
        <div key={banner.key} className={`sv-banner k${banner.kind}`}>
          {banner.text}
        </div>
      )}
      {chest && (
        <div className="sv-chest">
          <div className="sv-chest-title">📦 Сандък!</div>
          {chest.map((t, i) => (
            <div key={i} style={{ animationDelay: `${i * 0.25}s` }}>
              {t}
            </div>
          ))}
        </div>
      )}
      {offers && (
        <div className="sv-offers" onPointerDown={(e) => e.stopPropagation()}>
          <div className="sv-offers-title">
            {offers.rk === "shop" ? (
              <>
                🛒 {MERCHANT_NAME} и каруцата му <small className="sv-dim">— „Хубави неща, чедо, няма такива по пазарите!“ Купувай с монетите от тази игра (🪙 {hud?.gold ?? 0}; каквото похарчиш, не го носиш накрая)</small>
              </>
            ) : offers.rk === "deal" ? (
              <>
                ⚖️ Кръстопът <small className="sv-dim">— всяка сделка има цена. Избери една или откажи.</small>
              </>
            ) : (
              <>⭐ Ниво {offers.level}! Избери:</>
            )}
          </div>
          <div className="sv-cards">
            {offers.offers.map((o, i) => (
              <button key={i} className={`sv-card ${o.kind === "gift" ? "gift" : ""} ${o.kind === "swap" ? "swap" : ""} ${o.kind === "deal" ? "deal" : ""} ${offers.rk === "shop" ? "shop" : ""}`} onClick={() => pick(i)} disabled={offerCost(o) > (hud?.gold ?? 0)} style={o.kind === "gift" ? { ["--god" as string]: GODS[GIFTS[o.id].god].color } : undefined}>
                <span className="sv-card-key">{i + 1}</span>
                {o.kind === "deal" ? (
                  <>
                    <span className="sv-card-emoji">{DEAL_TEXT[o.id].icon}</span>
                    <b>{DEAL_TEXT[o.id].name}</b>
                    <small className="sv-deal-price">💀 Цена: {DEAL_TEXT[o.id].price}</small>
                    <small className="sv-deal-gain">✨ Награда: {DEAL_TEXT[o.id].gain}</small>
                  </>
                ) : o.kind === "ware" ? (
                  <>
                    <span className="sv-card-emoji">{WARE_TEXT[o.id].icon}</span>
                    <b>{WARE_TEXT[o.id].name}</b>
                    {(o.id === "bundle" || o.id === "mythbox") && <span className="sv-card-lvl new">остава след играта</span>}
                    <small>{WARE_TEXT[o.id].desc}</small>
                    <span className="sv-card-price">🪙 {o.cost}</span>
                  </>
                ) : o.kind === "restock" ? (
                  <>
                    <span className="sv-card-emoji">🔄</span>
                    <b>Друга стока</b>
                    <small>„Чакай да бръкна по-надълбоко в каруцата…“ — нови 4 неща. Най-много {RESTOCK_MAX} пъти, всеки път по-скъпо.</small>
                    <span className="sv-card-price">🪙 {o.cost}</span>
                  </>
                ) : o.kind === "chest" || o.kind === "reroll" || o.kind === "banish" ? (
                  <>
                    <span className="sv-card-emoji">{o.kind === "chest" ? "📦" : o.kind === "reroll" ? "🎲" : "🚫"}</span>
                    <b>{o.kind === "chest" ? "Сандък" : o.kind === "reroll" ? "+1 ново теглене" : `Без ${WEAPONS[o.id].name}`}</b>
                    <small>
                      {o.kind === "chest"
                        ? "Отваря се веднага: еволюция, ако имаш готова, иначе 1–5 подобрения."
                        : o.kind === "reroll"
                          ? "Още едно 🎲 Пак за картите при ниво."
                          : "Това оръжие няма да ти се пада повече в тази игра — повече шанс за другите."}
                    </small>
                    <span className="sv-card-price">🪙 {o.cost}</span>
                  </>
                ) : o.kind === "buy" ? (
                  <>
                    {o.what.kind === "weapon" ? <img src={weaponIcon(o.what.id)} alt="" /> : <span className="sv-card-emoji">{o.what.kind === "passive" ? pIcon(o.what.id) : o.what.kind === "temper" ? TEMPERS[o.what.id].icon : "🍞"}</span>}
                    <b>{offerTitle(o.what)}</b>
                    <small>
                      {o.what.kind === "weapon"
                        ? o.what.lvl === 1
                          ? WEAPONS[o.what.id].desc
                          : weaponUpText(o.what.id, o.what.lvl)
                        : o.what.kind === "passive"
                          ? PASSIVES[o.what.id].desc
                          : o.what.kind === "temper"
                            ? TEMPERS[o.what.id].desc
                            : "Възстановява половината живот."}
                    </small>
                    <span className="sv-card-price">🪙 {o.cost}</span>
                  </>
                ) : o.kind === "gift" ? (
                  <>
                    <span className="sv-card-god">
                      {GODS[GIFTS[o.id].god].icon} Дар от {GODS[GIFTS[o.id].god].name}
                    </span>
                    <span className="sv-card-emoji">{GIFTS[o.id].icon}</span>
                    <b>{GIFTS[o.id].name}</b>
                    <span className={`sv-card-lvl ${o.lvl === 1 ? "new" : ""}`}>{o.lvl === 1 ? "Ново!" : `Ниво ${o.lvl}`}</span>
                    <small>{GIFTS[o.id].desc(o.lvl)}</small>
                  </>
                ) : o.kind === "swap" ? (
                  <>
                    <span className="sv-card-swap">
                      <img src={weaponIcon(o.from)} alt="" /> 🔁 <img src={weaponIcon(o.id)} alt="" />
                    </span>
                    <b>{WEAPONS[o.id].name}</b>
                    <span className="sv-card-lvl new">Ниво {o.lvl} · 🪙 {o.cost}</span>
                    <small>
                      Сменя <b>{WEAPONS[o.from].name}</b> (ниво {o.lvl}) с друга случайна магия на същото ниво. {WEAPONS[o.id].desc}
                      {(hud?.gold ?? 0) < o.cost ? " — не стига златото." : ""}
                    </small>
                  </>
                ) : o.kind === "weapon" ? (
                  <img src={weaponIcon(o.id)} alt="" />
                ) : (
                  <span className="sv-card-emoji">{o.kind === "passive" ? pIcon(o.id) : o.kind === "temper" ? TEMPERS[o.id].icon : o.kind === "gold" ? "🪙" : "🍞"}</span>
                )}
                {(o.kind === "weapon" || o.kind === "passive" || o.kind === "temper" || o.kind === "gold" || o.kind === "heal") && (
                  <>
                    <b>{o.kind === "weapon" ? WEAPONS[o.id].name : o.kind === "passive" ? PASSIVES[o.id].name : o.kind === "temper" ? TEMPERS[o.id].name : offerTitle(o)}</b>
                    <span className={`sv-card-lvl ${(o.kind === "weapon" || o.kind === "passive") && o.lvl === 1 ? "new" : ""}`}>
                      {o.kind === "weapon" || o.kind === "passive" ? (o.lvl === 1 ? "Ново!" : `Ниво ${o.lvl}`) : o.kind === "temper" ? temperCount(o.id, o.n) : ""}
                    </span>
                    <small>
                      {o.kind === "weapon"
                        ? o.lvl === 1
                          ? WEAPONS[o.id].desc
                          : weaponUpText(o.id, o.lvl)
                        : o.kind === "passive"
                          ? `${PASSIVES[o.id].desc} (за всяко ниво, до ${PASSIVES[o.id].max})`
                          : o.kind === "temper"
                            ? `${TEMPERS[o.id].desc} (${temperCapText(o.id, o.n - 1)})`
                            : o.kind === "gold"
                            ? "Нищо ново не остана — вземи злато."
                            : "Възстановява половината живот."}
                    </small>
                  </>
                )}
                {o.kind === "weapon" && (
                  <div className="sv-card-dmg" title="без бонусите на героя (сила, предмети, дарове)">
                    {dmgLine(o.id, o.lvl)}
                    <small className={`sv-range ${WEAPON_RANGE[o.id]}`}>{RANGE_TEXT[WEAPON_RANGE[o.id]]}</small>
                  </div>
                )}
                {o.kind === "weapon" && WEAPON_ELEMENT[o.id] && <div className="sv-hl elem">{ELEMENT_TEXT[WEAPON_ELEMENT[o.id]!]}</div>}
                {/* one short line each: what + what (levels) → what you get · what it does */}
                {o.kind === "weapon" &&
                  (() => {
                    const ev = WEAPONS[o.id].evo;
                    const hasP = (me_?.passives[ev.passive] ?? 0) > 0;
                    return (
                      <div className="sv-hl evo" title={ev.desc}>
                        🌟 8 + <b className={hasP ? "own" : ""}>{pIcon(ev.passive)} {PASSIVES[ev.passive].name}</b> → <b>{ev.name}</b>
                      </div>
                    );
                  })()}
                {o.kind === "weapon" &&
                  combosOf(o.id).map((c) => {
                    const C = COMBOS[c];
                    const other = C.a === o.id ? C.b : C.a;
                    const ow = me_?.weapons.find((w) => w.id === other);
                    return (
                      <div key={c} className={`sv-hl combo ${ow ? "on" : ""}`} title={C.desc(1)}>
                        🔗 4 + <b className={ow ? "own" : ""}>{WEAPONS[other].name} 4</b> → <b>{C.name}</b> · {COMBO_SHORT[c]}
                      </div>
                    );
                  })}
                {o.kind === "passive" &&
                  WEAPON_IDS.filter((id) => WEAPONS[id].evo.passive === o.id).map((id) => {
                    const ow = me_?.weapons.find((w) => w.id === id);
                    return (
                      <div key={id} className={`sv-hl evo ${ow ? "on" : ""}`} title={WEAPONS[id].evo.desc}>
                        🌟 + <b className={ow ? "own" : ""}>{WEAPONS[id].name} 8</b> → <b>{WEAPONS[id].evo.name}</b>
                      </div>
                    );
                  })}
              </button>
            ))}
          </div>
          <div className="sv-row center">
            {offers.rk === "shop" ? (
              <button onClick={() => pick(-1)}>🚶 Тръгни си</button>
            ) : offers.rk === "deal" ? (
              <button onClick={() => pick(-1)}>✋ Откажи всички</button>
            ) : (
              <>
                <button onClick={reroll} disabled={offers.rerolls <= 0}>
                  🎲 Пак ({offers.rerolls})
                </button>
                <button onClick={() => pick(-1)}>Пропусни (+3 🪙)</button>
              </>
            )}
          </div>
        </div>
      )}
      {!offers && hud?.choosing && mode !== "solo" && hud.waiting.length > 0 && <div className="sv-wait">🃏 Избира карти: {hud.waiting.join(", ")}</div>}
      {paused && mode === "solo" && (
        <div className="sv-pause" onPointerDown={(e) => e.stopPropagation()}>
          <h3>⏸ Пауза</h3>
          <div className="sv-pause-settings">{settingsRows}</div>
          <label>
            🎵 Музика <input type="range" min={0} max={1} step={0.05} value={musicVol} onChange={(e) => setMusicVol(Number(e.target.value))} />
          </label>
          <label>
            🔊 Звуци <input type="range" min={0} max={1} step={0.05} value={sfx} onChange={(e) => setSfx(Number(e.target.value))} />
          </label>
          <details className="sv-pause-guide">
            <summary>📖 Еволюции и съчетания (кое с кое)</summary>
            {guide(me_?.weapons ?? [], me_?.passives)}
          </details>
          <div className="sv-row center">
            <button className="sv-big" onClick={() => setPaused(false)}>
              ▶ Продължи
            </button>
            <button className="sv-danger" onClick={quit}>
              ✖ Край на играта
            </button>
          </div>
        </div>
      )}
    </div>
  );

  const over = result && (
    <div className="sv-over">
      <h2>
        {endInfo?.mission?.won
          ? `🏆 Мисията е изпълнена — ${MAPS[endInfo.mission.map].name} е свободна!`
          : result.reason === "host-left"
            ? "Домакинът излезе"
            : result.reason === "stopped"
              ? "Край на играта"
              : "🪦 Паднахте!"}
      </h2>
      <div className="sv-over-stats">
        {endInfo && (
          <div>
            <span>Вълна</span>
            <b>{endInfo.wave}</b>
          </div>
        )}
        <div>
          <span>Оцеля</span>
          <b>{fmtTime(result.seconds)}</b>
        </div>
        <div>
          <span>Ниво</span>
          <b>{result.level}</b>
        </div>
        <div>
          <span>Убити</span>
          <b>{result.kills}</b>
        </div>
        {mode !== "spec" && (
          <div>
            <span>Злато</span>
            <b>🪙 +{result.goldEarned}</b>
          </div>
        )}
      </div>
      {result.record && <div className="sv-record">🏆 Нов рекорд!</div>}
      {endInfo && endInfo.dmg.length > 0 && (
        <div className="sv-dmg">
          <div className="sv-dmg-title">Щети по оръжие</div>
          {endInfo.dmg.map(([wi, v]) => {
            const id = WEAPON_IDS[wi];
            const total = endInfo.dmg.reduce((a, [, x]) => a + x, 0) || 1;
            return (
              <div key={wi} className="sv-dmg-row">
                {id ? <img src={weaponIcon(id)} alt="" /> : <i>{wi === -3 ? "⚡" : wi === -4 ? "💎" : wi === -5 ? "🔗" : wi === -6 ? "✦" : wi === -7 ? "☣️" : "✨"}</i>}
                <span>{id ? WEAPONS[id].name : wi === -3 ? "Дарове от боговете" : wi === -4 ? "Реликви" : wi === -5 ? "Съчетания" : wi === -6 ? "Уникални сили" : wi === -7 ? "Стихийни реакции" : "Умение и други"}</span>
                <div className="sv-dmg-bar">
                  <div style={{ width: `${(v / endInfo.dmg[0]![1]) * 100}%` }} />
                </div>
                <b>{Math.round(v).toLocaleString("bg-BG")}</b>
                <small>{Math.round((v / total) * 100)}%</small>
              </div>
            );
          })}
        </div>
      )}
      {endInfo?.recap && Object.keys(endInfo.recap.by).length > 0 && !endInfo.mission?.won && (
        <div className="sv-recap">
          <div className="sv-dmg-title">💀 Какво те довърши</div>
          {endInfo.recap.killer && (
            <div className="sv-recap-killer">
              Последният удар: <b>{endInfo.recap.killer}</b>
            </div>
          )}
          <div className="sv-recap-cols">
            <div>
              <small className="sv-dim">Последните удари</small>
              <ol className="sv-recap-last">
                {[...endInfo.recap.last].reverse().map((h, i) => (
                  <li key={i}>
                    <span>{h.s}</span>
                    <b>−{h.d}</b>
                    <em>{endInfo.t !== undefined ? `${Math.max(0, endInfo.t - h.t).toFixed(1)} с преди` : ""}</em>
                  </li>
                ))}
              </ol>
            </div>
            <div>
              <small className="sv-dim">Щети по теб за цялата игра</small>
              {(() => {
                const rows = Object.entries(endInfo.recap.by).sort((a, b) => b[1] - a[1]).slice(0, 8);
                const top = rows[0]?.[1] || 1;
                return rows.map(([s2, d]) => (
                  <div key={s2} className="sv-dmg-row">
                    <span>{s2}</span>
                    <div className="sv-dmg-bar enemy">
                      <div style={{ width: `${(d / top) * 100}%` }} />
                    </div>
                    <b>{Math.round(d).toLocaleString("bg-BG")}</b>
                  </div>
                ));
              })()}
            </div>
          </div>
        </div>
      )}
      {result.newAchievements?.map((a) => (
        <div key={a} className="sv-unlock ach">
          <span>{ACH_TEXT[a].icon}</span> Подвиг: {ACH_TEXT[a].name}! <em>+{SURV_ACHIEVEMENTS.find((x) => x.id === a)?.gold} 🪙</em>
        </div>
      ))}
      {result.newDiff ? (
        <div className="sv-unlock ach">
          <span>☠️</span> Отключи трудност {result.newDiff} ({DIFF_NAMES[result.newDiff]}) на всички карти — следващата игра е на нея!
        </div>
      ) : endInfo?.mission?.won && result.profile && mode !== "spec" ? (
        (() => {
          const open = survDiffOpen(result.profile.diffs, endInfo.mission.map);
          const di = result.diffInfo;
          const played = di?.played ?? result.diff ?? 0;
          return (
            <div className="sv-unlock">
              <span>☠️</span>
              {di && !di.won
                ? ` Сървърът не я брои за победа (${di.wonSent ? `игра ${di.seconds} с` : "без победа"}) — няма нова трудност.`
                : mode === "guest" && played < open
                  ? ` Домакинът избра трудност ${played} — следваща се отключва само на най-високата ти отворена (${open}).`
                  : played < open
                    ? ` Тази игра беше на трудност ${played}, а вече имаш отворена ${open} — избрах я за следващата игра.`
                    : open >= SURV_DIFF_MAX
                      ? " Стигна най-високата трудност!"
                      : ` Нова трудност не се отвори (поискана ${String(di?.asked ?? result.diff ?? "?")}, играна ${played}, отворена ${open}) — прати ми снимка на това.`}
            </div>
          );
        })()
      ) : null}
      {result.newItems && result.newItems.length > 0 && (
        <div className="sv-loot">
          <div className="sv-dmg-title">🎒 Донесе {result.newItems.length} предмета (Снаряжение)</div>
          <div className="poe-bag">
            <div className="poe-grid">{result.newItems.map((it) => itemCell(it, false, false, () => undefined))}</div>
            {(() => {
              const it = result.newItems!.find((x) => x.id === hoverItem) ?? result.newItems![result.newItems!.length - 1]!;
              return <div className="poe-side">{itemView(it)}</div>;
            })()}
          </div>
          {result.lootCut ? <small className="sv-dim">Над лимита за една игра: {result.lootCut} обикновени предмета не се взеха</small> : null}
          {result.salvaged ? <small className="sv-dim">Торбата е пълна: най-слабите са рециклирани за {result.salvaged} ✨ прах</small> : null}
        </div>
      )}
      {result.newHeroes?.map((h) => (
        <div key={h} className="sv-unlock">
          <img src={heroIcon(h)} alt="" /> Отключи {HEROES[h].title} {HEROES[h].name}!
        </div>
      ))}
      {error && <div className="sv-error">{error}</div>}
      {failedRun && (
        <div className="sv-row center">
          <button className="sv-big" onClick={() => sendRun(failedRun, result.reason)}>
            💾 Опитай пак да запиша
          </button>
        </div>
      )}
      <div className="sv-row center sv-over-actions">
        {mode === "solo" && (
          <button className="sv-big" {...touchSafe(startSolo)}>
            🔄 Пак{missionSel ? ` (трудност ${diffNow})` : ""}
          </button>
        )}
        <button
          {...touchSafe(() => {
            sessRef.current = null;
            setResult(null);
            setPhase("menu");
            reload();
          })}
        >
          Към менюто
        </button>
      </div>
    </div>
  );

  return (
    <div className={`sv-view ${phone ? "phone" : ""}`} onMouseLeave={() => setDTip(null)}>
      {phase === "menu" ? menu : phase === "playing" ? game : over}
      {dTip && dTip.text && (
        <FloatTip at={dTip} className="sv-data-tip">
          {dTip.text}
        </FloatTip>
      )}
    </div>
  );
}

function evoFor(p: PassiveId): string {
  const ws = WEAPON_IDS.filter((id) => WEAPONS[id].evo.passive === p);
  return ws.length ? `🌟 за ${ws.map((w) => WEAPONS[w].name).join(", ")}` : "";
}
