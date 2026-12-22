import { useState } from "react";
import { useDmStore, type UnreadSender } from "../store/dmStore";
import { openDmConversation } from "./DmToasts";
import { isRunning, todaysEvent, upcomingOf, useEventsStore } from "../store/eventsStore";
import { useServerStore } from "../store/serverStore";
import { serverMentionCount, useMentionStore } from "../store/mentionStore";
import { isServerMuted, useMuteStore } from "../store/muteStore";
import MuteMenu from "./MuteMenu";
import { useReorderable } from "../utils/useReorderable";
import CreateServerModal from "./CreateServerModal";
import DraggableIcon from "./DraggableIcon";
import { useNow } from "./eventUtils";
import JoinServerModal from "./JoinServerModal";
import { tr } from "../i18n";
import { iconFor, useServerIconOverrides } from "../utils/personalLooks";

const DEFAULT_SIDEBAR_ACTION_ORDER = ["create", "join"];

export default function ServerSidebar() {
  const { servers, activeServerId, setActiveServer } = useServerStore();
  const { view, setView, unreadCounts } = useDmStore();
  const [mode, setMode] = useState<"none" | "create" | "join">("none");
  const { order, moveItem } = useReorderable("sidebarActions", DEFAULT_SIDEBAR_ACTION_ORDER);

  const events = useEventsStore((s) => s.events);
  const mentions = useMentionStore();
  const mutes = useMuteStore();
  const iconOverrides = useServerIconOverrides();
  const [muteMenu, setMuteMenu] = useState<{ id: string; name: string; x: number; y: number } | null>(null);
  useNow(60_000);

  const totalUnread = Object.values(unreadCounts).reduce((sum, n) => sum + n, 0);
  const unreadFrom = useDmStore((s) => s.unreadFrom);
  const conversations = useDmStore((s) => s.conversations);
  const unreadSenders = Object.entries(unreadCounts)
    .filter(([, n]) => n > 0)
    .map(([id, count]) => {
      const other = conversations.find((c) => c.id === id)?.otherUser;
      const from: UnreadSender | null =
        unreadFrom[id] ?? (other ? { name: other.username, avatarUrl: other.avatarUrl ?? null, preview: "", at: 0 } : null);
      return from ? { id, count, from } : null;
    })
    .filter((x): x is { id: string; count: number; from: UnreadSender } => !!x)
    .sort((a, b) => b.from.at - a.from.at)
    .slice(0, 5);

  const actionButtons: Record<string, React.ReactNode> = {
    create: (
      <button className="sidebar-action-button" onClick={() => setMode("create")}>
        {tr("Създай сървър", "Create server")}
      </button>
    ),
    join: (
      <button className="sidebar-action-button" onClick={() => setMode("join")}>
        {tr("Влез в сървър", "Join server")}
      </button>
    ),
  };

  return (
    <div className="server-sidebar">
      <div className={`server-icon-wrap dm-home ${totalUnread > 0 ? "has-unread" : ""}`}>
        <button
          className={`server-icon ${view === "dms" ? "active" : ""}`}
          title={
            totalUnread > 0
              ? tr(`Лични съобщения — ${totalUnread} непрочетени`, `Direct Messages — ${totalUnread} unread`)
              : tr("Лични съобщения", "Direct Messages")
          }
          onClick={() => setView("dms")}
        >
          <span className="dm-home-glyph">💬</span>
        </button>
        {totalUnread > 0 && <span className="server-icon-badge dm-home-badge">{totalUnread > 99 ? "99+" : totalUnread}</span>}
        {totalUnread > 0 && <span className="dm-home-label">{tr("НОВО", "NEW")}</span>}
      </div>

      {/* One avatar per person with unread messages (newest first): click = open that chat. */}
      {unreadSenders.map(({ id, count, from }) => (
        <div key={id} className="server-icon-wrap dm-unread-wrap">
          <button
            className="server-icon dm-unread-avatar"
            title={`💬 ${from.name}${from.preview ? `: ${from.preview}` : ""}`}
            onClick={() => openDmConversation(id)}
          >
            {from.avatarUrl ? <img src={from.avatarUrl} alt="" /> : <span>{from.name.slice(0, 2).toUpperCase()}</span>}
          </button>
          <span className="server-icon-badge dm-home-badge">{count > 99 ? "99+" : count}</span>
        </div>
      ))}
      {unreadSenders.length > 0 && <div className="dm-unread-sep" />}

      {servers.map((server) => {
        const today = todaysEvent(upcomingOf(events, server.id));
        const live = today ? isRunning(today) : false;
        const mentionCount = serverMentionCount(mentions, server.id);
        return (
          <div key={server.id} className="server-icon-wrap">
            <button
              className={`server-icon ${view === "servers" && server.id === activeServerId ? "active" : ""} ${isServerMuted(mutes, server.id) ? "muted" : ""}`}
              onContextMenu={(e) => {
                e.preventDefault();
                setMuteMenu({ id: server.id, name: server.name, x: e.clientX, y: e.clientY });
              }}
              title={today ? `${server.name} — ${live ? tr("тече събитие", "event running") : tr("събитие днес", "event today")}: ${today.title}` : server.name}
              onClick={() => {
                setView("servers");
                setActiveServer(server.id);
              }}
            >
              {iconFor(iconOverrides, server.id, server.iconUrl) ? <img src={iconFor(iconOverrides, server.id, server.iconUrl)!} alt="" /> : server.name.slice(0, 2).toUpperCase()}
            </button>
            {today && <span className={`server-event-dot ${live ? "live" : ""}`}>📅</span>}
            {mentionCount > 0 && (
              <span className="server-icon-badge" title={tr("Споменаха те", "You were mentioned")}>
                @{mentionCount > 99 ? "99+" : mentionCount}
              </span>
            )}
          </div>
        );
      })}

      <div className="sidebar-actions-group">
        <div className="sidebar-actions-trigger" aria-hidden>
          ⋯
        </div>
        <div className="sidebar-actions-buttons">
          {order.map((id) => (
            <DraggableIcon key={id} id={id} onDropItem={moveItem} className="sidebar-action-draggable">
              {actionButtons[id]}
            </DraggableIcon>
          ))}
        </div>
      </div>

      {servers.length === 0 && (
        <div className="join-hint">
          <div className="join-hint-arrow">↑</div>
          <div className="join-hint-text">
            <div>click</div>
            <div>here</div>
            <div>to</div>
            <div>join</div>
            <div>pepeg</div>
            <div>!!!!!</div>
          </div>
        </div>
      )}

      {muteMenu && (
        <MuteMenu kind="server" id={muteMenu.id} name={muteMenu.name} x={muteMenu.x} y={muteMenu.y} onClose={() => setMuteMenu(null)} />
      )}
      {mode === "create" && <CreateServerModal onClose={() => setMode("none")} />}
      {mode === "join" && <JoinServerModal onClose={() => setMode("none")} />}
    </div>
  );
}
