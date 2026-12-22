import { useEffect, useState } from "react";
import type { DmConversationDTO } from "@discord-clone/shared";
import { useServerStore } from "../store/serverStore";
import { fetchConversations } from "../api/dm.api";
import { useDmStore } from "../store/dmStore";
import { useLayoutLockStore } from "../store/layoutLockStore";
import { useVoiceStore } from "../store/voiceStore";
import { resetAllPositions } from "../utils/floatingPositions";
import MusicMiniPlayer from "./MusicMiniPlayer";
import UserBar from "./UserBar";
import VoiceStatusBar from "./VoiceStatusBar";
import { tr } from "../i18n";

export default function DmListPanel() {
  const { conversations, activeConversationId, unreadCounts, setConversations, setActiveConversation, setView } =
    useDmStore();
  const activeVoiceChannelId = useVoiceStore((s) => s.activeVoiceChannelId);
  const { locked, toggleLocked } = useLayoutLockStore();
  const unreadFrom = useDmStore((s) => s.unreadFrom);
  const online = useServerStore((s) => s.onlineUserIds);
  const [query, setQuery] = useState("");

  useEffect(() => {
    fetchConversations().then(setConversations).catch(console.error);
  }, [setConversations]);

  return (
    <div className="channel-sidebar">
      <div className="channel-sidebar-scroll">
        <div className="channel-sidebar-header">
          <button className="server-settings-button" onClick={() => setView("servers")} title={tr("Обратно към сървърите", "Back to servers")}>
            ←
          </button>
          <h2>{tr("Лични съобщения", "Direct Messages")}</h2>
          <button
            className="server-settings-button"
            onClick={toggleLocked}
            title={locked ? tr("Отключи (позволи местене с влачене)", "Unlock layout (allow drag-reordering)") : tr("Заключи (без местене)", "Lock layout (prevent drag-reordering)")}
          >
            {locked ? "🔒" : "🔓"}
          </button>
          {!locked && (
            <button
              className="server-settings-button"
              onClick={() => {
                if (window.confirm(tr("Да върна ли всички преместени икони и бутони на местата им?", "Reset all moved icons/buttons back to their default positions?"))) {
                  resetAllPositions();
                  window.location.reload();
                }
              }}
              title={tr("Върни иконите на местата им", "Reset icon positions")}
            >
              ↺
            </button>
          )}
        </div>

        {conversations.length === 0 && (
          <div style={{ padding: 16, fontSize: 13, color: "var(--t-3)" }}>
            {tr("Още няма разговори. Цъкни с десен бутон на някого в гласов канал, за да му пишеш или да му се обадиш.", "No conversations yet. Right-click someone in a voice channel to message or call them.")}
          </div>
        )}

        {conversations.length > 3 && (
          <input
            className="dm-search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={tr("🔎 Търси разговор…", "🔎 Find a conversation…")}
          />
        )}

        {(() => {
          const q = query.trim().toLowerCase();
          const shown = conversations.filter((c) => !q || c.otherUser.username.toLowerCase().includes(q));
          const unread = shown
            .filter((c) => (unreadCounts[c.id] ?? 0) > 0)
            .sort((a, b) => (unreadFrom[b.id]?.at ?? 0) - (unreadFrom[a.id]?.at ?? 0));
          const rest = shown.filter((c) => !((unreadCounts[c.id] ?? 0) > 0));
          const row = (conversation: DmConversationDTO) => {
            const count = unreadCounts[conversation.id] ?? 0;
            const u = conversation.otherUser;
            const preview = unreadFrom[conversation.id]?.preview;
            return (
              <div
                key={conversation.id}
                className={`channel-item dm-row ${conversation.id === activeConversationId ? "active" : ""} ${count > 0 ? "unread" : ""}`}
                onClick={() => setActiveConversation(conversation.id)}
              >
                <span className="dm-row-avatar">
                  {u.avatarUrl ? (
                    <img className="dm-list-avatar" src={u.avatarUrl} alt="" />
                  ) : (
                    <span className="dm-list-avatar placeholder">{u.username.slice(0, 2).toUpperCase()}</span>
                  )}
                  <span className={`dm-row-presence ${online.has(u.id) ? "on" : ""}`} />
                </span>
                <span className="dm-row-text">
                  <span className="dm-row-name">{u.username}</span>
                  {count > 0 && (
                    <span className="dm-row-preview">{preview || tr("Ново съобщение", "New message")}</span>
                  )}
                </span>
                {count > 0 && <span className="unread-badge dm-row-badge">{count > 99 ? "99+" : count}</span>}
              </div>
            );
          };
          return (
            <>
              {unread.length > 0 && (
                <div className="dm-section-title unread">
                  ● {tr("Непрочетени", "Unread")} · {unread.length}
                </div>
              )}
              {unread.map(row)}
              {unread.length > 0 && rest.length > 0 && (
                <div className="dm-section-title">{tr("Всички разговори", "All conversations")}</div>
              )}
              {rest.map(row)}
              {q && shown.length === 0 && (
                <div style={{ padding: 16, fontSize: 13, color: "var(--t-3)" }}>{tr("Няма такъв разговор.", "No such conversation.")}</div>
              )}
            </>
          );
        })()}
      </div>

      <VoiceStatusBar />
      <MusicMiniPlayer />
      {!activeVoiceChannelId && <UserBar />}
    </div>
  );
}
