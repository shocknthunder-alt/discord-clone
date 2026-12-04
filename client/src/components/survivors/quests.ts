/**
 * 🎯 The side panel of goals (2026-12-04, owner: the mission / task / event lines up by the gold were hard to see,
 * badly explained, and nothing showed WHERE to go — the runaway chest could not be found). This file knows, for the
 * running mission, wave task and map event: how to explain it, and where its targets are in the world (for the
 * compass on the card and the big arrows the renderer draws at the screen edge).
 */
import { ENEMIES, MAP_EVENTS, type EnemyId, type MapEventId, type TaskKind } from "./content";
import { MK, type MissionView, type RView } from "./engine";

export type QuestKey = "mission" | "task" | "event";

export interface QuestState {
  task: { kind?: TaskKind; type?: string; state: number } | null;
  event: { id: MapEventId; t: number } | null;
  mission: MissionView | null;
}

export interface QuestGoal {
  key: QuestKey;
  x: number;
  y: number;
  icon: string;
  col: string;
  /** a word over the target when it is on screen */
  label?: string;
}

/** what to do, in one or two short lines, for every task kind */
export const TASK_HOW: Record<TaskKind, { icon: string; how: string }> = {
  kill: { icon: "⚔️", how: "Бий точно този вид чудовища — броят се само те." },
  nohit: { icon: "🛡️", how: "Не допускай удар: бягай, претъркулвай се (Space). Удар = броячът почва отначало." },
  gems: { icon: "💠", how: "Събирай кристалите опит, които падат от враговете." },
  pots: { icon: "🏺", how: "Около теб има стомни — следвай стрелките и ги счупи с оръжията си." },
  streak: { icon: "🔥", how: "Убивай без прекъсване — серията пада, ако спреш за няколко секунди." },
  runner: { icon: "📦", how: "Сандък на крачета бяга от теб! Следвай стрелката и го удряй, преди да се зарови (22 с)." },
  fires: { icon: "🔥", how: "Следвай стрелките към трите угаснали огнища и постой до всяко, докато се запали." },
  elite: { icon: "👑", how: "Появи се силен елит (със светещ пръстен) — следвай стрелката и го повали до края на вълната." },
};

/** what an event means and what to do about it */
export const EVENT_HOW: Record<MapEventId, { icon: string; how: string }> = {
  shrine: { icon: "🕯️", how: "Иди до оброка (стрелката) и стой в кръга, докато се напълни — благословия за всички." },
  treasure: { icon: "📦", how: "Следвай стрелката до заровеното имане. Пазят го елити — повали ги и вземи сандъка." },
  swarm: { icon: "🦇", how: "Ято прилепи минава през полето — дръж се настрана или ги изпепели за опит." },
  kukeri: { icon: "🔔", how: "Кукерите те обграждат в кръг — пробий го с претъркулване (Space), не стой в средата." },
  hail: { icon: "🌨️", how: "Тъмните сенки по земята са град, който ще падне — излез от тях навреме." },
  wisps: { icon: "✨", how: "Гони огънчетата (стрелките) — всяко дава злато, опит и малко живот. Хванеш ли всичките 5 → сандък." },
  wolfnight: { icon: "🐺", how: "Глутница вълци и върколак (елит) идват от всички страни — дръжте се заедно." },
  zadushnica: { icon: "👻", how: "Шествие от духове минава през полето — отдръпни се от пътя им." },
  bloodmoon: { icon: "🩸", how: "Враговете са с 25% по-бързи, но опитът е двоен — събирай кристали, нивата идват бързо!" },
};

export const eventName = (id: MapEventId) => MAP_EVENTS[id]?.name ?? id;

export const MISSION_HOW = [
  { icon: "🗿", title: "Разруши капищата", how: "Следвай стрелките до каменните капища и ги разбий. Пазачите им се събуждат при първия удар. Всяко капище = дарове от боговете." },
  { icon: "🌀", title: "Призови великана", how: "Порталът се отвори — следвай стрелката, застанете в него и стойте 4 секунди." },
  { icon: "💀", title: "Повали великана", how: "Великанът е тук! Пази се от ударите му и го повали за победа." },
  { icon: "🏆", title: "Победа!", how: "Мисията е изпълнена." },
];

/** the targets of the running goals in the world */
export function questGoals(v: RView, q: QuestState): QuestGoal[] {
  const out: QuestGoal[] = [];
  const t = q.task;
  if (t && t.state === 0) {
    if (t.kind === "runner") for (const e of v.enemies) if (e.type === "runchest") out.push({ key: "task", x: e.x, y: e.y, icon: "📦", col: "#ffd34d", label: "Хвани ме!" });
    if (t.kind === "pots") for (const e of v.enemies) if (e.type === "pot") out.push({ key: "task", x: e.x, y: e.y, icon: "🏺", col: "#ffb86b", label: "Счупи" });
    if (t.kind === "fires") for (const m of v.marks) if (m.kind === MK.fire && m.p < 1) out.push({ key: "task", x: m.x, y: m.y, icon: "🔥", col: "#ffb02e", label: "Запали" });
    if (t.kind === "elite") for (const e of v.enemies) if (e.elite && (!t.type || e.type === t.type) && !ENEMIES[e.type as EnemyId]?.boss) out.push({ key: "task", x: e.x, y: e.y, icon: "👑", col: "#ff8a3d", label: "Елит" });
  }
  const ev = q.event?.id;
  if (ev === "shrine") for (const m of v.marks) if (m.kind === MK.shrine) out.push({ key: "event", x: m.x, y: m.y, icon: "🕯️", col: "#ffe27a", label: "Оброк" });
  if (ev === "treasure") for (const m of v.marks) if (m.kind === MK.treasure) out.push({ key: "event", x: m.x, y: m.y, icon: "📦", col: "#ffd34d", label: "Имане" });
  if (ev === "wisps") for (const m of v.marks) if (m.kind === MK.wisp) out.push({ key: "event", x: m.x, y: m.y, icon: "✨", col: "#9fd8ff" });
  const ms = q.mission;
  if (ms) {
    if (ms.phase === 0) for (const e of v.enemies) if (e.type === "altar") out.push({ key: "mission", x: e.x, y: e.y, icon: "🗿", col: "#ffb02a", label: "Капище" });
    if (ms.phase === 1) for (const m of v.marks) if (m.kind === MK.portal) out.push({ key: "mission", x: m.x, y: m.y, icon: "🌀", col: "#c890ff", label: "Портал" });
    if (ms.phase === 2) for (const e of v.enemies) if (ENEMIES[e.type as EnemyId]?.boss) out.push({ key: "mission", x: e.x, y: e.y, icon: "💀", col: "#ff4a3a" });
  }
  return out;
}

/** for each goal kind: the direction (radians, screen) and distance to the nearest target */
export function questAims(goals: QuestGoal[], x: number, y: number): Partial<Record<QuestKey, { a: number; d: number; n: number }>> {
  const r: Partial<Record<QuestKey, { a: number; d: number; n: number }>> = {};
  for (const g of goals) {
    const d = Math.hypot(g.x - x, g.y - y);
    const cur = r[g.key];
    if (!cur || d < cur.d) r[g.key] = { a: Math.atan2(g.y - y, g.x - x), d, n: (cur?.n ?? 0) + 1 };
    else cur.n++;
  }
  return r;
}
