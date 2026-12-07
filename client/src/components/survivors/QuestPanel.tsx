/**
 * 🎯 The goals on the side of the screen (2026-12-04, owner): the mission, the wave task and the map event as cards
 * with a clear "what to do", progress, time and a compass that turns towards the nearest target (+ distance).
 * Click the header to fold it (localStorage `survQuestsMin`); click a card to show / hide its explanation.
 */
import { useState } from "react";
import { isPhoneGame } from "../../hooks/usePhoneGame";
import { MAP_EVENTS, type MapEventId, type TaskKind } from "./content";
import type { MissionView } from "./engine";
import { EVENT_HOW, MISSION_HOW, TASK_HOW, type QuestKey } from "./quests";

export type QuestAims = Partial<Record<QuestKey, { a: number; d: number; n: number }>>;

interface Props {
  task: { text: string; progress: number; target: number; state: number; kind?: string } | null;
  event: { id: string; t: number } | null;
  mission: MissionView | null;
  aims: QuestAims;
  fmtTime: (s: number) => string;
}

function Compass({ aim }: { aim?: { a: number; d: number; n: number } }) {
  if (!aim) return null;
  // world units → "метра" (a hero is ~40 px tall ≈ 1.8 m)
  const m = Math.max(1, Math.round(aim.d / 22));
  const near = aim.d < 160;
  return (
    <div className={`sv-q-compass ${near ? "near" : ""}`} title={aim.n > 1 ? `Най-близката от ${aim.n} цели` : "Посоката към целта"}>
      <svg viewBox="-12 -12 24 24">
        <path d="M11 0 L2 -7.5 L2 -3 L-9 -3 L-9 3 L2 3 L2 7.5 Z" transform={`rotate(${(aim.a * 180) / Math.PI})`} />
      </svg>
      <span>{near ? "тук!" : `${m} м`}</span>
      {aim.n > 1 && <em>×{aim.n}</em>}
    </div>
  );
}

export function QuestPanel({ task, event, mission, aims, fmtTime }: Props) {
  // 📱 folded at first on a phone (it covered half the screen); the player's own choice wins
  const [min, setMin] = useState(() => {
    const v = localStorage.getItem("survQuestsMin");
    return v === null ? isPhoneGame() : v === "1";
  });
  const [closed, setClosed] = useState<Record<string, boolean>>({});
  const toggle = (k: string) => setClosed((c) => ({ ...c, [k]: !c[k] }));
  const ev = event && MAP_EVENTS[event.id as MapEventId] ? (event.id as MapEventId) : null;
  const count = (mission && mission.phase < 3 ? 1 : 0) + (task ? 1 : 0) + (ev ? 1 : 0);
  if (!count && !mission) return null;
  const mh = mission ? MISSION_HOW[Math.min(3, mission.phase)]! : null;
  const th = task?.kind ? TASK_HOW[task.kind as TaskKind] : undefined;
  return (
    <div className={`sv-quests ${min ? "min" : ""}`} onPointerDown={(e) => e.stopPropagation()}>
      <button
        className="sv-q-head"
        onClick={() => {
          setMin((v) => !v);
          localStorage.setItem("survQuestsMin", min ? "0" : "1");
        }}
        title={min ? "Покажи целите" : "Скрий целите"}
      >
        🎯 Цели {min && count > 0 && <b>{count}</b>} <span>{min ? "◀" : "▶"}</span>
      </button>
      {!min && (
        <>
          {mission && mh && (
            <div className={`sv-q card-mission ph${mission.phase}`} onClick={() => toggle("m")}>
              <div className="sv-q-top">
                <i>{mh.icon}</i>
                <div className="sv-q-title">
                  <small>Мисия</small>
                  <b>{mh.title}</b>
                </div>
                <Compass aim={aims.mission} />
              </div>
              {mission.phase === 0 && (
                <div className="sv-q-prog">
                  <div style={{ width: `${((mission.total - mission.left) / Math.max(1, mission.total)) * 100}%` }} />
                  <span>
                    🗿 {mission.total - mission.left}/{mission.total} капища
                  </span>
                </div>
              )}
              {mission.phase < 2 && <div className="sv-q-time">⏳ Великанът идва сам след {fmtTime(mission.tLeft)}</div>}
              {!closed.m && <p className="sv-q-how">{mh.how}</p>}
            </div>
          )}
          {task && (
            <div className={`sv-q card-task ${task.state > 0 ? "done" : task.state < 0 ? "failed" : ""}`} onClick={() => toggle("t")}>
              <div className="sv-q-top">
                <i>{th?.icon ?? "🎯"}</i>
                <div className="sv-q-title">
                  <small>Задача на вълната</small>
                  <b>
                    {task.text}
                    {task.state > 0 && " ✅"}
                    {task.state < 0 && " ❌"}
                  </b>
                </div>
                {task.state === 0 && <Compass aim={aims.task} />}
              </div>
              {task.state === 0 && (
                <div className="sv-q-prog">
                  <div style={{ width: `${Math.min(100, (task.progress / Math.max(1, task.target)) * 100)}%` }} />
                  <span>
                    {task.progress}/{task.target}
                  </span>
                </div>
              )}
              {task.state > 0 && <p className="sv-q-how">Изпълнена! Наградата е твоя.</p>}
              {task.state < 0 && <p className="sv-q-how">Не стана този път — нова задача идва със следващата вълна.</p>}
              {task.state === 0 && !closed.t && th && <p className="sv-q-how">{th.how} Награда: сандък или живот + злато + опит.</p>}
            </div>
          )}
          {ev && (
            <div className={`sv-q card-event ev-${ev}`} onClick={() => toggle("e")}>
              <div className="sv-q-top">
                <i>{EVENT_HOW[ev].icon}</i>
                <div className="sv-q-title">
                  <small>Събитие</small>
                  <b>{MAP_EVENTS[ev].name}</b>
                </div>
                <Compass aim={aims.event} />
              </div>
              <div className="sv-q-time">⏳ още {Math.max(0, Math.ceil(event!.t))} с</div>
              {!closed.e && <p className="sv-q-how">{EVENT_HOW[ev].how}</p>}
            </div>
          )}
        </>
      )}
    </div>
  );
}
