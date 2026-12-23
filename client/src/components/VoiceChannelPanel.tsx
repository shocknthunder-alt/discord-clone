import VoiceChannelIcon from "./VoiceChannelIcon";
import MobileNavButton from "./MobileNavButton";
import { SocketEvents } from "@discord-clone/shared";
import { useEffect, useRef, useState } from "react";
import { startConversationWith } from "../api/dm.api";
import { getSocket } from "../socket/socket";
import { useAuthStore } from "../store/authStore";
import { useDmStore } from "../store/dmStore";
import { useServerStore } from "../store/serverStore";
import { isTransmitting, useVoiceStore, type RemotePeer } from "../store/voiceStore";
import { VoiceStatusBadges, VoiceStatusPill } from "./VoiceStatus";
import PeerConnectionBadge from "./PeerConnectionBadge";
import ScreenSharePlayer from "./ScreenSharePlayer";
import VoicePeerContextMenu from "./VoicePeerContextMenu";
import { stopWatchingStream, useVoiceChannel, watchStream } from "../webrtc/useVoiceChannel";
import { useSpeakingDetection } from "../webrtc/useSpeakingDetection";
import { LiveIcon } from "./HudIcons";
import StreamFrame from "./StreamFrame";
import GameIcon from "./GameIcon";
import { useMovableTile } from "../hooks/useMovableTile";
import { SELF_STREAM_KEY, useWatchStore } from "../store/watchStore";
import { closePopout, usePopoutStore } from "../webrtc/streamPopouts";
import { shareLabel, tr } from "../i18n";
import { useChannelBackground } from "../utils/personalLooks";

function TileAvatar({
  avatarUrl,
  name,
  speaking,
  isMuted,
  isDeafened,
}: {
  avatarUrl: string | null;
  name: string;
  speaking: boolean;
  isMuted: boolean;
  isDeafened: boolean;
}) {
  const className = `voice-tile-avatar ${speaking ? "speaking" : ""}`;
  return (
    <div className="voice-tile-avatar-wrap">
      {avatarUrl ? (
        <img className={className} src={avatarUrl} alt="" draggable={false} />
      ) : (
        <div className={`${className} placeholder`}>{(name || "?").slice(0, 2).toUpperCase()}</div>
      )}
      <VoiceStatusBadges isMuted={isMuted} isDeafened={isDeafened} />
    </div>
  );
}

/** Live camera picture inside a voice tile (own preview is mirrored, like a mirror). */
function TileVideo({ stream, mirrored = false }: { stream: MediaStream; mirrored?: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.srcObject = stream;
    void el.play().catch(() => {});
  }, [stream]);
  return <video ref={ref} className={`voice-tile-video ${mirrored ? "mirrored" : ""}`} autoPlay playsInline muted />;
}

/** ⤢ on a camera tile: enlarges that camera into the middle (or shrinks it back). */
function CamExpandButton({ camKey }: { camKey: string }) {
  const big = useWatchStore((s) => s.bigCams.has(camKey));
  const toggleCam = useWatchStore((s) => s.toggleCam);
  return (
    <button
      className="cam-expand"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation();
        toggleCam(camKey);
      }}
      title={big ? tr("Смали камерата", "Shrink the camera") : tr("Уголеми камерата", "Enlarge the camera")}
    >
      {big ? "⤡" : "⤢"}
    </button>
  );
}

/** An enlarged camera in the middle grid: click = fullscreen, ✕ = back to the small tile. */
function BigCamera({ stream, caption, mirrored, onClose, maxVh }: { stream: MediaStream; caption: string; mirrored: boolean; onClose: () => void; maxVh: number }) {
  const ref = useRef<HTMLVideoElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.srcObject = stream;
    void el.play().catch(() => {});
  }, [stream]);
  return (
    <div className="cam-big" ref={wrapRef} style={{ width: `min(100%, 1100px, calc(${maxVh}vh * 16 / 9))` }}>
      <video
        ref={ref}
        className={`cam-big-video ${mirrored ? "mirrored" : ""}`}
        autoPlay
        playsInline
        muted
        onClick={() => {
          if (document.fullscreenElement) void document.exitFullscreen();
          else void wrapRef.current?.requestFullscreen();
        }}
      />
      <div className="cam-big-caption">📷 {caption}</div>
      <button className="cam-big-close" onClick={onClose} title={tr("Смали обратно", "Shrink back")}>
        ✕
      </button>
    </div>
  );
}

function PeerTile({
  peer,
  onContextMenu,
}: {
  peer: RemotePeer;
  onContextMenu: (e: React.MouseEvent, peer: RemotePeer) => void;
}) {
  const speaking = useSpeakingDetection(peer.audioStream, !peer.isMuted);
  const movable = useMovableTile(`peer-${peer.userId}`);
  const watchingThis = useWatchStore((s) => s.watching.has(peer.socketId));

  return (
    <div
      ref={movable.ref}
      className={`voice-tile clickable ${movable.className} ${peer.isDeafened ? "vs-deafened" : peer.isMuted ? "vs-muted" : ""}`}
      style={movable.style}
      {...movable.handlers}
      onClick={(e) => onContextMenu(e, peer)}
      onContextMenu={(e) => onContextMenu(e, peer)}
    >
      {peer.cameraStream ? (
        <div className={`voice-tile-video-wrap ${speaking ? "speaking" : ""}`}>
          <TileVideo stream={peer.cameraStream} />
          <CamExpandButton camKey={peer.socketId} />
          <VoiceStatusBadges isMuted={peer.isMuted} isDeafened={peer.isDeafened} />
        </div>
      ) : (
        <TileAvatar avatarUrl={peer.avatarUrl} name={peer.username} speaking={speaking} isMuted={peer.isMuted} isDeafened={peer.isDeafened} />
      )}
      <div className="tile-name">
        {peer.username || tr("свързва се…", "connecting…")}
        <GameIcon userId={peer.userId} className="tile-game-icon" />
      </div>
      <VoiceStatusPill isMuted={peer.isMuted} isDeafened={peer.isDeafened} />
      <PeerConnectionBadge quality={peer.connectionQuality} rttMs={peer.rttMs} />
      {peer.isScreenSharing && (
        <>
          <div className="screen-share-label">
            <LiveIcon size={12} /> {tr("Стриймва", "Sharing")} {shareLabel(peer.screenShareLabel)}
          </div>
          {(!watchingThis || !peer.screenStream) && (
            <button
              className="screen-share-badge"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                watchStream(peer.socketId);
              }}
              title={tr("Гледай стрийма", "Watch the stream")}
            >
              {tr("Гледай стрийма", "Watch Stream")}
            </button>
          )}
        </>
      )}
    </div>
  );
}

export default function VoiceChannelPanel() {
  const screenShareNotice = useVoiceStore((s) => s.screenShareNotice);
  const { activeVoiceChannelId, peers, isScreenSharing, isMuted, isDeafened, localStream, localCameraStream } = useVoiceStore();
  const selfMovable = useMovableTile("self");
  const transmitting = useVoiceStore(isTransmitting);
  const selfSpeaking = useSpeakingDetection(localStream, transmitting);
  const voiceChannels = useServerStore((s) => s.voiceChannels);
  const channel = voiceChannels.find((c) => c.id === activeVoiceChannelId);
  const background = useChannelBackground(channel?.id, channel?.backgroundUrl);
  const currentUser = useAuthStore((s) => s.user);
  const currentUsername = currentUser?.username ?? "You";
  const { joinVoiceChannel, leaveVoiceChannel } = useVoiceChannel();
  const { setView, setActiveConversation, upsertConversation } = useDmStore();
  const [contextMenu, setContextMenu] = useState<{ socketId: string; x: number; y: number } | null>(null);
  const watching = useWatchStore((s) => s.watching);
  const pruneWatching = useWatchStore((s) => s.prune);

  const localScreenStream = useVoiceStore((s) => s.localScreenStream);
  const localScreenIsMonitor = useVoiceStore((s) => s.localScreenIsMonitor);
  // Watching your own WHOLE screen on that screen = an endless picture-in-picture (every mouse move
  // leaves a trail of copies). Hidden by default, like other apps do; "Покажи все пак" per share.
  const [mirrorOkFor, setMirrorOkFor] = useState<MediaStream | null>(null);
  const hideOwnMirror = localScreenIsMonitor && !!localScreenStream && mirrorOkFor !== localScreenStream;

  // Only the shares the viewer clicked Watch on are shown (and downloaded at all) — your own
  // too, as a muted preview. Several watched shares sit side by side.
  const streams: { key: string; stream: MediaStream; caption: string; preview: boolean; userId?: string }[] = Array.from(peers.values())
    .filter((p) => p.userId && p.screenStream)
    .map((p) => ({ key: p.socketId, stream: p.screenStream!, caption: p.username || "Live", preview: false, userId: p.userId! }));
  if (isScreenSharing && localScreenStream) {
    streams.push({ key: SELF_STREAM_KEY, stream: localScreenStream, caption: `${currentUsername} (${tr("ти", "you")})`, preview: true });
  }
  // Streams popped out into their own window don't keep an (empty) frame here — just a slim bar.
  const poppedKeys = usePopoutStore((s) => s.open);
  const watchedAll = streams.filter((s) => watching.has(s.key));
  const watched = watchedAll.filter((s) => !poppedKeys.has(s.key));
  const popped = watchedAll.filter((s) => poppedKeys.has(s.key));
  // Who is live at all (watched or not) — a watch on a share that ended is forgotten.
  const liveKey = [
    ...Array.from(peers.values())
      .filter((p) => p.userId && p.isScreenSharing)
      .map((p) => p.socketId),
    ...(isScreenSharing ? [SELF_STREAM_KEY] : []),
  ].join(",");

  useEffect(() => {
    pruneWatching(new Set(liveKey ? liveKey.split(",") : []));
  }, [liveKey, pruneWatching]);

  // Cameras someone enlarged with ⤢ join the same grid as the streams.
  const bigCams = useWatchStore((s) => s.bigCams);
  const toggleCam = useWatchStore((s) => s.toggleCam);
  const pruneCams = useWatchStore((s) => s.pruneCams);
  const cams: { key: string; stream: MediaStream; caption: string; mirrored: boolean }[] = Array.from(peers.values())
    .filter((p) => p.userId && p.cameraStream)
    .map((p) => ({ key: p.socketId, stream: p.cameraStream!, caption: p.username, mirrored: false }));
  if (localCameraStream) cams.push({ key: SELF_STREAM_KEY, stream: localCameraStream, caption: `${currentUsername} (${tr("ти", "you")})`, mirrored: true });
  const shownCams = cams.filter((c) => bigCams.has(c.key));
  const camKey = cams.map((c) => c.key).join(",");

  useEffect(() => {
    pruneCams(new Set(camKey ? camKey.split(",") : []));
  }, [camKey, pruneCams]);

  const n = watched.length + shownCams.length;
  const gridCols = n <= 1 ? 1 : n <= 4 ? 2 : 3;
  // Height budget per frame, so 2×2 / 3×N grids still fit next to the tiles below.
  // Two rows (3–4) or three rows (5+) must leave room for the people row underneath.
  const maxVh = n <= 1 ? 72 : n === 2 ? 62 : n <= 4 ? 31 : 21;

  function handlePeerContextMenu(e: React.MouseEvent, peer: RemotePeer) {
    e.preventDefault();
    if (!peer.userId) return;
    setContextMenu({ socketId: peer.socketId, x: e.clientX, y: e.clientY });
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

  return (
    <div className="main-content">
      <div className="chat-header">
        <MobileNavButton />
        <VoiceChannelIcon size={20} /> {channel?.name ?? ""}
      </div>
      <div
        className={`voice-panel ${n > 0 ? "has-streams" : ""}`}
        style={
          background
            ? {
                backgroundImage: `linear-gradient(rgba(20,21,23,0.45), rgba(20,21,23,0.6)), url(${background})`,
                backgroundSize: "cover",
                backgroundPosition: "center",
              }
            : undefined
        }
      >
        {popped.length > 0 && (
          <div className="popped-streams">
            {popped.map((s) => (
              <div key={s.key} className="popped-stream-chip">
                <span>⧉ {s.caption} — {tr("в отделен прозорец", "in a separate window")}</span>
                <button onClick={() => closePopout(s.key)} title={tr("Върни стрийма тук", "Bring the stream back here")}>
                  {tr("Върни", "Bring back")}
                </button>
                <button onClick={() => stopWatchingStream(s.key)} title={tr("Спри да гледаш", "Stop watching")}>
                  ✕
                </button>
              </div>
            ))}
          </div>
        )}
        {n > 0 && (
          <div className="stream-grid" style={{ gridTemplateColumns: `repeat(${gridCols}, minmax(0, 1fr))` }}>
            {watched.map((s) => (
              <StreamFrame key={s.key} caption={s.caption} onStop={() => stopWatchingStream(s.key)} maxVh={maxVh}>
                <div className="screen-share-viewer">
                  {s.key === SELF_STREAM_KEY && hideOwnMirror ? (
                    <div className="own-mirror-hidden">
                      <div className="own-mirror-icon">🪞</div>
                      <b>{tr("Стриймваш целия си екран", "You're streaming your entire screen")}</b>
                      <span>
                        {tr(
                          "Скрито, за да няма огледален ефект — картината се снима сама себе си и всяко движение на мишката оставя следи. Другите те виждат нормално.",
                          "Hidden to avoid the mirror effect — the picture would film itself and every mouse move leaves trails. Others see you normally.",
                        )}
                      </span>
                      <button onClick={() => setMirrorOkFor(s.stream)}>{tr("Покажи все пак", "Show anyway")}</button>
                    </div>
                  ) : (
                    <ScreenSharePlayer
                      stream={s.stream}
                      preview={s.preview}
                      popout={s.userId ? { key: s.key, nameKey: s.userId, title: s.caption } : undefined}
                    />
                  )}
                </div>
              </StreamFrame>
            ))}
            {shownCams.map((c) => (
              <BigCamera
                key={`cam-${c.key}`}
                stream={c.stream}
                caption={c.caption}
                mirrored={c.mirrored}
                maxVh={maxVh}
                onClose={() => toggleCam(c.key)}
              />
            ))}
          </div>
        )}

        <div className="voice-tiles">
          {Array.from(peers.values())
            .filter((peer) => peer.userId)
            .map((peer) => (
              <PeerTile key={peer.socketId} peer={peer} onContextMenu={handlePeerContextMenu} />
            ))}
          <div ref={selfMovable.ref} className={`voice-tile self ${selfMovable.className} ${isDeafened ? "vs-deafened" : isMuted ? "vs-muted" : ""}`} style={selfMovable.style} {...selfMovable.handlers}>
            {localCameraStream ? (
              <div className={`voice-tile-video-wrap ${selfSpeaking ? "speaking" : ""}`}>
                <TileVideo stream={localCameraStream} mirrored />
                <CamExpandButton camKey={SELF_STREAM_KEY} />
                <VoiceStatusBadges isMuted={isMuted} isDeafened={isDeafened} />
              </div>
            ) : (
              <TileAvatar avatarUrl={currentUser?.avatarUrl ?? null} name={currentUsername} speaking={selfSpeaking} isMuted={isMuted} isDeafened={isDeafened} />
            )}
            <div className="tile-name">
              {currentUsername}
              <GameIcon userId={currentUser?.id} className="tile-game-icon" />
            </div>
            <VoiceStatusPill isMuted={isMuted} isDeafened={isDeafened} />
            {isScreenSharing && (
              <div className="screen-share-badge self">
                <LiveIcon size={12} color="#ffffff" /> {tr("Стриймваш", "You're sharing")}
              </div>
            )}
            {screenShareNotice && <div className="screen-share-notice">{screenShareNotice}</div>}
          </div>
        </div>
      </div>

      {contextMenu && (
        <VoicePeerContextMenu
          socketId={contextMenu.socketId}
          x={contextMenu.x}
          y={contextMenu.y}
          onClose={() => setContextMenu(null)}
          onCall={handleCall}
        />
      )}
    </div>
  );
}
