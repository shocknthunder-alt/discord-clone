import { Perm, SocketEvents, hasPerm, type TextChannelDTO, type VoiceChannelDTO, type VoicePeerInfo } from "@discord-clone/shared";
import { ChannelIcon } from "./ChannelIcon";
import { useState } from "react";
import { fetchChannels, reorderChannels } from "../api/channels.api";
import { startConversationWith } from "../api/dm.api";
import { getSocket } from "../socket/socket";
import { useAuthStore } from "../store/authStore";
import { useDmStore } from "../store/dmStore";
import { useServerStore } from "../store/serverStore";
import { useLayoutLockStore } from "../store/layoutLockStore";
import { useVoiceStore, type RemotePeer } from "../store/voiceStore";
import { SELF_STREAM_KEY, useWatchStore } from "../store/watchStore";
import { isChannelUnread, useUnreadStore } from "../store/unreadStore";
import { useMentionStore } from "../store/mentionStore";
import { isMutedHere, useMuteStore } from "../store/muteStore";
import MuteMenu from "./MuteMenu";
import { useAppPrefs } from "../utils/appPrefs";
import { useMembersStore } from "../store/membersStore";
import { resetAllPositions } from "../utils/floatingPositions";
import { voiceStatusIcons } from "../utils/voiceStatus";
import { useVoiceChannel, watchStream } from "../webrtc/useVoiceChannel";
import { useSpeakingDetection } from "../webrtc/useSpeakingDetection";
import ChannelContextMenu from "./ChannelContextMenu";
import ChannelSettingsModal from "./ChannelSettingsModal";
import CreateChannelModal from "./CreateChannelModal";
import EventsSection from "./EventsSection";
import GameIcon from "./GameIcon";
import { LiveIcon } from "./HudIcons";
import MusicMiniPlayer from "./MusicMiniPlayer";
import PeerConnectionBadge from "./PeerConnectionBadge";
import ServerSettingsModal from "./ServerSettingsModal";
import UserBar from "./UserBar";
import { inviteLink } from "../utils/invite";
import VoiceChannelIcon from "./VoiceChannelIcon";
import VoiceStatusBar from "./VoiceStatusBar";
import VoicePeerContextMenu from "./VoicePeerContextMenu";
import ProfileCard from "./ProfileCard";
import { shareLabel, tr } from "../i18n";
import { useServerBanner, useServerIcon } from "../utils/personalLooks";
import AuthorName from "./AuthorName";


interface Props {
  onSelectText: () => void;
  onSelectVoice: () => void;
}

function ParticipantAvatar({ avatarUrl, name, speaking }: { avatarUrl: string | null; name: string; speaking: boolean }) {
  const className = `participant-avatar ${speaking ? "speaking" : ""}`;
  return avatarUrl ? (
    <img className={className} src={avatarUrl} alt="" />
  ) : (
    <div className={`${className} placeholder`}>{(name || "?").slice(0, 2).toUpperCase()}</div>
  );
}

const USER_DRAG_TYPE = "application/x-shmirka-user";

/** Drag a person onto another voice channel to move them (needs "move members"). */
function userDragProps(userId: string | null | undefined, canMove: boolean) {
  if (!canMove || !userId) return {};
  return {
    draggable: true,
    onDragStart: (e: React.DragEvent) => {
      e.stopPropagation();
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData(USER_DRAG_TYPE, userId);
      (e.currentTarget as HTMLElement).classList.add("dragging");
    },
    onDragEnd: (e: React.DragEvent) => (e.currentTarget as HTMLElement).classList.remove("dragging"),
  };
}

/** The game icon (or 🎮) next to someone in a voice channel who is playing something (desktop app). */
function PlayingIcon({ userId }: { userId: string | undefined }) {
  return <GameIcon userId={userId} className="participant-playing" />;
}

function ParticipantRow({
  peer,
  onContextMenu,
  onWatch,
  canMove,
}: {
  peer: RemotePeer;
  onContextMenu: (e: React.MouseEvent, peer: RemotePeer) => void;
  onWatch: (socketId: string) => void;
  canMove: boolean;
}) {
  const speaking = useSpeakingDetection(peer.audioStream, !peer.isMuted);
  const watching = useWatchStore((s) => s.watching.has(peer.socketId));

  return (
    <div
      className="participant-row clickable"
      {...userDragProps(peer.userId, canMove)}
      onClick={(e) => onContextMenu(e, peer)}
      onContextMenu={(e) => onContextMenu(e, peer)}
    >
      <ParticipantAvatar avatarUrl={peer.avatarUrl} name={peer.username} speaking={speaking} />
      <span
        className={peer.isScreenSharing ? "participant-name streaming" : "participant-name"}
        title={peer.isScreenSharing ? `${tr("Стриймва", "Sharing")} ${shareLabel(peer.screenShareLabel)}` : undefined}
      >
        {peer.isScreenSharing && <LiveIcon size={11} />}{" "}
        {peer.userId && peer.username && !peer.isScreenSharing ? <AuthorName userId={peer.userId} name={peer.username} className="" /> : peer.username || tr("свързва се…", "connecting…")}
      </span>
      <PlayingIcon userId={peer.userId} />
      {voiceStatusIcons(peer.isMuted, peer.isDeafened) && (
        <span className="voice-status-icons"> {voiceStatusIcons(peer.isMuted, peer.isDeafened)}</span>
      )}
      {" "}
      <PeerConnectionBadge quality={peer.connectionQuality} rttMs={peer.rttMs} size={10} />
      {peer.isScreenSharing && (
        <button
          className={`participant-watch ${watching ? "watching" : ""}`}
          onClick={(e) => {
            e.stopPropagation();
            onWatch(peer.socketId);
          }}
          title={watching ? tr("Покажи стрийма", "Show the stream") : tr("Гледай стрийма", "Watch this stream")}
        >
          {watching ? "LIVE" : tr("Гледай", "Watch")}
        </button>
      )}
    </div>
  );
}

function OccupantRow({ occupant, canMove, onOpen }: { occupant: VoicePeerInfo; canMove: boolean; onOpen: (e: React.MouseEvent, userId: string) => void }) {
  return (
    <div
      className="participant-row clickable"
      {...userDragProps(occupant.userId, canMove)}
      onClick={(e) => onOpen(e, occupant.userId)}
      onContextMenu={(e) => onOpen(e, occupant.userId)}
    >
      <ParticipantAvatar avatarUrl={occupant.avatarUrl} name={occupant.username} speaking={false} />
      <span
        className={occupant.isScreenSharing ? "participant-name streaming" : "participant-name"}
        title={occupant.isScreenSharing ? `${tr("Стриймва", "Sharing")} ${shareLabel(occupant.screenShareLabel)}` : undefined}
      >
        {occupant.isScreenSharing && <LiveIcon size={11} />}{" "}
        {occupant.isScreenSharing ? occupant.username : <AuthorName userId={occupant.userId} name={occupant.username} className="" />}
      </span>
      <PlayingIcon userId={occupant.userId} />
      {voiceStatusIcons(occupant.isMuted, occupant.isDeafened) && (
        <span className="voice-status-icons"> {voiceStatusIcons(occupant.isMuted, occupant.isDeafened)}</span>
      )}
    </div>
  );
}

/** "Покани приятел": copies https://…/invite/<code> (opening it logs in / registers and joins). */
function InviteRow({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    const link = inviteLink(code);
    try {
      await navigator.clipboard.writeText(link);
    } catch {
      window.prompt(tr("Копирай линка:", "Copy the link:"), link);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }
  return (
    <button className="invite-row" onClick={() => void copy()} title={inviteLink(code)}>
      {copied ? tr("✓ Линкът е копиран — прати го на приятел", "✓ Link copied — send it to a friend") : tr("🔗 Покани приятел (копирай линк)", "🔗 Invite a friend (copy link)")}
    </button>
  );
}

const GAME_TYPES = new Set(["trivia", "draw", "blocks", "match", "survivors", "bat"]);
const isGameChannel = (type: string | undefined) => !!type && GAME_TYPES.has(type);

export default function ChannelList({ onSelectText, onSelectVoice }: Props) {
  const [gamesOpen, setGamesOpen] = useState(() => localStorage.getItem("gamesSectionOpen") !== "0");
  const toggleGames = () =>
    setGamesOpen((o) => {
      localStorage.setItem("gamesSectionOpen", o ? "0" : "1");
      return !o;
    });
  const { servers, activeServerId, textChannels, voiceChannels, activeTextChannelId, setActiveTextChannel, setChannels } =
    useServerStore();
  const { activeVoiceChannelId, peers, isScreenSharing, isMuted, isDeafened, localStream, channelOccupants } =
    useVoiceStore();
  const currentAvatarUrl = useAuthStore((s) => s.user?.avatarUrl) ?? null;
  const unreadMarkers = useAppPrefs((s) => s.unreadMarkers);
  const unreadIconDot = useAppPrefs((s) => s.unreadIconDot);
  const unreadLatest = useUnreadStore((s) => s.latest);
  const unreadSeen = useUnreadStore((s) => s.seen);
  const unread = { latest: unreadLatest, seen: unreadSeen };
  const mentionCounts = useMentionStore((s) => s.counts);
  const mutes = useMuteStore();
  const [muteMenu, setMuteMenu] = useState<{ id: string; name: string; x: number; y: number } | null>(null);
  const selfWatching = useWatchStore((s) => s.watching.has(SELF_STREAM_KEY));
  const localScreenStream = useVoiceStore((s) => s.localScreenStream);
  const selfSpeaking = useSpeakingDetection(localStream, !isMuted);
  // my own ping to the voice server, next to my name like everyone else's
  const selfRtt = useVoiceStore((s) => s.localRttMs);
  const selfQuality = useVoiceStore((s) => s.connectionQuality);
  const { joinVoiceChannel, leaveVoiceChannel } = useVoiceChannel();
  const { setView, setActiveConversation, upsertConversation } = useDmStore();
  const currentUserId = useAuthStore((s) => s.user?.id);
  const currentUsername = useAuthStore((s) => s.user?.username) ?? tr("Ти", "You");
  const [showServerSettings, setShowServerSettings] = useState(false);
  const [contextMenu, setContextMenu] = useState<{ socketId: string; x: number; y: number } | null>(null);
  const [userCard, setUserCard] = useState<{ userId: string; x: number; y: number } | null>(null);
  const cardMember = useMembersStore((s) => (userCard ? s.members.find((m) => m.userId === userCard.userId) : undefined));
  const [channelContextMenu, setChannelContextMenu] = useState<{ type: "text" | "voice"; x: number; y: number } | null>(
    null,
  );
  const [createChannelType, setCreateChannelType] = useState<"text" | "voice" | null>(null);
  const [editingChannel, setEditingChannel] = useState<
    { kind: "text"; channel: TextChannelDTO } | { kind: "voice"; channel: VoiceChannelDTO } | null
  >(null);
  const { locked } = useLayoutLockStore();
  const [drag, setDrag] = useState<{ kind: "text" | "voice"; id: string } | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  const activeServer = servers.find((s) => s.id === activeServerId);
  const headerBanner = useServerBanner(activeServer?.id, activeServer?.bannerUrl);
  const headerIcon = useServerIcon(activeServer?.id, activeServer?.iconUrl);
  const myPerms = useMembersStore((s) => (s.serverId === activeServerId ? s.myPermissions : 0));
  const reallyOwner = activeServer?.ownerId === currentUserId;
  // "isOwner" here means "may manage channels" (a rank permission since ranks exist).
  const isOwner = reallyOwner || hasPerm(myPerms, Perm.MANAGE_CHANNELS);
  const canOpenServerSettings =
    reallyOwner || hasPerm(myPerms, Perm.MANAGE_SERVER) || hasPerm(myPerms, Perm.MANAGE_ROLES) || hasPerm(myPerms, Perm.KICK_MEMBERS);
  const canMove = reallyOwner || hasPerm(myPerms, Perm.MOVE_MEMBERS);
  const [userDropId, setUserDropId] = useState<string | null>(null);

  function userDropProps(voiceChannelId: string) {
    if (!canMove) return {};
    const isUserDrag = (e: React.DragEvent) => Array.from(e.dataTransfer.types).includes(USER_DRAG_TYPE);
    return {
      onDragOverCapture: (e: React.DragEvent) => {
        if (!isUserDrag(e)) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        if (userDropId !== voiceChannelId) setUserDropId(voiceChannelId);
      },
      onDragLeave: (e: React.DragEvent) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setUserDropId((c) => (c === voiceChannelId ? null : c));
      },
      onDropCapture: (e: React.DragEvent) => {
        if (!isUserDrag(e)) return;
        e.preventDefault();
        e.stopPropagation();
        setUserDropId(null);
        const userId = e.dataTransfer.getData(USER_DRAG_TYPE);
        if (userId) getSocket()?.emit(SocketEvents.VoiceMoveMember, { userId, voiceChannelId });
      },
    };
  }


  // Moves the dragged channel to the position of the one it was dropped on. Applied locally
  // right away, then saved; a failed save just refetches the server's real order.
  async function moveChannel(kind: "text" | "voice", draggedId: string, targetId: string) {
    if (!activeServer || draggedId === targetId) return;
    const list = kind === "text" ? textChannels : voiceChannels;
    const ids = list.map((c) => c.id);
    const from = ids.indexOf(draggedId);
    const to = ids.indexOf(targetId);
    if (from === -1 || to === -1) return;
    ids.splice(to, 0, ids.splice(from, 1)[0]);

    const byId = new Map(list.map((c) => [c.id, c]));
    const reordered = ids.map((id, position) => ({ ...byId.get(id)!, position }));
    if (kind === "text") setChannels(reordered as TextChannelDTO[], voiceChannels);
    else setChannels(textChannels, reordered as VoiceChannelDTO[]);

    try {
      await reorderChannels(activeServer.id, kind, ids);
    } catch {
      const fresh = await fetchChannels(activeServer.id);
      setChannels(fresh.textChannels, fresh.voiceChannels);
    }
  }

  function dragProps(kind: "text" | "voice", id: string) {
    if (!isOwner) return {};
    return {
      draggable: true,
      onDragStart: (e: React.DragEvent) => {
        e.dataTransfer.effectAllowed = "move";
        setDrag({ kind, id });
      },
      onDragOver: (e: React.DragEvent) => {
        if (drag?.kind !== kind) return;
        e.preventDefault();
        setDragOverId(id);
      },
      onDragLeave: () => setDragOverId((current) => (current === id ? null : current)),
      onDrop: (e: React.DragEvent) => {
        e.preventDefault();
        if (drag?.kind === kind) void moveChannel(kind, drag.id, id);
        setDrag(null);
        setDragOverId(null);
      },
      onDragEnd: () => {
        setDrag(null);
        setDragOverId(null);
      },
    };
  }

  async function handleVoiceClick(voiceChannelId: string) {
    if (activeVoiceChannelId === voiceChannelId) {
      onSelectVoice();
      return;
    }
    if (activeVoiceChannelId) {
      leaveVoiceChannel();
    }
    await joinVoiceChannel(voiceChannelId);
    onSelectVoice();
  }

  function handlePeerContextMenu(e: React.MouseEvent, peer: RemotePeer) {
    e.preventDefault();
    if (!peer.userId) return;
    setUserCard(null);
    setContextMenu({ socketId: peer.socketId, x: e.clientX, y: e.clientY });
  }

  /** Someone in another voice channel (or me): their profile card, no call sound controls. */
  function openUserCard(e: React.MouseEvent, userId: string) {
    e.preventDefault();
    e.stopPropagation();
    setContextMenu(null);
    setUserCard({ userId, x: e.clientX, y: e.clientY });
  }

  function handleSectionContextMenu(e: React.MouseEvent, type: "text" | "voice") {
    e.preventDefault();
    if (!isOwner) return;
    setChannelContextMenu({ type, x: e.clientX, y: e.clientY });
  }

  async function goToDm(userId: string) {
    const conversation = await startConversationWith(userId);
    upsertConversation(conversation);
    setActiveConversation(conversation.id);
    setView("dms");
    return conversation;
  }

  async function handleCall(userId: string) {
    const conversation = await goToDm(userId);
    const voiceRoomId = `dm:${conversation.id}`;
    leaveVoiceChannel();
    await joinVoiceChannel(voiceRoomId);
    getSocket()?.emit(SocketEvents.DmRing, { conversationId: conversation.id });
  }

  // 🎮 Game channels live in their own folding section.
  const gameChannels = textChannels.filter((c) => isGameChannel(c.type));
  const gamesBadge = gameChannels.some(
    (c) => c.id !== activeTextChannelId && (!!mentionCounts[c.id] || (unreadMarkers && !isMutedHere(mutes, activeServerId, c.id) && isChannelUnread(unread, c.id))),
  );
  const renderTextChannel = (channel: (typeof textChannels)[number]) => {
    const fresh =
      unreadIconDot &&
      channel.id !== activeTextChannelId &&
      !isMutedHere(mutes, activeServerId, channel.id) &&
      isChannelUnread(unread, channel.id);
    return (
              <div
                key={channel.id}
                {...dragProps("text", channel.id)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setMuteMenu({ id: channel.id, name: channel.name, x: e.clientX, y: e.clientY });
                }}
                className={`channel-item ${channel.id === activeTextChannelId ? "active" : ""} ${isMutedHere(mutes, activeServerId, channel.id) ? "muted" : unreadMarkers && isChannelUnread(unread, channel.id) ? "unread" : ""} ${dragOverId === channel.id && drag?.kind === "text" ? "drag-over" : ""}`}
                title={unreadMarkers && isChannelUnread(unread, channel.id) ? tr("Има непрочетени съобщения", "Unread messages") : undefined}
                onClick={() => {
                  setActiveTextChannel(channel.id);
                  onSelectText();
                }}
              >
                <span className="channel-item-name">
                  <span className={`ch-icon-wrap ${fresh ? "has-new" : ""}`}>
                    <ChannelIcon type={channel.type} name={channel.name} />
                    {fresh && <span className="ch-new-dot" title={tr("Ново съобщение", "New message")} />}
                  </span>{" "}
                  {channel.name}
                  {isMutedHere(mutes, activeServerId, channel.id) && <span className="muted-icon" title={tr("Заглушен", "Muted")}> 🔕</span>}
                </span>
                {!!mentionCounts[channel.id] && channel.id !== activeTextChannelId && (
                  <span className="mention-badge" title={tr("Споменаха те тук", "You were mentioned here")}>
                    @{mentionCounts[channel.id]}
                  </span>
                )}
                {isOwner && (
                  <button
                    className="channel-item-settings"
                    onClick={(e) => {
                      e.stopPropagation();
                      setEditingChannel({ kind: "text", channel });
                    }}
                    title={tr("Настройки на канала", "Edit Channel")}
                  >
                    ⚙️
                  </button>
                )}
              </div>
    );
  };

  return (
    <div className="channel-sidebar">
      <div className="channel-sidebar-scroll" onDragEnd={() => setUserDropId(null)}>
        {activeServer && (
          <>
            <div className={`channel-sidebar-header ${headerBanner ? "has-banner" : ""}`}>
              {headerBanner ? (
                // The banner usually has the name in it — the text name is kept for screen readers only.
                <>
                  <img className="server-header-banner" src={headerBanner} alt={activeServer.name} title={activeServer.name} draggable={false} />
                  <h2 className="visually-hidden">{activeServer.name}</h2>
                </>
              ) : (
                <>
                  {headerIcon && <img className="server-header-icon" src={headerIcon} alt="" />}
                  <h2>{activeServer.name}</h2>
                </>
              )}
              <div className="server-header-buttons">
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
              {canOpenServerSettings && (
                <button className="server-settings-button" onClick={() => setShowServerSettings(true)} title={tr("Настройки на сървъра", "Server settings")}>
                  ⚙️
                </button>
              )}
              </div>
            </div>
            <InviteRow code={activeServer.inviteCode} />

            <EventsSection />

            <div onContextMenu={(e) => handleSectionContextMenu(e, "text")}>
              <div className="channel-section">{tr("Текстови канали", "Text Channels")}</div>
              {textChannels.filter((c) => !isGameChannel(c.type)).map(renderTextChannel)}
            </div>

            {gameChannels.length > 0 && (
              <div className="games-section">
                <button
                  className={`channel-section games-section-toggle ${gamesOpen ? "open" : ""}`}
                  onClick={toggleGames}
                  aria-expanded={gamesOpen}
                  title={gamesOpen ? tr("Скрий игрите", "Hide the games") : tr("Покажи игрите", "Show the games")}
                >
                  <span className="games-chevron">▸</span> <span className="games-title">🎮 <span className="games-title-text">{tr("Игри", "Games")}</span></span> <span className="games-count">({gameChannels.length})</span>
                  {!gamesOpen && gamesBadge && <span className="games-dot" />}
                </button>
                {gameChannels.filter((c) => gamesOpen || c.id === activeTextChannelId).map(renderTextChannel)}
              </div>
            )}

            <div onContextMenu={(e) => handleSectionContextMenu(e, "voice")}>
              <div className="channel-section">{tr("Гласови канали", "Voice Channels")}</div>
              {voiceChannels.map((channel) => {
                const isActive = channel.id === activeVoiceChannelId;
                const occupants = isActive ? null : channelOccupants.get(channel.id);
                const count = isActive
                  ? Array.from(peers.values()).filter((p) => p.userId).length + 1
                  : (occupants?.length ?? 0);
                return (
                  <div key={channel.id} {...userDropProps(channel.id)}>
                    <div
                      {...dragProps("voice", channel.id)}
                      className={`channel-item ${isActive ? "active" : ""} ${dragOverId === channel.id && drag?.kind === "voice" ? "drag-over" : ""} ${userDropId === channel.id ? "user-drop-target" : ""}`}
                      onClick={() => handleVoiceClick(channel.id)}
                    >
                      <span className="channel-item-name">
                        <VoiceChannelIcon /> {channel.name}
                        {activeServer?.afkChannelId === channel.id && (
                          <span className="afk-tag" title={tr("AFK канал — тук идват мълчаливите, със заглушен звук", "AFK channel — idle people land here, deafened")}>
                            💤
                          </span>
                        )}
                      </span>
                      {count > 0 && (
                        <span className="voice-count" title={`${count} ${tr("в канала", "in the channel")}`}>
                          {count}
                        </span>
                      )}
                      {isOwner && (
                        <button
                          className="channel-item-settings"
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditingChannel({ kind: "voice", channel });
                          }}
                          title={tr("Настройки на канала", "Edit Channel")}
                        >
                          ⚙️
                        </button>
                      )}
                    </div>
                    {isActive && (
                      <div className="voice-participant-list">
                        {Array.from(peers.values())
                          .filter((peer) => peer.userId)
                          .map((peer) => (
                            <ParticipantRow
                              key={peer.socketId}
                              peer={peer}
                              onContextMenu={handlePeerContextMenu}
                              onWatch={(socketId) => {
                                watchStream(socketId);
                                onSelectVoice();
                              }}
                              canMove={canMove}
                            />
                          ))}
                        <div
                          className="participant-row self clickable"
                          onClick={(e) => currentUserId && openUserCard(e, currentUserId)}
                          onContextMenu={(e) => currentUserId && openUserCard(e, currentUserId)}
                        >
                          <ParticipantAvatar avatarUrl={currentAvatarUrl} name={currentUsername} speaking={selfSpeaking} />
                          <span className={isScreenSharing ? "participant-name streaming" : "participant-name"}>
                            {isScreenSharing && <LiveIcon size={11} />}{" "}
                            {isScreenSharing ? currentUsername : <AuthorName userId={currentUserId} name={currentUsername} className="" />}
                          </span>
                          <PlayingIcon userId={currentUserId} />
                          {voiceStatusIcons(isMuted, isDeafened) && (
                            <span className="voice-status-icons"> {voiceStatusIcons(isMuted, isDeafened)}</span>
                          )}
                          {" "}
                          <PeerConnectionBadge quality={selfQuality} rttMs={selfRtt} size={10} />
                          {isScreenSharing && localScreenStream && (
                            <button
                              className={`participant-watch ${selfWatching ? "watching" : ""}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                watchStream(SELF_STREAM_KEY);
                                onSelectVoice();
                              }}
                              title={selfWatching ? tr("Покажи стрийма си", "Show your stream") : tr("Виж как изглежда стриймът ти", "Preview your stream")}
                            >
                              {selfWatching ? "LIVE" : tr("Гледай", "Watch")}
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                    {!isActive && occupants && occupants.length > 0 && (
                      <div className="voice-participant-list">
                        {occupants.map((occupant) => (
                          <OccupantRow key={occupant.socketId} occupant={occupant} canMove={canMove} onOpen={openUserCard} />
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      <VoiceStatusBar />
      <MusicMiniPlayer />
      {!activeVoiceChannelId && <UserBar />}

      {showServerSettings && activeServer && (
        <ServerSettingsModal server={activeServer} onClose={() => setShowServerSettings(false)} />
      )}

      {editingChannel?.kind === "text" && (
        <ChannelSettingsModal kind="text" channel={editingChannel.channel} onClose={() => setEditingChannel(null)} />
      )}
      {editingChannel?.kind === "voice" && (
        <ChannelSettingsModal kind="voice" channel={editingChannel.channel} onClose={() => setEditingChannel(null)} />
      )}

      {contextMenu && (
        <VoicePeerContextMenu
          socketId={contextMenu.socketId}
          x={contextMenu.x}
          y={contextMenu.y}
          onClose={() => setContextMenu(null)}
          onCall={handleCall}
          onJoinVoice={(id) => void handleVoiceClick(id)}
        />
      )}
      {userCard && cardMember && (
        <ProfileCard
          key={userCard.userId}
          member={cardMember}
          x={userCard.x}
          y={userCard.y}
          onClose={() => setUserCard(null)}
          onCall={(userId) => void handleCall(userId)}
          onJoinVoice={(id) => void handleVoiceClick(id)}
        />
      )}

      {channelContextMenu && (
        <ChannelContextMenu
          type={channelContextMenu.type}
          x={channelContextMenu.x}
          y={channelContextMenu.y}
          onClose={() => setChannelContextMenu(null)}
          onCreate={setCreateChannelType}
        />
      )}

      {muteMenu && (
        <MuteMenu
          kind="channel"
          id={muteMenu.id}
          name={muteMenu.name}
          x={muteMenu.x}
          y={muteMenu.y}
          onClose={() => setMuteMenu(null)}
          extra={
            isOwner ? (
              <button
                onClick={() => {
                  setMuteMenu(null);
                  setCreateChannelType("text");
                }}
              >
                ＋ {tr("Създай текстов канал", "Create text channel")}
              </button>
            ) : undefined
          }
        />
      )}

      {createChannelType && activeServer && (
        <CreateChannelModal
          serverId={activeServer.id}
          type={createChannelType}
          onClose={() => setCreateChannelType(null)}
        />
      )}
    </div>
  );
}
