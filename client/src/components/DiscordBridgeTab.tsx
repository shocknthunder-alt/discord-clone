import { useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import type { ServerDTO } from "@discord-clone/shared";
import { getAuthToken } from "../store/authStore";
import { useServerStore } from "../store/serverStore";

/**
 * 🔗 Discord bridge settings (owner only, 2026-12-07). The bridge lives on the media server (the bot
 * sits next to the SFU), so this tab talks to it over its own short-lived socket.
 * (2026-12-09) Several pairs: the bot sits in the one with people on both sides and follows them.
 */
interface PairStatus {
  voiceChannelId: string;
  discordChannelId: string;
  discordChannelName: string | null;
  discordPeople: string[];
  ourCount: number;
  active: boolean;
}
interface Row {
  voiceChannelId: string;
  link: string;
}
interface Status {
  botReady: boolean;
  botName: string | null;
  inviteUrl: string | null;
  config: {
    enabled: boolean;
    voiceChannelId: string;
    guildId: string;
    discordChannelId: string;
    pairs?: { voiceChannelId: string; discordChannelId: string }[];
  } | null;
  /** missing on an older media server */
  pairs?: PairStatus[];
  otherServer?: boolean;
  guildOk: boolean;
  discordChannelName: string | null;
  discordPeople: string[];
  ourCount: number;
  active: boolean;
  error: string | null;
}

export default function DiscordBridgeTab({ server }: { server: ServerDTO }) {
  const voiceChannels = useServerStore((s) => s.voiceChannels).filter((v) => v.serverId === server.id);
  const sock = useRef<Socket | null>(null);
  const [status, setStatus] = useState<Status | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rows, setRows] = useState<Row[]>([{ voiceChannelId: "", link: "" }]);
  const [enabled, setEnabled] = useState(true);
  const [busy, setBusy] = useState(false);
  const filled = useRef(false);

  useEffect(() => {
    const s = io(import.meta.env.VITE_MEDIA_SERVER_URL, { auth: (cb) => cb({ token: getAuthToken() }) });
    sock.current = s;
    const load = () =>
      s.emit("bridge:get", { serverId: server.id }, (res: { status?: Status; error?: string }) => {
        if (res.error) return setError(res.error);
        setStatus(res.status ?? null);
        const c = res.status?.config;
        if (c && !filled.current) {
          filled.current = true;
          const ps = c.pairs?.length ? c.pairs : [{ voiceChannelId: c.voiceChannelId, discordChannelId: c.discordChannelId }];
          setRows(ps.map((p) => ({ voiceChannelId: p.voiceChannelId, link: `https://discord.com/channels/${c.guildId}/${p.discordChannelId}` })));
          setEnabled(c.enabled);
        }
      });
    s.on("connect", load);
    s.on("connect_error", () => setError("Гласовият сървър не отговаря."));
    const t = window.setInterval(load, 4000);
    return () => {
      window.clearInterval(t);
      s.disconnect();
    };
  }, [server.id]);

  const firstVoice = voiceChannels[0]?.id ?? "";
  useEffect(() => {
    if (firstVoice && rows.some((r) => !r.voiceChannelId)) setRows((rs) => rs.map((r) => (r.voiceChannelId ? r : { ...r, voiceChannelId: firstVoice })));
  }, [firstVoice, rows]);
  const setRow = (i: number, patch: Partial<Row>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  function save(extra: { clear?: boolean; enabled?: boolean } = {}) {
    setBusy(true);
    setError(null);
    const on = extra.enabled ?? enabled;
    const list = rows.filter((r) => r.link.trim());
    const first = list[0] ?? rows[0]!;
    sock.current?.emit(
      "bridge:set",
      {
        serverId: server.id,
        voiceChannelId: first.voiceChannelId,
        discordLink: first.link,
        pairs: list.map((r) => ({ voiceChannelId: r.voiceChannelId, discordLink: r.link })),
        enabled: on,
        clear: extra.clear,
      },
      (res: { status?: Status; error?: string }) => {
      setBusy(false);
      if (res.error) return setError(res.error);
      setStatus(res.status ?? null);
      if (extra.enabled !== undefined) setEnabled(extra.enabled);
      },
    );
  }

  const nameOf = (id: string | undefined) => voiceChannels.find((v) => v.id === id)?.name;
  const live = status?.pairs?.find((p) => p.active);
  const ourName = nameOf(live?.voiceChannelId ?? status?.config?.voiceChannelId);
  const canSave = rows.some((r) => r.link.trim()) && rows.every((r) => !r.link.trim() || r.voiceChannelId);

  return (
    <div className="bridge-tab">
      <p className="ss-note">
        Бот седи в твой Discord гласов канал и го свързва с наш гласов канал: ние чуваме тях, те чуват нас. Влиза сам само когато има хора и
        тук, и там, и излиза, когато едната страна остане празна. Носи само глас (без стриймове и камери).
        <br />
        Можеш да добавиш няколко двойки канала. Discord пуска бота само в един канал наведнъж, затова той отива там, където има хора и от двете
        страни, и ги следва, ако се преместят.
      </p>

      <div className="bridge-state">
        {!status ? (
          <span>⏳ Питам гласовия сървър…</span>
        ) : !status.botReady ? (
          <span>🔴 Ботът не е свързан с Discord{status.error ? ` — ${status.error}` : ""}</span>
        ) : status.active ? (
          <span>
            🟢 Мостът е включен: <b>#{ourName ?? "?"}</b> ↔ <b>{live?.discordChannelName ?? status.discordChannelName ?? "Discord"}</b>
          </span>
        ) : (
          <span>
            ⚪ Ботът {status.botName} чака
            {status.config?.enabled ? ` — тук: ${status.ourCount}, в Discord: ${status.discordPeople.length}` : " (мостът е изключен)"}
          </span>
        )}
        {status?.pairs && status.pairs.length > 1
          ? status.pairs.map((p) => (
              <div key={p.discordChannelId} className="bridge-people">
                {p.active ? "🟢" : "⚪"} {p.discordChannelName ?? "?"} ↔ #{nameOf(p.voiceChannelId) ?? "?"} — тук: {p.ourCount}, в Discord:{" "}
                {p.discordPeople.length ? p.discordPeople.join(", ") : 0}
              </div>
            ))
          : status?.discordPeople.length
            ? <div className="bridge-people">В Discord канала: {status.discordPeople.join(", ")}</div>
            : null}
        {status?.botReady && status.config && !status.guildOk && <div className="bridge-warn">Ботът не е в този Discord сървър — покани го с линка долу.</div>}
        {status?.otherServer && <div className="bridge-warn">Мостът е настроен за друг твой сървър — запазването тук го премества.</div>}
      </div>

      <label className="modal-label">Discord гласов канал (десен бутон върху канала → Copy Link) ↔ наш гласов канал</label>
      {rows.map((r, i) => (
        <div key={i} className="bridge-row">
          <input
            className="modal-input"
            placeholder="https://discord.com/channels/…/…"
            value={r.link}
            onChange={(e) => setRow(i, { link: e.target.value })}
          />
          <span className="bridge-arrow">↔</span>
          <select className="modal-input" value={r.voiceChannelId} onChange={(e) => setRow(i, { voiceChannelId: e.target.value })}>
            {voiceChannels.map((v) => (
              <option key={v.id} value={v.id}>
                🔊 {v.name}
              </option>
            ))}
          </select>
          {rows.length > 1 && (
            <button className="ss-btn bridge-del" title="Махни реда" onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))}>
              ✕
            </button>
          )}
        </div>
      ))}
      <button
        className="ss-btn bridge-add"
        onClick={() => setRows((rs) => [...rs, { voiceChannelId: rs[rs.length - 1]?.voiceChannelId || firstVoice, link: "" }])}
      >
        ➕ Добави Discord канал
      </button>

      <label className="bridge-check">
        <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} /> Мостът е включен
      </label>

      {error && <div className="ss-error">{error}</div>}
      <div className="ss-actions">
        <button className="ss-btn primary" disabled={busy || !canSave} onClick={() => save()}>
          {busy ? "…" : "Запази"}
        </button>
        {status?.config && (
          <button className="ss-btn" disabled={busy} onClick={() => save({ enabled: !status.config!.enabled })}>
            {status.config.enabled ? "⏸ Изключи" : "▶ Включи"}
          </button>
        )}
        {status?.config && (
          <button className="ss-btn" disabled={busy} onClick={() => save({ clear: true })}>
            🗑 Махни моста
          </button>
        )}
      </div>

      {status?.inviteUrl && (
        <p className="ss-note">
          Покани бота в Discord сървъра си (трябват му View Channel, Connect, Speak):{" "}
          <a href={status.inviteUrl} target="_blank" rel="noreferrer">
            линк за поканване
          </a>
        </p>
      )}
    </div>
  );
}
