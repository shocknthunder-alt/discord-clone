import { Device, type types as MsTypes } from "mediasoup-client";
import type { Socket } from "socket.io-client";
import { getScreenShareAutoRefreshMin, getScreenShareEncoder, hasScreenShareAutoRefreshChoice, setScreenShareEncoder } from "./devicePrefs";

export type ConnectionQuality = "good" | "medium" | "poor" | "unknown";

interface ProducerAppData {
  type: "mic" | "screen-video" | "screen-audio" | "camera";
  userId?: string;
  /** 🔗 a person from the Discord bridge (userId "discord:<id>") */
  bridge?: "discord";
  name?: string;
  avatar?: string | null;
}

interface ProducerMeta {
  userId: string;
  isScreen: boolean;
  isCamera: boolean;
}

interface NewProducerPayload {
  producerId: string;
  userId: string;
  kind: "audio" | "video";
  appData: ProducerAppData;
}

interface SfuMediaManagerCallbacks {
  onAudioStream: (userId: string, stream: MediaStream | null, appData?: ProducerAppData) => void;
  onScreenStream: (userId: string, stream: MediaStream | null) => void;
  onCameraStream: (userId: string, stream: MediaStream | null) => void;
  /** Someone has a screen share you could watch (it is only downloaded once you do). */
  onScreenAvailable?: (userId: string) => void;
  onQualityChange?: (quality: ConnectionQuality) => void;
  /** Quality of what this peer sends us, judged by packet loss only. Their ping comes from their own report. */
  onPeerQualityChange?: (userId: string, lossQuality: ConnectionQuality) => void;
  /** This client's own round-trip time to the SFU. */
  onLocalRtt?: (rttMs: number | null) => void;
  /** Something the streamer should know about their share (encoder switched, capture stopped). */
  onScreenNotice?: (text: string) => void;
  /** Our WebRTC link to the media server died (ICE failed / stayed disconnected): the call needs a re-join. */
  onMediaLost?: (reason: string) => void;
}

const STATS_POLL_INTERVAL_MS = 2500;

/** 🩺 one 2.5 s look at the call (see SfuMediaManager.voiceHistory); fractions 0..1, times in ms */
export interface VoiceHealthSample {
  at: number;
  rtt: number | null;
  peers: Record<string, { loss: number; conceal: number; jitter: number }>;
  micLoss: number | null;
  micJitter: number | null;
  lag: number;
}

function request<T>(socket: Socket, event: string, payload: object): Promise<T> {
  return new Promise((resolve, reject) => {
    // Without a time limit a request sent while the link is down could hang forever (and with it a re-join).
    const timer = setTimeout(() => reject(new Error(`${event} timed out`)), 15_000);
    socket.emit(event, payload, (res: (T & { error?: string }) | { error: string }) => {
      clearTimeout(timer);
      if (res && "error" in res && res.error) reject(new Error(res.error));
      else resolve(res as T);
    });
  });
}

export class SfuMediaManager {
  private device: Device | null = null;
  private sendTransport: MsTypes.Transport | null = null;
  private recvTransport: MsTypes.Transport | null = null;
  private roomId: string | null = null;

  private micProducer: MsTypes.Producer | null = null;
  private screenVideoProducer: MsTypes.Producer | null = null;
  private screenAudioProducer: MsTypes.Producer | null = null;
  private cameraProducer: MsTypes.Producer | null = null;

  private consumers = new Map<string, MsTypes.Consumer>(); // producerId -> consumer
  private producerMeta = new Map<string, ProducerMeta>(); // producerId -> meta
  private remoteAudioStreams = new Map<string, MediaStream>(); // userId -> stream
  private remoteScreenStreams = new Map<string, MediaStream>(); // userId -> stream
  private remoteCameraStreams = new Map<string, MediaStream>(); // userId -> stream
  /** Screen-share producers nobody here has asked to watch yet: userId -> producerId -> payload. */
  private pendingScreens = new Map<string, Map<string, NewProducerPayload>>();
  /** Users whose screen share this viewer is watching (consumed). */
  private watchedScreens = new Set<string>();
  private screenPayloads = new Map<string, NewProducerPayload>(); // producerId -> payload
  /** Producers announced while join() was still setting up (no recv transport yet) — consumed as
   *  soon as it exists. Before, they were dropped: someone who unmuted / turned the camera on / went
   *  live in that second stayed silent or black for you until one of you re-joined. (e2e tests.) */
  private earlyProducers = new Map<string, NewProducerPayload>();

  private statsInterval: ReturnType<typeof setInterval> | null = null;
  private knownUserIds = new Set<string>();
  private screenAdaptTimer: ReturnType<typeof setInterval> | null = null;
  /** Upload loss + the bitrate ceiling the adaptation settled on (for the 📊 panel). */
  private screenAdaptInfo: { lossPercent: number; capKbps: number; lossLimited: boolean } | null = null;

  constructor(
    private socket: Socket,
    private callbacks: SfuMediaManagerCallbacks,
  ) {
    this.socket.on("sfu:new-producer", this.handleNewProducer);
    this.socket.on("sfu:producer-closed", this.handleProducerClosed);
    this.socket.on("sfu:peer-left", this.handlePeerLeft);
  }

  private request<T>(event: string, payload: object = {}): Promise<T> {
    return request<T>(this.socket, event, { ...payload, roomId: this.roomId });
  }

  /** Whether the call's media side is up (false = the SFU join hasn't succeeded yet). */
  get isReady(): boolean {
    return !!this.sendTransport && !this.sendTransport.closed;
  }

  /** Is our screen share really going out? false = the producer, the capture or the send transport died
   *  (media server restart, a dropped connection) while the app still thinks it is live. */
  get screenShareAlive(): boolean {
    const p = this.screenVideoProducer;
    const t = this.sendTransport;
    return !!p && !p.closed && p.track?.readyState === "live" && !!t && !t.closed && t.connectionState !== "failed" && t.connectionState !== "closed";
  }

  /** Does the media server list a screen share from this person (watched or not)? */
  hasScreenFrom(userId: string): boolean {
    for (const p of this.screenPayloads.values()) if (p.userId === userId) return true;
    return false;
  }

  async join(roomId: string): Promise<void> {
    this.roomId = roomId;
    // A retry after a failed attempt: drop whatever that attempt got half-way through.
    if (this.statsInterval) clearInterval(this.statsInterval);
    this.statsInterval = null;
    this.micProducer?.close();
    this.micProducer = null;
    this.sendTransport?.close();
    this.recvTransport?.close();
    this.sendTransport = null;
    this.recvTransport = null;
    for (const c of this.consumers.values()) c.close();
    this.consumers.clear();
    this.producerMeta.clear();
    for (const s of this.remoteAudioStreams.values()) s.getTracks().forEach((t) => s.removeTrack(t));
    this.earlyProducers.clear();

    const { rtpCapabilities, producers } = await request<{
      rtpCapabilities: MsTypes.RtpCapabilities;
      producers: NewProducerPayload[];
    }>(this.socket, "sfu:join", { roomId });

    this.device = new Device();
    await this.device.load({ routerRtpCapabilities: rtpCapabilities });

    await this.createSendTransport();
    await this.createRecvTransport();

    const listed = new Set(producers.map((p) => p.producerId));
    const early = [...this.earlyProducers.values()].filter((p) => !listed.has(p.producerId));
    this.earlyProducers.clear();
    for (const producer of [...producers, ...early]) {
      this.knownUserIds.add(producer.userId);
      // One bad entry (previously: any rejection here, awaited in-loop with no catch,
      // aborted the whole join() — a single stale/invalid producer silently prevented
      // consuming every producer listed after it, including other peers' live audio) must
      // not block the rest.
      try {
        if (this.deferScreen(producer)) continue;
        await this.consume(producer.producerId, producer.userId, producer.appData);
      } catch (err) {
        console.error(`[sfu] failed to consume initial ${producer.kind} producer from ${producer.userId}`, err);
      }
    }

    this.statsInterval = setInterval(() => void this.pollStats(), STATS_POLL_INTERVAL_MS);
  }

  private async createSendTransport() {
    const params = await this.request<MsTypes.TransportOptions>("sfu:create-transport", { direction: "send" });
    const transport = this.device!.createSendTransport(params);

    transport.on("connect", ({ dtlsParameters }, callback, errback) => {
      this.request("sfu:connect-transport", { transportId: transport.id, dtlsParameters }).then(() => callback()).catch(errback);
    });

    this.watchTransport(transport);

    transport.on("produce", ({ kind, rtpParameters, appData }, callback, errback) => {
      this.request<{ id: string }>("sfu:produce", { transportId: transport.id, kind, rtpParameters, appData })
        .then(({ id }) => callback({ id }))
        .catch(errback);
    });

    this.sendTransport = transport;
  }

  private async createRecvTransport() {
    const params = await this.request<MsTypes.TransportOptions>("sfu:create-transport", { direction: "recv" });
    const transport = this.device!.createRecvTransport(params);

    transport.on("connect", ({ dtlsParameters }, callback, errback) => {
      this.request("sfu:connect-transport", { transportId: transport.id, dtlsParameters }).then(() => callback()).catch(errback);
    });

    this.watchTransport(transport);
    this.recvTransport = transport;
  }

  /**
   * A Wi-Fi switch, a sleeping network card or a router hiccup can kill the WebRTC link while the
   * signalling socket stays up: you hear nobody, nobody hears you, the ping disappears — and nothing
   * ever came back by itself. "failed" = dead now; "disconnected" often heals, so give it 6 s.
   */
  private lostTimer: ReturnType<typeof setTimeout> | null = null;
  private watchTransport(transport: MsTypes.Transport) {
    transport.on("connectionstatechange", (state) => {
      if (transport !== this.sendTransport && transport !== this.recvTransport) return; // an old one
      if (state === "connected") {
        if (this.lostTimer) clearTimeout(this.lostTimer);
        this.lostTimer = null;
        return;
      }
      if (state === "failed") {
        if (this.lostTimer) clearTimeout(this.lostTimer);
        this.lostTimer = null;
        this.callbacks.onMediaLost?.(`${transport.direction} transport failed`);
      } else if (state === "disconnected" && !this.lostTimer) {
        this.lostTimer = setTimeout(() => {
          this.lostTimer = null;
          if (transport.closed || (transport !== this.sendTransport && transport !== this.recvTransport)) return;
          if (transport.connectionState === "disconnected" || transport.connectionState === "failed") {
            this.callbacks.onMediaLost?.(`${transport.direction} transport disconnected`);
          }
        }, 6000);
      }
    });
  }

  /**
   * Join the same room again from scratch (the media server forgot us after a dropped connection,
   * or the WebRTC link died): new transports, our mic / camera / screen share sent again with the
   * SAME tracks, everyone's audio consumed again, watched streams kept.
   */
  async rejoin(micTrack: MediaStreamTrack | null): Promise<void> {
    const roomId = this.roomId;
    if (!roomId) return;
    const cam = this.cameraProducer?.track ?? null;
    const screenVideo = this.screenVideoTrack;
    const screenAudio = this.screenAudioProducer?.track ?? null;
    const args = this.screenShareArgs;
    if (this.lostTimer) clearTimeout(this.lostTimer);
    this.lostTimer = null;
    this.stopScreenBitrateAdaptation();
    this.stopEncoderGuard();
    if (this.screenAutoRefreshTimer) clearInterval(this.screenAutoRefreshTimer);
    this.screenAutoRefreshTimer = null;
    // stopTracks is off on all of them, so closing keeps the captures running.
    for (const p of [this.cameraProducer, this.screenVideoProducer, this.screenAudioProducer]) p?.close();
    this.cameraProducer = null;
    this.screenVideoProducer = null;
    this.screenAudioProducer = null;
    // Fresh stream objects, so <audio>/<video> elements surely pick the new tracks up.
    for (const userId of this.remoteCameraStreams.keys()) this.callbacks.onCameraStream(userId, null);
    this.remoteCameraStreams.clear();
    for (const userId of this.remoteScreenStreams.keys()) this.callbacks.onScreenStream(userId, null);
    this.remoteScreenStreams.clear();
    this.remoteAudioStreams.clear();
    this.screenPayloads.clear(); // the join lists every live producer again
    this.pendingScreens.clear();

    // Same socket (only WebRTC died): the media server still holds our old transports — drop them.
    // After a reconnect it already forgot us and this is a no-op.
    this.socket.emit("sfu:leave", { roomId });
    await this.join(roomId);
    if (micTrack && micTrack.readyState === "live") await this.produceMic(micTrack);
    if (cam && cam.readyState === "live") {
      await this.startCamera(cam).catch((err) => console.warn("[sfu] camera after re-join failed", err));
    }
    if (screenVideo && screenVideo.readyState === "live" && args) {
      const stream = new MediaStream([screenVideo, ...(screenAudio && screenAudio.readyState === "live" ? [screenAudio] : [])]);
      await this.startScreenShare(stream, args.quality, args.mode, args.simulcast).catch((err) =>
        console.warn("[sfu] screen share after re-join failed", err),
      );
    }
  }

  private handleNewProducer = (payload: NewProducerPayload) => {
    this.knownUserIds.add(payload.userId);
    if (this.deferScreen(payload)) return;
    if (!this.device || !this.recvTransport) {
      this.earlyProducers.set(payload.producerId, payload);
      return;
    }
    // Was previously fire-and-forget (`void`) with no catch — any failure here (a rejected
    // ack, a canConsume() mismatch, a transport in a bad state) vanished as a silent
    // unhandled rejection, which is exactly indistinguishable from "it just didn't arrive"
    // from the outside. Logged now so a repeat is actually diagnosable.
    this.consume(payload.producerId, payload.userId, payload.appData).catch((err) => {
      console.error(`[sfu] failed to consume ${payload.kind} producer from ${payload.userId}`, err);
    });
  };

  private isScreenType(appData: ProducerAppData) {
    return appData.type === "screen-video" || appData.type === "screen-audio";
  }

  /**
   * Screen shares are NOT downloaded by default — only after the viewer clicks Watch. Returns
   * true when the producer was parked for later instead of consumed now.
   */
  private deferScreen(p: NewProducerPayload): boolean {
    if (!this.isScreenType(p.appData)) return false;
    this.screenPayloads.set(p.producerId, p);
    if (this.watchedScreens.has(p.userId)) return false;
    const forUser = this.pendingScreens.get(p.userId) ?? new Map<string, NewProducerPayload>();
    forUser.set(p.producerId, p);
    this.pendingScreens.set(p.userId, forUser);
    this.callbacks.onScreenAvailable?.(p.userId);
    return true;
  }

  /** Start downloading someone's screen share (video + its sound). */
  async watchScreen(userId: string) {
    this.watchedScreens.add(userId);
    const pending = this.pendingScreens.get(userId);
    if (!pending) return;
    this.pendingScreens.delete(userId);
    for (const p of pending.values()) {
      try {
        await this.consume(p.producerId, p.userId, p.appData);
      } catch (err) {
        console.error(`[sfu] failed to consume screen from ${userId}`, err);
      }
    }
  }

  /**
   * (2026-12-29) A fresh consumer (= fresh decoder + keyframe) for a watched stream WITHOUT telling the page it stopped:
   * unwatch + watch sent a null stream in between, the player was unmounted (desktop viewers fell out of full screen
   * every time) and mounted again with its black-picture guard reset — in Chrome that looped: no frame within 6 s →
   * again → black for good. The old (frozen) picture now stays until the new consumer has decoded a frame.
   */
  async reconsumeScreen(userId: string) {
    this.unwatchScreen(userId, true);
    await this.watchScreen(userId);
    // nothing could be consumed (the share ended meanwhile) → let go of the frozen picture after all
    const any = [...this.producerMeta.values()].some((m) => m.userId === userId && m.isScreen);
    if (!any && this.remoteScreenStreams.delete(userId)) this.callbacks.onScreenStream(userId, null);
  }

  /** Stop downloading someone's screen share; it stays available to watch again. */
  unwatchScreen(userId: string, keepPicture = false) {
    this.watchedScreens.delete(userId);
    for (const [producerId, consumer] of [...this.consumers]) {
      const meta = this.producerMeta.get(producerId);
      if (!meta || meta.userId !== userId || !meta.isScreen) continue;
      consumer.close();
      this.consumers.delete(producerId);
      this.producerMeta.delete(producerId);
      this.socket.emit("sfu:close-consumer", { roomId: this.roomId, consumerId: consumer.id });
      const payload = this.screenPayloads.get(producerId);
      if (payload) {
        const forUser = this.pendingScreens.get(userId) ?? new Map<string, NewProducerPayload>();
        forUser.set(producerId, payload);
        this.pendingScreens.set(userId, forUser);
      }
    }
    this.lastReceivedStats.delete(userId);
    if (keepPicture) return;
    if (this.remoteScreenStreams.delete(userId)) this.callbacks.onScreenStream(userId, null);
  }

  private async consume(producerId: string, userId: string, appData: ProducerAppData) {
    if (!this.device || !this.recvTransport) {
      console.error("[sfu] consume() called before device/recvTransport were ready", {
        hasDevice: !!this.device,
        hasRecvTransport: !!this.recvTransport,
      });
      return;
    }
    if (this.consumers.has(producerId)) return; // already consuming it (listed + announced)

    const { id, kind, rtpParameters } = await this.request<{
      id: string;
      kind: "audio" | "video";
      rtpParameters: MsTypes.RtpParameters;
    }>("sfu:consume", {
      transportId: this.recvTransport.id,
      producerId,
      rtpCapabilities: this.device.rtpCapabilities,
    });

    const consumer = await this.recvTransport.consume({ id, producerId, kind, rtpParameters });
    this.consumers.set(producerId, consumer);

    const isScreen = appData.type === "screen-video" || appData.type === "screen-audio";
    if (isScreen) {
      // A small playout buffer for screen shares: frames that arrive unevenly (Wi-Fi, a busy
      // route) are evened out instead of shown as micro-stutter. ~120 ms of delay nobody notices
      // while watching a stream; voice stays on the default low-latency buffer.
      try {
        const receiver = consumer.rtpReceiver as (RTCRtpReceiver & { jitterBufferTarget?: number | null }) | undefined;
        if (receiver && "jitterBufferTarget" in receiver) receiver.jitterBufferTarget = 120;
      } catch {
        // older browsers — fine without it
      }
    }
    const isCamera = appData.type === "camera";
    this.producerMeta.set(producerId, { userId, isScreen, isCamera });

    await this.request("sfu:resume-consumer", { consumerId: consumer.id });
    console.log(`[sfu] consuming ${kind} from ${userId}${isScreen ? " (screen)" : ""}`);

    if (isCamera) {
      // A fresh stream per camera start: reusing one would keep a dead track around after a
      // quick off/on, and the <video> would show a frozen last frame.
      const stream = new MediaStream([consumer.track]);
      this.remoteCameraStreams.set(userId, stream);
      this.callbacks.onCameraStream(userId, stream);
    } else if (isScreen) {
      const stream = this.remoteScreenStreams.get(userId) ?? new MediaStream();
      const swapIn = () => {
        // Only one video / one screen-audio track should ever be live per user at once — drop
        // any stale same-kind track first (mirrors the old mesh manager's black-frame fix).
        // (2026-12-08) A REPLACED video track gets a brand-new MediaStream: the <video> keeps the same srcObject when
        // only its tracks change, and once its old track had ended (stream inactive → element "ended") it never
        // picked the new one up — black until the streamer restarted the share (after an encoder refresh, e.g. the
        // AMD auto refresh every 5 min).
        // Every new video track = a new stream (also when the old one was already let go but its sound stayed).
        const current = this.remoteScreenStreams.get(userId) ?? stream;
        const target =
          consumer.track.kind === "video" && !current.getTracks().includes(consumer.track)
            ? new MediaStream(current.getTracks().filter((t) => t.kind !== "video"))
            : current;
        for (const track of target.getTracks()) {
          if (track.kind === consumer.track.kind && track !== consumer.track) target.removeTrack(track);
        }
        if (!target.getTracks().includes(consumer.track)) target.addTrack(consumer.track);
        this.remoteScreenStreams.set(userId, target);
        this.callbacks.onScreenStream(userId, target);
      };
      // (2026-12-06) the streamer's "refresh encoder" swaps the producer: the picture used to go black for ~1 s until the
      // new one's first keyframe. The old (frozen) picture now stays until the new track has decoded a frame.
      if (consumer.track.kind === "video" && stream.getVideoTracks().length > 0) {
        void this.firstFrame(consumer).then(() => {
          if (this.consumers.get(producerId) === consumer && !consumer.closed) swapIn();
        });
      } else swapIn();
    } else {
      const stream = this.remoteAudioStreams.get(userId) ?? new MediaStream();
      stream.addTrack(consumer.track);
      this.remoteAudioStreams.set(userId, stream);
      this.callbacks.onAudioStream(userId, stream, appData);
    }
  }

  private handleProducerClosed = ({ producerId }: { producerId: string }) => {
    this.earlyProducers.delete(producerId);
    const parked = this.screenPayloads.get(producerId);
    this.screenPayloads.delete(producerId);
    if (parked) {
      const forUser = this.pendingScreens.get(parked.userId);
      forUser?.delete(producerId);
      if (forUser && forUser.size === 0) this.pendingScreens.delete(parked.userId);
      // A share that ended needs a fresh click to watch its successor. Checked a moment later: the
      // streamer's "refresh encoder" replaces the producer (old one closes first), and a viewer
      // must keep watching through that.
      const userId = parked.userId;
      setTimeout(() => {
        const stillSharing = [...this.screenPayloads.values()].some((p) => p.userId === userId);
        if (!stillSharing) this.watchedScreens.delete(userId);
      }, 12_000); // (2026-12-22) was 4 s: a slow encoder refresh on a busy PC lost the viewer → black
    }
    const consumer = this.consumers.get(producerId);
    const meta = this.producerMeta.get(producerId);
    if (!consumer || !meta) return;

    consumer.close();
    this.consumers.delete(producerId);
    this.producerMeta.delete(producerId);

    if (meta.isCamera) {
      this.remoteCameraStreams.delete(meta.userId);
      this.callbacks.onCameraStream(meta.userId, null);
    } else if (meta.isScreen) {
      const stream = this.remoteScreenStreams.get(meta.userId);
      if (stream && consumer.track.kind === "video") {
        // Keep the last (frozen) frame up to 6 s (was 2.5): a refreshed encoder brings the new picture in that time and swaps
        // it in (see consume); a stream that really ended is let go after that.
        const dead = consumer.track;
        const userId = meta.userId;
        setTimeout(() => {
          if (this.remoteScreenStreams.get(userId) !== stream || !stream.getTracks().includes(dead)) return;
          stream.removeTrack(dead);
          const still = stream.getTracks().length > 0;
          this.callbacks.onScreenStream(userId, still ? stream : null);
          if (!still) this.remoteScreenStreams.delete(userId);
        }, 6000);
        return;
      }
      stream?.removeTrack(consumer.track);
      const stillHasTracks = !!stream && stream.getTracks().length > 0;
      this.callbacks.onScreenStream(meta.userId, stillHasTracks ? stream! : null);
      if (!stillHasTracks) this.remoteScreenStreams.delete(meta.userId);
    } else {
      const stream = this.remoteAudioStreams.get(meta.userId);
      stream?.removeTrack(consumer.track);
      this.callbacks.onAudioStream(meta.userId, stream ?? null);
    }
  };

  /**
   * (2026-12-08) A watched stream whose <video> stopped showing frames (a friend: black until the streamer restarted
   * the share). Frames still decoded → a fresh MediaStream (the player re-sets srcObject); no live video consumer at
   * all while the user still shares → consume it again. Returns what was done.
   */
  async healScreen(userId: string, black = false): Promise<"reattached" | "reconsumed" | "none"> {
    // (2026-12-22) No longer needs watchedScreens: an encoder refresh slower than 4 s dropped the user from it while the
    // player still showed the (now black) stream, and then this did nothing — black until the share was restarted.
    let video: MsTypes.Consumer | null = null;
    for (const [producerId, consumer] of this.consumers) {
      const meta = this.producerMeta.get(producerId);
      if (meta?.userId === userId && meta.isScreen && consumer.kind === "video" && !consumer.closed) video = consumer;
    }
    const sharing = [...this.screenPayloads.values()].some((p) => p.userId === userId && p.appData.type === "screen-video");
    const reconsume = async () => {
      await this.reconsumeScreen(userId);
      return "reconsumed" as const;
    };
    if (!video || video.track.readyState !== "live") {
      if (!sharing) return "none";
      return reconsume();
    }
    const decoded = async () => {
      let n = 0;
      (await video!.getStats()).forEach((s: { type?: string; framesDecoded?: number }) => {
        if (s.type === "inbound-rtp") n += s.framesDecoded ?? 0;
      });
      return n;
    };
    const a = await decoded();
    await new Promise((r) => setTimeout(r, 1000));
    // Nothing arrives: a still picture (fine) — or, when it is BLACK, a consumer that lost its keyframe / a producer we
    // never switched to: a fresh consumer gets a new keyframe. (Still black after that → the player asks the streamer.)
    if ((await decoded()) - a < 2) return black && sharing ? reconsume() : "none";
    const current = this.remoteScreenStreams.get(userId);
    const fresh = new MediaStream([...(current?.getTracks().filter((t) => t.kind !== "video") ?? []), video.track]);
    this.remoteScreenStreams.set(userId, fresh);
    this.callbacks.onScreenStream(userId, fresh);
    return "reattached";
  }

  /** resolves once a video consumer has decoded its first frame (or after 3 s) */
  private firstFrame(consumer: MsTypes.Consumer): Promise<void> {
    return new Promise((resolve) => {
      const t0 = Date.now();
      const tick = () => {
        if (consumer.closed || Date.now() - t0 > 3000) return resolve();
        consumer
          .getStats()
          .then((report) => {
            let decoded = 0;
            report.forEach((s: { type?: string; framesDecoded?: number }) => {
              if (s.type === "inbound-rtp") decoded += s.framesDecoded ?? 0;
            });
            if (decoded > 0) resolve();
            else setTimeout(tick, 80);
          })
          .catch(() => setTimeout(tick, 80));
      };
      tick();
    });
  }

  private handlePeerLeft = ({ userId }: { userId: string }) => {
    this.knownUserIds.delete(userId);
    this.pendingScreens.delete(userId);
    this.watchedScreens.delete(userId);
    for (const [id, p] of this.screenPayloads) if (p.userId === userId) this.screenPayloads.delete(id);
    this.remoteAudioStreams.delete(userId);
    this.remoteScreenStreams.delete(userId);
    this.remoteCameraStreams.delete(userId);
  };

  async produceMic(track: MediaStreamTrack) {
    if (!this.sendTransport) {
      console.error("[sfu] produceMic called with no send transport — mic will not reach anyone");
      return;
    }
    // stopTracks off: a re-join closes the transport, and the processed mic track must survive it.
    this.micProducer = await this.sendTransport.produce({ track, stopTracks: false, appData: { type: "mic" } satisfies ProducerAppData });
    console.log(`[sfu] mic producer created: ${this.micProducer.id}`);
  }

  /** A re-opened microphone: same producer, new track (nobody has to re-subscribe). */
  async replaceMicTrack(track: MediaStreamTrack) {
    if (this.micProducer && !this.micProducer.closed) {
      await this.micProducer.replaceTrack({ track });
    } else {
      await this.produceMic(track);
    }
  }

  setMicEnabled(enabled: boolean) {
    if (!this.micProducer) return;
    if (enabled) void this.micProducer.resume();
    else void this.micProducer.pause();
  }

  async startScreenShare(
    screenStream: MediaStream,
    quality: "low" | "standard" | "high" = "standard",
    mode: "smooth" | "sharp" = "smooth",
    simulcast = false,
  ) {
    if (!this.sendTransport) return;

    const videoTrack = screenStream.getVideoTracks()[0];
    if (videoTrack) {
      this.screenVideoTrack = videoTrack;
      this.screenShareArgs = { quality, mode, simulcast };
      this.screenVideoProducer = await this.produceScreenVideo(videoTrack, quality, mode, simulcast);
      const everyMin = getScreenShareAutoRefreshMin();
      if (this.screenAutoRefreshTimer) clearInterval(this.screenAutoRefreshTimer);
      const arm = (min: number) =>
        setInterval(() => void this.refreshScreenVideo().catch((err) => console.warn("auto refresh failed", err)), min * 60_000);
      this.screenAutoRefreshTimer = everyMin > 0 ? arm(everyMin) : null;
      // AMD's encoder (AMF) slows the streamer's game down after ~10-15 min of streaming (two friends, RX 7900 XTX and
      // RX 6600: game 180 → 30 fps, back after restarting the share). Never chosen by hand = refresh every 5 min there.
      if (!hasScreenShareAutoRefreshChoice()) {
        const producer = this.screenVideoProducer;
        setTimeout(() => {
          if (!producer || producer.closed || producer !== this.screenVideoProducer || this.screenAutoRefreshTimer) return;
          void producer.getStats().then((report) => {
            let amd = false;
            report.forEach((s: Record<string, unknown>) => {
              if (s.type === "outbound-rtp" && /amd|amf/i.test(String(s.encoderImplementation ?? ""))) amd = true;
            });
            if (amd && !this.screenAutoRefreshTimer && this.screenVideoTrack) this.screenAutoRefreshTimer = arm(5);
          }).catch(() => {});
        }, 15_000);
      }
    }

    this.startScreenBitrateAdaptation();
    this.startEncoderGuard();

    const audioTrack = screenStream.getAudioTracks()[0];
    if (audioTrack) {
      this.screenAudioProducer = await this.sendTransport.produce({
        track: audioTrack,
        stopTracks: false, // stopScreenShare stops it (a re-join must not)
        appData: { type: "screen-audio" } satisfies ProducerAppData,
      });
    }
  }

  /**
   * The GPU encoder can hang on some machines: the screen is still captured (media-source frames go
   * up) but nothing gets encoded, and viewers see the first 2 seconds, then black. Seen on a friend's
   * PC (2026-12-02). Then switch this share (and the saved setting) to the CPU encoder by itself.
   * A capture that gives no frames at all within the first half minute gets a hint instead.
   */
  private encoderGuard: ReturnType<typeof setInterval> | null = null;
  private forceCpu = false;
  private startEncoderGuard() {
    this.stopEncoderGuard();
    let lastSrc = -1;
    let lastEnc = -1;
    let stuck = 0;
    let idle = 0;
    let warnedCapture = false;
    let triedCpuRefresh = false;
    const started = Date.now();
    this.encoderGuard = setInterval(() => {
      const p = this.screenVideoProducer;
      if (!p || p.closed || this.refreshingScreen) return;
      void p
        .getStats()
        .then((report) => {
          let src = 0;
          let enc = 0;
          report.forEach((s: { type?: string; kind?: string; frames?: number; framesEncoded?: number }) => {
            if (s.type === "media-source" && s.kind === "video") src += s.frames ?? 0;
            if (s.type === "outbound-rtp" && s.kind === "video") enc += s.framesEncoded ?? 0;
          });
          if (lastSrc >= 0) {
            const dSrc = src - lastSrc;
            const dEnc = enc - lastEnc;
            stuck = dSrc > 5 && dEnc <= 0 ? stuck + 1 : 0;
            idle = dSrc <= 0 && dEnc <= 0 ? idle + 1 : 0;
          }
          lastSrc = src;
          lastEnc = enc;
          if (stuck >= 2) {
            stuck = 0;
            lastSrc = -1;
            const cpu = this.forceCpu || getScreenShareEncoder() === "cpu";
            if (!cpu) {
              this.forceCpu = true;
              setScreenShareEncoder("cpu");
              this.callbacks.onScreenNotice?.(
                "Енкодерът на видеокартата спря да праща кадри — минах на енкодиране през процесора (Настройки → Стрийм → Кодиране). Ако стриймът пак засича, ползвай „Лек“ или „Стандартен“.",
              );
              void this.refreshScreenVideo().catch((err) => console.warn("cpu fallback refresh failed", err));
            } else if (!triedCpuRefresh) {
              triedCpuRefresh = true;
              void this.refreshScreenVideo().catch((err) => console.warn("encoder refresh failed", err));
            }
          }
          if (idle >= 4 && !warnedCapture && Date.now() - started < 40_000) {
            warnedCapture = true;
            this.callbacks.onScreenNotice?.(
              "Екранът спря да дава кадри (видеокартата/Windows не пуска заснемането). Спри и пробвай да споделиш само прозореца на играта, или пусни играта в Borderless вместо Fullscreen.",
            );
          }
        })
        .catch(() => {});
    }, 2000);
  }
  private stopEncoderGuard() {
    if (this.encoderGuard) clearInterval(this.encoderGuard);
    this.encoderGuard = null;
  }

  private screenVideoTrack: MediaStreamTrack | null = null;
  private screenAutoRefreshTimer: ReturnType<typeof setInterval> | null = null;
  private screenShareArgs: { quality: "low" | "standard" | "high"; mode: "smooth" | "sharp"; simulcast: boolean } | null = null;

  /**
   * Starts a brand-new encoder for the same captured picture and swaps it in; viewers keep
   * watching (they just get the new stream). Fixes a sharer's machine that bogs down after a while
   * (seen with AMD's encoder: the game loses fps until the share is restarted).
   */
  async refreshScreenVideo(): Promise<boolean> {
    const track = this.screenVideoTrack;
    const args = this.screenShareArgs;
    const old = this.screenVideoProducer;
    if (this.refreshingScreen || !this.sendTransport || !track || track.readyState !== "live" || !args || !old) return false;
    this.refreshingScreen = true;
    try {
      this.stopScreenBitrateAdaptation();
      // The media server closes the old producer (one per type) as soon as the new one arrives.
      const next = await this.produceScreenVideo(track, args.quality, args.mode, args.simulcast);
      if (this.screenVideoTrack !== track) {
        // The share was stopped meanwhile.
        this.socket.emit("sfu:close-producer", { roomId: this.roomId, producerId: next.id });
        next.close();
        return false;
      }
      this.screenVideoProducer = next;
      this.socket.emit("sfu:close-producer", { roomId: this.roomId, producerId: old.id }); // no-op if already gone
      old.close(); // stopTracks is off, so the capture keeps running
      this.lastScreenStats = null;
      this.startScreenBitrateAdaptation();
      return true;
    } finally {
      this.refreshingScreen = false;
    }
  }

  private refreshingScreen = false;

  /** A viewer asked (picture black): restart the encoder if the capture is still alive. false = the capture died. */
  async healOwnScreen(): Promise<boolean> {
    const track = this.screenVideoTrack;
    if (!track || track.readyState !== "live") return false;
    if (this.refreshingScreen) return true;
    return this.refreshScreenVideo();
  }

  private async produceScreenVideo(
    videoTrack: MediaStreamTrack,
    quality: "low" | "standard" | "high",
    mode: "smooth" | "sharp",
    simulcast: boolean,
  ): Promise<MsTypes.Producer> {
    if (!this.sendTransport) throw new Error("no send transport");
    {
      const smooth = mode === "smooth";
      // The content hint decides which encoder mode Chrome uses. "detail" switches it to
      // *screencast* mode, which caps the frame rate hard (the old 30-fps Sharp). Both modes now
      // keep "motion" (full 60 fps, GPU H.264) and differ only in what gives way when bits run
      // short: Smooth sheds resolution, Sharp keeps every pixel and drops frames instead.
      try {
        videoTrack.contentHint = "motion";
      } catch {
        // contentHint isn't supported in every browser — fine to skip.
      }

      // ONE layer, not three. The old three-layer simulcast meant the sharer's machine encoded
      // 1080p three times per frame — with a game already eating the CPU/GPU that is exactly
      // what dropped the frame rate at the source. A friend-group call doesn't need per-viewer
      // layers, it needs one good stream.
      // Ceilings for 60 fps game footage on a GPU encoder — motion is what eats bits, and too low a
      // ceiling is exactly the "smears when they move" picture. A weak upload still gets less: the
      // adaptation below follows the browser's own bandwidth estimate. Sharp gets a bit more for
      // full-resolution text edges.
      // "High" asks for 4K, but a 1080p/1440p screen only captures that much — don't spend 4K bits
      // on it (measured: 38-44 Mbps at 1080p made a viewer on a weaker link lose packets).
      const capturedPixels = (videoTrack.getSettings().width ?? 0) * (videoTrack.getSettings().height ?? 0);
      const highCeiling =
        capturedPixels > 0 && capturedPixels <= 1920 * 1200 ? 20_000_000 : capturedPixels > 0 && capturedPixels <= 2560 * 1600 ? 28_000_000 : 40_000_000;
      const maxBitrate =
        quality === "high"
          ? smooth ? highCeiling : Math.round(highCeiling * 1.1)
          : quality === "low"
            ? smooth ? 7_000_000 : 8_000_000
            : smooth ? 14_000_000 : 16_000_000;
      const maxFramerate = 60;

      // H.264 High is the profile Chromium hands to the GPU (NVENC / AMF / Quick Sync); Constrained
      // Baseline always stays on the CPU (OpenH264). Where there is no hardware encoder, High is just
      // encoded by OpenH264 like before. Device caps = router ∩ this browser; no H.264 → VP8.
      // Settings → Stream → "Процесор": Constrained Baseline (always OpenH264 on the CPU), or VP8
      // (also software) where the router has no Baseline — skips a misbehaving GPU encoder.
      const codecs = this.device?.rtpCapabilities.codecs ?? [];
      const h264s = codecs.filter((c) => c.mimeType.toLowerCase() === "video/h264");
      const profileOf = (c: (typeof codecs)[number]) => String(c.parameters?.["profile-level-id"] ?? "").toLowerCase();
      const h264 =
        this.forceCpu || getScreenShareEncoder() === "cpu"
          ? (h264s.find((c) => profileOf(c).startsWith("42")) ?? codecs.find((c) => c.mimeType.toLowerCase() === "video/vp8"))
          : (h264s.find((c) => profileOf(c).startsWith("64")) ?? h264s[0]);

      return await this.sendTransport.produce({
        track: videoTrack,
        // Closing this producer (refresh) must not end the capture; stopScreenShare stops it.
        stopTracks: false,
        // Opt-in simulcast: a half-size, much lighter copy first (lowest layer first), so a viewer
        // on a weak link degrades to it instead of stuttering. Costs the sharer extra encoding.
        encodings: simulcast
          ? [
              { scaleResolutionDownBy: 2, maxBitrate: Math.round(maxBitrate / 5), maxFramerate },
              { scaleResolutionDownBy: 1, maxBitrate, maxFramerate },
            ]
          : [{ maxBitrate, maxFramerate }],
        ...(h264 ? { codec: h264 } : {}),
        // Start at ~70% of the ceiling instead of ramping up from a trickle (the blurry first
        // seconds), and never let a momentary estimate dip starve the encoder below ~20% (the
        // mushy picture right after a quick hiccup). Values are kbps.
        codecOptions: {
          videoGoogleStartBitrate: Math.round((maxBitrate * 0.7) / 1000),
          videoGoogleMinBitrate: Math.round((maxBitrate * 0.2) / 1000),
        },
        onRtpSender: (sender) => {
          const params = sender.getParameters();
          // Smooth: "balanced" — a short squeeze trims a little of both instead of instantly
          // halving the resolution ("maintain-framerate" did, and that read as a smeared picture
          // on every quick hiccup). Sharp: keep every pixel, drop frames.
          params.degradationPreference = smooth ? "balanced" : "maintain-resolution";
          void sender.setParameters(params).catch((err) => console.error("Failed to set screen-share encoding params", err));
        },
        appData: { type: "screen-video" } satisfies ProducerAppData,
      });
    }
  }

  /**
   * Keeps the stream from outrunning the sharer's real upload. A fixed 32 Mbps cap on a link that
   * can only carry 20 just fills the router's queue — and the voice, which shares that link, starts
   * to stutter. Every few seconds the cap follows ~85% of the browser's own bandwidth estimate
   * (never below 30% of the chosen maximum), and creeps back up when there is room.
   */
  private startScreenBitrateAdaptation() {
    this.stopScreenBitrateAdaptation();
    const producer = this.screenVideoProducer;
    const sender = producer?.rtpSender;
    if (!producer || !sender) return;
    const baseParams = sender.getParameters();
    const baseRates = (baseParams.encodings ?? []).map((e) => e.maxBitrate ?? 0);
    const topRate = Math.max(0, ...baseRates);
    if (topRate <= 0) return;
    const floor = topRate * 0.3;
    // Packet loss on the way up (Wi-Fi, a busy upload): the browser's estimate often stays high
    // while 5-10% of the packets never reach the media server — measured: a share swinging between
    // 2 and 26 Mbps with ~1000 lost packets per 5 s, every viewer seeing smears and freezes. A
    // separate, slowly recovering ceiling for that: cut on real losses, +15% after 30 s clean.
    const lossFloor = Math.min(topRate, Math.max(2_500_000, topRate * 0.15));
    let lossCeiling = topRate;
    let lossStreak = 0;
    let cleanStreak = 0;
    let prevPackets: { sent: number; lost: number; bytes: number; at: number } | null = null;
    let cap = topRate;
    let lowStreak = 0;
    const startedAt = Date.now();
    this.screenAdaptInfo = { lossPercent: 0, capKbps: Math.round(cap / 1000), lossLimited: false };

    this.screenAdaptTimer = setInterval(() => {
      void (async () => {
        if (producer.closed || !this.sendTransport) return;
        // Loss = packets the media server reports missing (RTCP receiver reports) over packets sent.
        let sent = 0;
        let lost = 0;
        let bytes = 0;
        const senderReport = await producer.getStats().catch(() => null);
        senderReport?.forEach((stat: any) => {
          if (stat.type === "outbound-rtp" && stat.kind === "video") {
            sent += Number(stat.packetsSent ?? 0);
            bytes += Number(stat.bytesSent ?? 0);
          }
          if (stat.type === "remote-inbound-rtp" && stat.kind === "video") lost += Math.max(0, Number(stat.packetsLost ?? 0));
        });
        const now = Date.now();
        let lossRate = 0;
        let sentBps = 0;
        if (prevPackets && sent > prevPackets.sent) {
          lossRate = Math.max(0, lost - prevPackets.lost) / (sent - prevPackets.sent);
          sentBps = ((bytes - prevPackets.bytes) * 8 * 1000) / Math.max(1, now - prevPackets.at);
        }
        prevPackets = { sent, lost, bytes, at: now };
        if (now - startedAt < 12_000) return; // let the estimate warm up

        if (lossRate >= 0.04) {
          lossStreak++;
          cleanStreak = 0;
          // 8%+ at once, or 4%+ twice in a row — not a single blip.
          if (lossRate >= 0.08 || lossStreak >= 2) {
            const base = sentBps > 0 ? Math.min(cap, sentBps) : cap;
            lossCeiling = Math.max(lossFloor, Math.min(lossCeiling, base * 0.8));
            lossStreak = 0;
          }
        } else {
          lossStreak = 0;
          if (lossRate < 0.015) {
            cleanStreak++;
            if (cleanStreak >= 10 && lossCeiling < topRate) {
              lossCeiling = Math.min(topRate, lossCeiling * 1.15);
              cleanStreak = 0;
            }
          }
        }
        const limit = Math.min(topRate, lossCeiling);

        let available: number | null = null;
        const report = await this.sendTransport.getStats();
        report.forEach((stat: any) => {
          if (stat.type !== "candidate-pair" || !(stat.state === "succeeded" || stat.nominated)) return;
          if (typeof stat.availableOutgoingBitrate === "number") available = stat.availableOutgoingBitrate;
        });
        // Chrome's estimate never climbs far above the cap we set, so it can't be compared with a
        // margin on both sides (85% of an estimate pinned at the cap is always "below" the cap — that
        // spiralled every share down to the floor after one blip). Hysteresis instead: cut only on a
        // clear shortfall, and when the estimate reaches the cap the link is carrying it — step up.
        let next = cap;
        if (available !== null && available < cap * 0.8) {
          lowStreak++;
          if (lowStreak >= 2) next = Math.max(Math.min(floor, limit), available * 0.85); // two readings in a row, not a blip
        } else {
          lowStreak = 0;
          if ((available === null || available >= cap * 0.95) && cap < limit) next = Math.min(limit, cap * 1.25);
        }
        if (next > limit) next = limit;
        this.screenAdaptInfo = {
          lossPercent: Math.round(lossRate * 1000) / 10,
          capKbps: Math.round(next / 1000),
          lossLimited: lossCeiling < topRate * 0.97,
        };
        if (Math.abs(next - cap) < cap * 0.05 && !(next === limit && cap > limit)) return;
        cap = next;
        const params = sender.getParameters();
        params.encodings?.forEach((enc, i) => {
          enc.maxBitrate = Math.round(((baseRates[i] ?? topRate) * cap) / topRate);
        });
        await sender.setParameters(params).catch((err) => console.warn("screen bitrate adapt failed", err));
      })().catch(() => {});
    }, 3000);
  }

  private stopScreenBitrateAdaptation() {
    if (this.screenAdaptTimer) clearInterval(this.screenAdaptTimer);
    this.screenAdaptTimer = null;
    this.screenAdaptInfo = null;
  }

  /** Everyone's voice (mic) tracks arriving here — for mixing into clips. */
  voiceAudioTracks(): MediaStreamTrack[] {
    const out: MediaStreamTrack[] = [];
    for (const s of this.remoteAudioStreams.values()) for (const t of s.getAudioTracks()) if (t.readyState === "live") out.push(t);
    return out;
  }

  /** Streams already arriving from this person (to re-attach after they re-appear in the roster). */
  mediaFor(userId: string): { audioStream?: MediaStream; screenStream?: MediaStream; cameraStream?: MediaStream } {
    const out: { audioStream?: MediaStream; screenStream?: MediaStream; cameraStream?: MediaStream } = {};
    const audio = this.remoteAudioStreams.get(userId);
    if (audio && audio.getTracks().length > 0) out.audioStream = audio;
    const screen = this.remoteScreenStreams.get(userId);
    if (screen && screen.getTracks().length > 0) out.screenStream = screen;
    const camera = this.remoteCameraStreams.get(userId);
    if (camera && camera.getTracks().length > 0) out.cameraStream = camera;
    return out;
  }

  private lastScreenStats: { at: number; bytes: number } | null = null;

  /** What the browser is actually doing with the outgoing screen share (fps, size, bitrate, codec, limit). */
  async getScreenStats(): Promise<ScreenShareStats | null> {
    const producer = this.screenVideoProducer;
    if (!producer || producer.closed) {
      this.lastScreenStats = null;
      return null;
    }
    const report = await producer.getStats();
    let outbound: Record<string, unknown> | null = null;
    const codecs = new Map<string, string>();
    const sources = new Map<string, Record<string, unknown>>();
    report.forEach((stat: Record<string, unknown>) => {
      if (stat.type === "codec" && typeof stat.id === "string") codecs.set(stat.id, String(stat.mimeType ?? ""));
      if (stat.type === "media-source" && typeof stat.id === "string") sources.set(stat.id, stat);
      if (stat.type === "outbound-rtp" && stat.kind === "video") {
        // With simulcast there are several; report the biggest.
        if (!outbound || Number(stat.frameWidth ?? 0) >= Number(outbound.frameWidth ?? 0)) outbound = stat;
      }
    });
    if (!outbound) return null;
    const o = outbound as Record<string, unknown>;
    // Bitrate = bytes sent since the previous poll (all layers).
    let totalBytes = 0;
    report.forEach((stat: Record<string, unknown>) => {
      if (stat.type === "outbound-rtp" && stat.kind === "video") totalBytes += Number(stat.bytesSent ?? 0);
    });
    const now = performance.now();
    const prev = this.lastScreenStats;
    this.lastScreenStats = { at: now, bytes: totalBytes };
    const kbps = prev && now > prev.at ? ((totalBytes - prev.bytes) * 8) / (now - prev.at) : 0;
    const encoder = String(o.encoderImplementation ?? "");
    // What the capture itself delivers (before the encoder): tells "the game/screen only gives
    // 30 frames" (or the picture stands still — capture sends frames only on change) apart from
    // "the encoder drops frames / scales the picture down".
    const src = sources.get(String(o.mediaSourceId ?? ""));
    return {
      fps: Math.round(Number(o.framesPerSecond ?? 0)),
      width: Number(o.frameWidth ?? 0),
      height: Number(o.frameHeight ?? 0),
      kbps: Math.round(kbps),
      codec: (codecs.get(String(o.codecId ?? "")) ?? "").replace("video/", ""),
      encoder,
      hardware:
        o.powerEfficientEncoder === true ||
        /nvenc|mediafoundation|mft|videotoolbox|vaapi|hardware|externalencoder|d3d1[12]|accelerator/i.test(encoder),
      limitation: String(o.qualityLimitationReason ?? "none") as ScreenShareStats["limitation"],
      audio: !!this.screenAudioProducer && !this.screenAudioProducer.closed && this.screenAudioProducer.track?.readyState === "live",
      captureFps: src ? Math.round(Number(src.framesPerSecond ?? 0)) : 0,
      captureWidth: src ? Number(src.width ?? 0) : 0,
      captureHeight: src ? Number(src.height ?? 0) : 0,
      encoderPref: getScreenShareEncoder(),
      gpu: gpuName(),
      desktop: !!window.shmirkaDesktop,
      ...(this.screenAdaptInfo
        ? {
            sendLossPercent: this.screenAdaptInfo.lossPercent,
            capKbps: this.screenAdaptInfo.capKbps,
            lossLimited: this.screenAdaptInfo.lossLimited,
          }
        : {}),
    };
  }

  /**
   * What actually arrives here from someone's screen share: frames shown per second, frames
   * dropped, packets lost, freezes, jitter — over the time since the previous call. Tells
   * "the sender only makes 30 fps" apart from "the network/this PC loses frames on the way".
   */
  async getReceivedScreenStats(userId: string): Promise<ReceivedStreamStats | null> {
    let consumer: MsTypes.Consumer | undefined;
    for (const [producerId, c] of this.consumers) {
      const meta = this.producerMeta.get(producerId);
      if (meta?.userId === userId && meta.isScreen && c.kind === "video" && !c.closed) consumer = c;
    }
    if (!consumer) return null;
    const report = await consumer.getStats();
    let inbound: Record<string, unknown> | null = null;
    report.forEach((s: Record<string, unknown>) => {
      if (s.type === "inbound-rtp" && s.kind === "video") inbound = s;
    });
    if (!inbound) return null;
    const i = inbound as Record<string, unknown>;
    const now = {
      at: performance.now(),
      received: Number(i.packetsReceived ?? 0),
      lost: Math.max(0, Number(i.packetsLost ?? 0)),
      dropped: Number(i.framesDropped ?? 0),
      freezes: Number(i.freezeCount ?? 0),
    };
    const prev = this.lastReceivedStats.get(userId);
    this.lastReceivedStats.set(userId, now);
    const dRecv = prev ? now.received - prev.received : 0;
    // packetsLost can go DOWN when late/retransmitted packets arrive — never show negative loss.
    const dLost = prev ? Math.max(0, now.lost - prev.lost) : 0;
    return {
      fps: Math.round(Number(i.framesPerSecond ?? 0)),
      width: Number(i.frameWidth ?? 0),
      height: Number(i.frameHeight ?? 0),
      lossPercent: dRecv + dLost > 0 ? Math.round((dLost / (dRecv + dLost)) * 1000) / 10 : 0,
      droppedFrames: prev ? Math.max(0, now.dropped - prev.dropped) : 0,
      freezes: prev ? Math.max(0, now.freezes - prev.freezes) : 0,
      jitterMs: Math.round(Number(i.jitter ?? 0) * 1000),
      decoder: String(i.decoderImplementation ?? ""),
    };
  }

  private lastReceivedStats = new Map<string, { at: number; received: number; lost: number; dropped: number; freezes: number }>();

  async startCamera(track: MediaStreamTrack) {
    if (!this.sendTransport || this.cameraProducer) return;
    try {
      // Motion matters more than sharpness for a face.
      track.contentHint = "motion";
    } catch {
      // not supported everywhere
    }
    this.cameraProducer = await this.sendTransport.produce({
      track,
      stopTracks: false, // the camera button stops it (a re-join must not)
      encodings: [
        { scaleResolutionDownBy: 2, maxBitrate: 250_000 },
        { scaleResolutionDownBy: 1, maxBitrate: 1_200_000 },
      ],
      appData: { type: "camera" } satisfies ProducerAppData,
    });
  }

  stopCamera() {
    const producer = this.cameraProducer;
    if (!producer) return;
    this.socket.emit("sfu:close-producer", { roomId: this.roomId, producerId: producer.id });
    producer.close();
    this.cameraProducer = null;
  }

  stopScreenShare() {
    this.stopScreenBitrateAdaptation();
    this.stopEncoderGuard();
    this.screenAudioProducer?.track?.stop(); // stopTracks is off for it too
    for (const producer of [this.screenVideoProducer, this.screenAudioProducer]) {
      if (!producer) continue;
      this.socket.emit("sfu:close-producer", { roomId: this.roomId, producerId: producer.id });
      producer.close();
    }
    this.screenVideoProducer = null;
    this.screenAudioProducer = null;
    if (this.screenAutoRefreshTimer) clearInterval(this.screenAutoRefreshTimer);
    this.screenAutoRefreshTimer = null;
    this.screenVideoTrack?.stop(); // the video producer doesn't stop it (stopTracks: false)
    this.screenVideoTrack = null;
    this.screenShareArgs = null;
  }

  /**
   * 🩺 (2026-12-23, a friend: "the call stutters now and then", only him) — a rolling 2-minute history of how the voices
   * arrive here (loss, gaps the browser had to fill = what you hear as choppy, jitter), how my mic arrives at the server,
   * the link (UDP/TCP, relay) and how late this page's timers run (a busy PC). `voiceReport` in useVoiceChannel turns it
   * into a text people paste in chat.
   */
  voiceHistory: VoiceHealthSample[] = [];
  private voicePrev = new Map<string, { lost: number; recv: number; conceal: number; total: number }>();
  private micPrev: { lost: number; sent: number } | null = null;
  voiceLink: { protocol: string; candidate: string; relay: boolean; outKbps: number | null } | null = null;
  private lagMax = 0;
  private lagTimer: ReturnType<typeof setInterval> | null = null;
  private startLagMeter() {
    if (this.lagTimer) return;
    let last = performance.now();
    this.lagTimer = setInterval(() => {
      const now = performance.now();
      if (!document.hidden) this.lagMax = Math.max(this.lagMax, now - last - 250); // hidden tabs run timers ≤ 1/s
      last = now;
    }, 250);
  }
  private async sampleVoiceHealth(rttMs: number | null) {
    this.startLagMeter();
    const peers: VoiceHealthSample["peers"] = {};
    for (const [producerId, consumer] of this.consumers) {
      const meta = this.producerMeta.get(producerId);
      if (!meta || meta.isScreen || meta.isCamera || consumer.kind !== "audio" || consumer.closed) continue;
      try {
        (await consumer.getStats()).forEach((s: any) => {
          if (s.type !== "inbound-rtp") return;
          const cur = {
            lost: Math.max(0, Number(s.packetsLost ?? 0)),
            recv: Number(s.packetsReceived ?? 0),
            conceal: Number(s.concealedSamples ?? 0) - Number(s.silentConcealedSamples ?? 0),
            total: Number(s.totalSamplesReceived ?? 0),
          };
          const prev = this.voicePrev.get(producerId);
          this.voicePrev.set(producerId, cur);
          if (!prev) return;
          const dl = Math.max(0, cur.lost - prev.lost);
          const dr = Math.max(0, cur.recv - prev.recv);
          const dc = Math.max(0, cur.conceal - prev.conceal);
          const dt = Math.max(0, cur.total - prev.total);
          if (dr + dl < 5) return; // they're quiet (DTX) — nothing to judge
          peers[meta.userId] = {
            loss: dl / (dr + dl),
            conceal: dt > 0 ? Math.min(1, dc / dt) : 0,
            jitter: Number(s.jitter ?? 0) * 1000,
          };
        });
      } catch {
        // skip this one
      }
    }
    let micLoss: number | null = null;
    let micJitter: number | null = null;
    try {
      const p = this.micProducer;
      if (p && !p.closed) {
        let lost = 0;
        let sent = 0;
        (await p.getStats()).forEach((s: any) => {
          if (s.type === "remote-inbound-rtp") {
            lost += Math.max(0, Number(s.packetsLost ?? 0));
            micJitter = Number(s.jitter ?? 0) * 1000;
          }
          if (s.type === "outbound-rtp") sent += Number(s.packetsSent ?? 0);
        });
        if (this.micPrev && sent - this.micPrev.sent > 5) {
          micLoss = Math.max(0, lost - this.micPrev.lost) / (sent - this.micPrev.sent);
        }
        this.micPrev = { lost, sent };
      }
    } catch {
      // fine
    }
    try {
      const t = this.recvTransport ?? this.sendTransport;
      if (t) {
        const report = await t.getStats();
        const byId = new Map<string, any>();
        report.forEach((s: any) => byId.set(s.id, s));
        report.forEach((s: any) => {
          if (s.type !== "candidate-pair" || !(s.nominated || s.state === "succeeded")) return;
          const local = byId.get(s.localCandidateId);
          if (!local) return;
          this.voiceLink = {
            protocol: String(local.relayProtocol || local.protocol || "?").toUpperCase(),
            candidate: String(local.candidateType ?? "?"),
            relay: local.candidateType === "relay",
            outKbps: typeof s.availableOutgoingBitrate === "number" ? Math.round(s.availableOutgoingBitrate / 1000) : this.voiceLink?.outKbps ?? null,
          };
        });
      }
    } catch {
      // fine
    }
    this.voiceHistory.push({ at: Date.now(), rtt: rttMs, peers, micLoss, micJitter, lag: Math.round(this.lagMax) });
    this.lagMax = 0;
    if (this.voiceHistory.length > 48) this.voiceHistory.shift();
  }

  /**
   * (2026-12-25) Watching 2–3 streams at once (server logs of 2026-12-24): the viewer's browser asked for a keyframe
   * ~35–280 times a minute (≈ 1 with one stream) with almost no packet loss = its decoder kept failing, and the
   * stream stayed choppy even after the other one was closed, until the streamer restarted the share (= a fresh
   * decoder). Each keyframe request also makes the streamer's encoder send a huge frame and mushes the picture for
   * everyone. So: a watched stream that keeps asking for keyframes (or whose decoder fell from the GPU to software)
   * gets a fresh consumer = a fresh decoder, at most once a minute.
   */
  private decoderWatch = new Map<
    string,
    { pli: number; dropped: number; decoded: number; recv: number; lost: number; bad: number; hw: boolean; healedAt: number }
  >();
  private decoderHeals: { at: number; userId: string; why: string }[] = [];

  private async checkScreenDecoders() {
    const live = new Set<string>();
    for (const [producerId, consumer] of [...this.consumers]) {
      const meta = this.producerMeta.get(producerId);
      if (!meta?.isScreen || consumer.kind !== "video" || consumer.closed) continue;
      live.add(consumer.id);
      let pli = 0;
      let dropped = 0;
      let decoded = 0;
      let recv = 0;
      let lost = 0;
      let hw: boolean | null = null;
      (await consumer.getStats().catch(() => new Map())).forEach((s: Record<string, unknown>) => {
        if (s.type !== "inbound-rtp") return;
        pli += Number(s.pliCount ?? 0) + Number(s.firCount ?? 0);
        dropped += Number(s.framesDropped ?? 0);
        decoded += Number(s.framesDecoded ?? 0);
        recv += Number(s.packetsReceived ?? 0);
        lost += Math.max(0, Number(s.packetsLost ?? 0));
        if (typeof s.powerEfficientDecoder === "boolean") hw = s.powerEfficientDecoder;
      });
      const prev = this.decoderWatch.get(consumer.id);
      const now = { pli, dropped, decoded, recv, lost, bad: 0, hw: hw === true || !!prev?.hw, healedAt: prev?.healedAt ?? Date.now() };
      if (prev) {
        const dPli = pli - prev.pli;
        const dDec = decoded - prev.decoded;
        const dDrop = dropped - prev.dropped;
        const dRecv = recv - prev.recv;
        const dLost = Math.max(0, lost - prev.lost);
        // ≥ 3 keyframe requests in 2.5 s, or more than a third of the frames dropped while frames do arrive — and the
        // network is NOT the reason (> 2% loss = a fresh decoder wouldn't help, that's the viewer's line)
        const netLoss = dRecv + dLost > 0 ? dLost / (dRecv + dLost) : 0;
        const sick = netLoss < 0.02 && (dPli >= 3 || (dDec + dDrop > 20 && dDrop * 3 > dDec + dDrop));
        now.bad = sick ? prev.bad + 1 : 0;
        const fellToSoftware = prev.hw && hw === false;
        const why = fellToSoftware ? "decoder fell back to software" : now.bad >= 6 ? `${dPli} keyframe requests / ${dDrop} dropped in 2.5 s for 15 s` : "";
        if (why && Date.now() - prev.healedAt > 60_000 && this.watchedScreens.has(meta.userId)) {
          console.warn(`[stream] ${meta.userId}: ${why} → fresh decoder`);
          this.decoderHeals.push({ at: Date.now(), userId: meta.userId, why });
          if (this.decoderHeals.length > 20) this.decoderHeals.shift();
          this.decoderWatch.delete(consumer.id);
          const userId = meta.userId;
          void (async () => {
            await this.reconsumeScreen(userId);
            // the new consumer starts its own one-minute wait
            for (const [pid, c] of this.consumers) {
              const m = this.producerMeta.get(pid);
              if (m?.userId === userId && m.isScreen && c.kind === "video") {
                this.decoderWatch.set(c.id, { pli: Infinity, dropped: 0, decoded: 0, recv: 0, lost: 0, bad: 0, hw: false, healedAt: Date.now() });
              }
            }
          })().catch((err) => console.warn("[stream] decoder heal failed", err));
          continue;
        }
      }
      this.decoderWatch.set(consumer.id, prev?.pli === Infinity ? { ...now, bad: 0 } : now);
    }
    for (const id of this.decoderWatch.keys()) if (!live.has(id)) this.decoderWatch.delete(id);
  }

  /** for the 📊 panel: fresh decoders given to watched streams lately */
  recentDecoderHeals(userId: string) {
    return this.decoderHeals.filter((h) => h.userId === userId && Date.now() - h.at < 10 * 60_000).length;
  }

  private async pollStats() {
    if (!this.recvTransport && !this.sendTransport) return;
    void this.checkScreenDecoders().catch(() => {});
    try {
      let rttMs: number | null = null;
      let fallbackRttMs: number | null = null;
      // Ask the receive transport first, then the send transport: alone in a channel nothing is
      // being received, so the receive side may have no RTT yet while the send side (our mic) does.
      for (const transport of [this.recvTransport, this.sendTransport]) {
        if (!transport || rttMs !== null) continue;
        const report = await transport.getStats();
      report.forEach((stat: any) => {
        if (stat.type !== "candidate-pair" || typeof stat.currentRoundTripTime !== "number") return;
        // Chrome marks the active pair with state "succeeded"; Firefox instead marks it
        // via "nominated" and doesn't reliably set state to "succeeded" — checking only the
        // former left Firefox viewers stuck with no RTT (and so no quality indicator) at
        // all. Fall back to any candidate-pair with a valid RTT if neither flag is set.
        if (stat.state === "succeeded" || stat.nominated) {
          rttMs = stat.currentRoundTripTime * 1000;
        } else if (fallbackRttMs === null) {
          fallbackRttMs = stat.currentRoundTripTime * 1000;
        }
      });
        if (rttMs === null) rttMs = fallbackRttMs;
      }

      // The RTT measured here is OUR link to the SFU — it says nothing about anyone else's, so it
      // is only reported as our own (onLocalRtt). Each peer's ping arrives in their own report.
      // Per peer, only packet loss on their inbound audio is judged from here.
      const baseQuality: ConnectionQuality =
        rttMs === null ? "unknown" : rttMs > 300 ? "poor" : rttMs > 150 ? "medium" : "good";

      for (const [producerId, consumer] of this.consumers) {
        const meta = this.producerMeta.get(producerId);
        if (!meta || meta.isScreen || meta.isCamera) continue;

        let peerQuality: ConnectionQuality = "good";
        try {
          const consumerStats = await consumer.getStats();
          consumerStats.forEach((s: any) => {
            if (s.type !== "inbound-rtp" || typeof s.packetsLost !== "number" || typeof s.packetsReceived !== "number") return;
            const total = s.packetsLost + s.packetsReceived;
            const lossRatio = total > 0 ? s.packetsLost / total : 0;
            if (lossRatio > 0.05) peerQuality = "poor";
            else if (lossRatio > 0.02) peerQuality = "medium";
          });
        } catch {
          // Fall back to baseQuality for this peer.
        }

        this.callbacks.onPeerQualityChange?.(meta.userId, peerQuality);
      }

      this.callbacks.onQualityChange?.(baseQuality);
      this.callbacks.onLocalRtt?.(rttMs === null ? null : Math.round(rttMs));
      await this.sampleVoiceHealth(rttMs);
    } catch (err) {
      console.error("Failed to read SFU connection stats", err);
    }
  }

  leave() {
    if (this.lostTimer) clearTimeout(this.lostTimer);
    this.lostTimer = null;
    this.socket.emit("sfu:leave", { roomId: this.roomId });
    this.socket.off("sfu:new-producer", this.handleNewProducer);
    this.socket.off("sfu:producer-closed", this.handleProducerClosed);
    this.socket.off("sfu:peer-left", this.handlePeerLeft);

    if (this.statsInterval) {
      clearInterval(this.statsInterval);
      this.statsInterval = null;
    }
    if (this.lagTimer) clearInterval(this.lagTimer);
    this.lagTimer = null;

    this.stopScreenBitrateAdaptation();
    if (this.screenAutoRefreshTimer) clearInterval(this.screenAutoRefreshTimer);
    this.screenAutoRefreshTimer = null;
    this.sendTransport?.close();
    this.recvTransport?.close();
    this.sendTransport = null;
    this.recvTransport = null;
    this.device = null;
    this.micProducer = null;
    this.screenVideoProducer = null;
    this.screenAudioProducer = null;
    this.consumers.clear();
    this.producerMeta.clear();
    this.pendingScreens.clear();
    this.watchedScreens.clear();
    this.screenPayloads.clear();
    this.remoteAudioStreams.clear();
    this.remoteScreenStreams.clear();
    this.knownUserIds.clear();
    this.roomId = null;
  }
}

/** A screen share as it arrives at this viewer (deltas over the last poll). */
export interface ReceivedStreamStats {
  fps: number;
  width: number;
  height: number;
  /** Packets lost on the way here, % of the last poll interval. */
  lossPercent: number;
  /** Frames this PC received but couldn't decode/show in time. */
  droppedFrames: number;
  /** Visible freezes (frame shown >~ 3x late). */
  freezes: number;
  jitterMs: number;
  decoder: string;
}

export interface ScreenShareStats {
  fps: number;
  width: number;
  height: number;
  kbps: number;
  codec: string;
  encoder: string;
  hardware: boolean;
  /** Why the browser is lowering quality: "cpu" = the PC can't keep up, "bandwidth" = upload too slow. */
  limitation: "none" | "cpu" | "bandwidth" | "other";
  /** Whether the stream is carrying a live audio track. */
  audio: boolean;
  /** Why there is no sound (code[: detail]), see audioWhyText in StreamStatsPanel. */
  audioWhy?: string;
  /** How the sound is captured (useVoiceChannel screenAudioMode). */
  audioMode?: string;
  /** Windows 10 whole-PC sound: how the removal of the call's voices is doing (appAudio.ts). */
  voiceRemoval?: { delayMs: number; conf: number; erle: number; found?: number; voices?: { slot: number; delayMs: number; erle: number; lvl: number }[] } | null;
  /** Frames/size coming out of the capture, before encoding (0 = unknown / older client). */
  captureFps?: number;
  captureWidth?: number;
  captureHeight?: number;
  /** The streamer's Settings → Кодиране choice. */
  encoderPref?: "gpu" | "cpu";
  /** The graphics card the browser/app renders (and encodes) with. */
  gpu?: string;
  /** Streaming from the desktop app (vs a browser). */
  desktop?: boolean;
  /** Packets lost on the way UP to the media server, % over the last 3 s. */
  sendLossPercent?: number;
  /** Bitrate ceiling the adaptation currently allows (kbps). */
  capKbps?: number;
  /** The ceiling was lowered because of upload packet loss. */
  lossLimited?: boolean;
}

let cachedGpu: string | null = null;
/** Name of the GPU this browser/app uses, from WebGL ("" if hidden). */
export function gpuName(): string {
  if (cachedGpu !== null) return cachedGpu;
  cachedGpu = "";
  try {
    const gl = document.createElement("canvas").getContext("webgl");
    if (gl) {
      const ext = gl.getExtension("WEBGL_debug_renderer_info");
      const raw = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? "");
      // "ANGLE (NVIDIA, NVIDIA GeForce RTX 5060 Ti (0x00002D04) Direct3D11 vs_5_0 ps_5_0, D3D11)"
      const m = /^ANGLE \([^,]*,\s*(.+?)\s*(?:\(0x[0-9a-f]+\))?\s*(?:Direct3D|OpenGL|Vulkan|Metal)/i.exec(raw);
      cachedGpu = (m ? m[1] : raw).trim().slice(0, 80);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    }
  } catch {
    // not available
  }
  return cachedGpu;
}
