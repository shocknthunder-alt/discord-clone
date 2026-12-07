import { useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import type { ServerDTO } from "@discord-clone/shared";
import { getAuthToken } from "../store/authStore";
import { useServerStore } from "../store/serverStore";

/**
 * 🔗 Discord bridge settings (owner only, 2026-12-07). The bridge lives on the media server (the bot
 * sits next to the SFU), so this tab talks to it over its own short-lived socket.
 */
interface Status {
  botReady: boolean;
  botName: string | null;
  inviteUrl: string | null;
  config: { enabled: boolean; voiceChannelId: string; guildId: string; discordChannelId: string } | null;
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
  const [voiceChannelId, setVoiceChannelId] = useState("");
  const [link, setLink] = useState("");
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
          setVoiceChannelId(c.voiceChannelId);
          setLink(`https://discord.com/channels/${c.guildId}/${c.discordChannelId}`);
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

  useEffect(() => {
    if (!voiceChannelId && voiceChannels[0]) setVoiceChannelId(voiceChannels[0].id);
  }, [voiceChannelId, voiceChannels]);

  function save(extra: { clear?: boolean; enabled?: boolean } = {}) {
    setBusy(true);
    setError(null);
    const on = extra.enabled ?? enabled;
    sock.current?.emit("bridge:set", { serverId: server.id, voiceChannelId, discordLink: link, enabled: on, clear: extra.clear }, (res: { status?: Status; error?: string }) => {
      setBusy(false);
      if (res.error) return setError(res.error);
      setStatus(res.status ?? null);
      if (extra.enabled !== undefined) setEnabled(extra.enabled);
    });
  }

  const ourName = voiceChannels.find((v) => v.id === status?.config?.voiceChannelId)?.name;

  return (
    <div className="bridge-tab">
      <p className="ss-note">
        Бот седи в твой Discord гласов канал и го свързва с наш гласов канал: ние чуваме тях, те чуват нас. Влиза сам само когато има хора и
        тук, и там, и излиза, когато едната страна остане празна. Носи само глас (без стриймове и камери).
      </p>

      <div className="bridge-state">
        {!status ? (
          <span>⏳ Питам гласовия сървър…</span>
        ) : !status.botReady ? (
          <span>🔴 Ботът не е свързан с Discord{status.error ? ` — ${status.error}` : ""}</span>
        ) : status.active ? (
          <span>
            🟢 Мостът е включен: <b>#{ourName ?? "?"}</b> ↔ <b>{status.discordChannelName ?? "Discord"}</b>
          </span>
        ) : (
          <span>
            ⚪ Ботът {status.botName} чака
            {status.config?.enabled ? ` — тук: ${status.ourCount}, в Discord: ${status.discordPeople.length}` : " (мостът е изключен)"}
          </span>
        )}
        {status?.discordPeople.length ? <div className="bridge-people">В Discord канала: {status.discordPeople.join(", ")}</div> : null}
        {status?.botReady && status.config && !status.guildOk && <div className="bridge-warn">Ботът не е в този Discord сървър — покани го с линка долу.</div>}
        {status?.otherServer && <div className="bridge-warn">Мостът е настроен за друг твой сървър — запазването тук го премества.</div>}
      </div>

      <label className="modal-label">Наш гласов канал</label>
      <select className="modal-input" value={voiceChannelId} onChange={(e) => setVoiceChannelId(e.target.value)}>
        {voiceChannels.map((v) => (
          <option key={v.id} value={v.id}>
            🔊 {v.name}
          </option>
        ))}
      </select>

      <label className="modal-label">Discord гласов канал (десен бутон върху канала → Copy Link)</label>
      <input className="modal-input" placeholder="https://discord.com/channels/…/…" value={link} onChange={(e) => setLink(e.target.value)} />

      <label className="bridge-check">
        <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} /> Мостът е включен
      </label>

      {error && <div className="ss-error">{error}</div>}
      <div className="ss-actions">
        <button className="ss-btn primary" disabled={busy || !link.trim() || !voiceChannelId} onClick={() => save()}>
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
