import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { canPopOutWindows, closePopout, popOutStream, usePopoutStore } from "../webrtc/streamPopouts";
import { cancelControl, requestControl, sendControlInput, useControlStore } from "../webrtc/remoteControl";
import { tr } from "../i18n";
import { ClipBuffer, clipsSupported } from "../webrtc/clipBuffer";
import { askStreamerToHeal, getClipVoiceTracks, getReceivedStreamStats, healScreenStream } from "../webrtc/useVoiceChannel";
import { cadenceHint, watchFrameCadence, type FrameCadence } from "../webrtc/frameCadence";
import { useHotkeyTarget } from "../hotkeys/hotkeys";
import { useAppPrefs } from "../utils/appPrefs";
import ClipDialog from "./ClipDialog";

interface Props {
  stream: MediaStream;
  /** Own-stream preview: never play its sound back (echo), no volume control. */
  preview?: boolean;
  /** Someone else's stream: enables "pop out" (key = their socket id, nameKey = user id, title = name). */
  popout?: { key: string; nameKey: string; title: string };
}

const VOLUME_KEY = "streamVolume";
const MUTED_KEY = "streamMuted";

function loadVolume(): number {
  const raw = Number(localStorage.getItem(VOLUME_KEY));
  return Number.isFinite(raw) && localStorage.getItem(VOLUME_KEY) !== null ? Math.min(Math.max(raw, 0), 100) : 50;
}

const ScreenSharePlayer = forwardRef<HTMLVideoElement, Props>(function ScreenSharePlayer({ stream, preview = false, popout }, forwardedRef) {
  const ref = useRef<HTMLVideoElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  useImperativeHandle(forwardedRef, () => ref.current as HTMLVideoElement, []);
  const [volume, setVolume] = useState(loadVolume);
  const [muted, setMuted] = useState(() => localStorage.getItem(MUTED_KEY) === "1");
  const hasAudio = stream.getAudioTracks().length > 0;
  // Popped out into its own window (which then plays the sound) — or, on older desktop apps, PiP.
  const inWindow = usePopoutStore((s) => !!popout && s.open.has(popout.key));
  const [inPip, setInPip] = useState(false);
  const poppedOut = inWindow || inPip;
  const [blocked, setBlocked] = useState(false);
  // (2026-12-29) Chrome refuses to start a <video> WITH sound until the page got a click (autoplay policy) — the
  // stream stayed paused = black for browser viewers (the desktop app has no such rule). Then it plays muted and
  // shows "click for sound".
  const [autoMuted, setAutoMuted] = useState(false);
  const tryPlay = useRef<(el: HTMLVideoElement) => void>(() => {});
  tryPlay.current = (el) => {
    if (!el.paused || !el.srcObject) return;
    el.play().catch((err: unknown) => {
      if ((err as { name?: string })?.name !== "NotAllowedError" || el.muted) return;
      console.warn("[stream] the browser refused to play with sound → muted until a click");
      el.muted = true;
      setAutoMuted(true);
      void el.play().catch(() => {});
    });
  };

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.srcObject = stream;
    const t = setTimeout(() => tryPlay.current(el), 300);
    return () => clearTimeout(t);
  }, [stream]);

  // (2026-12-08) Black-screen guard: no frame shown for 6 s while visible → ask the media manager to fix it (a fresh
  // stream when frames still arrive, a new consumer when the video one is gone). At most once every 15 s.
  const healUserId = !preview && popout ? popout.nameKey : null;
  useEffect(() => {
    if (!healUserId || poppedOut) return;
    // (2026-12-22, a friend's stream went black after a while until the streamer restarted it) + a BLACK picture counts
    // too (frames may still arrive): 1st try = fix it here (fresh stream / new consumer + keyframe), still black at the
    // next try = ask the streamer's app to restart its encoder (what stopping + starting the share did).
    let lastFrames = -1;
    let stillSince = Date.now();
    let blackSince = 0;
    let lastHeal = 0;
    let lastAsk = 0;
    let strikes = 0;
    let busy = false;
    let n = 0;
    const probe = document.createElement("canvas");
    probe.width = 32;
    probe.height = 18;
    const isBlack = (el: HTMLVideoElement) => {
      if (!el.videoWidth) return true;
      try {
        const g = probe.getContext("2d", { willReadFrequently: true });
        if (!g) return false;
        g.drawImage(el, 0, 0, 32, 18);
        const px = g.getImageData(0, 0, 32, 18).data;
        for (let i = 0; i < px.length; i += 4) if (px[i] + px[i + 1] + px[i + 2] > 36) return false;
        return true;
      } catch {
        return false;
      }
    };
    const timer = setInterval(() => {
      const el = ref.current;
      if (!el || document.hidden || busy) {
        stillSince = Date.now();
        blackSince = 0;
        return;
      }
      n++;
      // a paused <video> (autoplay refused, or the srcObject was swapped) shows black although frames arrive
      if (el.paused && n % 3 === 0) tryPlay.current(el);
      if (n % 2 === 0) {
        const black = isBlack(el);
        if (!black) strikes = 0;
        blackSince = black ? blackSince || Date.now() : 0;
      }
      const frames = el.getVideoPlaybackQuality?.().totalVideoFrames ?? 0;
      const moving = frames !== lastFrames;
      if (moving) {
        lastFrames = frames;
        stillSince = Date.now();
      }
      const stalled = !moving && Date.now() - stillSince >= 6000;
      const longBlack = blackSince > 0 && Date.now() - blackSince >= 8000;
      if ((!stalled && !longBlack) || Date.now() - lastHeal < 15_000) return;
      lastHeal = Date.now();
      const black = blackSince > 0;
      if (black) strikes++;
      if (black && strikes >= 2 && Date.now() - lastAsk > 30_000) {
        lastAsk = Date.now();
        console.warn("[stream] still black after a local fix → asking the streamer to restart the encoder");
        askStreamerToHeal(healUserId);
      }
      busy = true;
      void healScreenStream(healUserId, black)
        .then((what) => {
          if (what !== "none") console.warn(`[stream] picture ${black ? "black" : "stalled"}, ${what}`);
          tryPlay.current(el);
        })
        .finally(() => {
          busy = false;
          stillSince = Date.now();
        });
    }, 1000);
    return () => clearInterval(timer);
  }, [healUserId, poppedOut]);

  // 🎬 Clip: someone else's stream keeps its last 30 s in memory (Settings → Общи can turn it off).
  const clipEnabled = useAppPrefs((s) => s.clipBuffer) && !preview && !!popout && clipsSupported();
  const clipBuf = useRef<ClipBuffer | null>(null);
  const [clip, setClip] = useState<{ blob: Blob; seconds: number } | null>(null);
  const [clipping, setClipping] = useState(false);
  const [clipFromNow, setClipFromNow] = useState(false);
  useEffect(() => {
    if (!clipEnabled) return;
    // + the voices of the call (Settings → Клипове), not only the game sound the stream carries.
    const b = new ClipBuffer(stream, () => {
      const p = useAppPrefs.getState();
      return getClipVoiceTracks({ others: p.clipVoices, mine: p.clipMyMic });
    });
    b.start();
    clipBuf.current = b;
    return () => {
      b.stop();
      if (clipBuf.current === b) clipBuf.current = null;
    };
  }, [stream, clipEnabled]);
  useHotkeyTarget("clip", () => void makeClip(), clipEnabled);
  async function makeClip() {
    const b = clipBuf.current;
    if (!b || clipping) return;
    if (!b.active) {
      // only the newest watched stream is buffered (see ClipBuffer.start) — this one starts now
      b.takeOver();
      setClipFromNow(true);
      setTimeout(() => setClipFromNow(false), 5000);
      return;
    }
    setClipping(true);
    try {
      const c = await b.clip();
      if (c) {
        // The dialog lives on <body>, which a fullscreen stream would cover.
        if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
        setClip(c);
      }
    } finally {
      setClipping(false);
    }
  }

  // The stream's sound plays through this <video>, so its volume IS the stream volume. Quiet while
  // a pop-out window plays it instead.
  useEffect(() => {
    if (!ref.current) return;
    if (preview || inWindow) {
      ref.current.muted = true;
      return;
    }
    ref.current.volume = volume / 100;
    ref.current.muted = muted || autoMuted;
    localStorage.setItem(VOLUME_KEY, String(volume));
    localStorage.setItem(MUTED_KEY, muted ? "1" : "0");
  }, [volume, muted, autoMuted, preview, inWindow]);

  // Fullscreen the wrapper (not the bare <video>) so the volume control stays usable.
  function toggleFullscreen() {
    if (!wrapRef.current) return;
    if (document.fullscreenElement) {
      document.exitFullscreen();
    } else {
      wrapRef.current.requestFullscreen();
    }
  }

  async function togglePopout() {
    if (!popout) return;
    if (inWindow) {
      closePopout(popout.key);
      return;
    }
    if (inPip) {
      await document.exitPictureInPicture().catch(() => {});
      return;
    }
    if (canPopOutWindows()) {
      const ok = popOutStream(popout.key, popout.nameKey, popout.title);
      setBlocked(!ok);
      return;
    }
    // Desktop app older than 1.5.2: only the browser's single Picture-in-Picture window.
    const v = ref.current;
    if (!v || !document.pictureInPictureEnabled) return;
    try {
      await v.requestPictureInPicture();
      setInPip(true);
      v.addEventListener("leavepictureinpicture", () => setInPip(false), { once: true });
    } catch (err) {
      console.warn("picture-in-picture failed", err);
    }
  }

  const silent = muted || volume === 0;

  // ── Remote control (viewer side): ask the streamer, then drive their PC from this picture ──
  const streamerId = !preview && popout ? popout.nameKey : null;
  const requesting = useControlStore((s) => !!streamerId && s.requesting === streamerId);
  const controlling = useControlStore((s) => !!streamerId && s.controlling === streamerId);
  const busyElsewhere = useControlStore((s) => (!!s.requesting || !!s.controlling) && s.requesting !== streamerId && s.controlling !== streamerId);
  const heldKeys = useRef(new Set<string>());

  /** 0..1 across the actual picture (the <video> letterboxes it with object-fit: contain). */
  function norm(e: React.MouseEvent): { x: number; y: number } | null {
    const v = ref.current;
    if (!v || !v.videoWidth || !v.videoHeight) return null;
    const r = v.getBoundingClientRect();
    const scale = Math.min(r.width / v.videoWidth, r.height / v.videoHeight);
    const w = v.videoWidth * scale;
    const h = v.videoHeight * scale;
    const x = (e.clientX - r.left - (r.width - w) / 2) / w;
    const y = (e.clientY - r.top - (r.height - h) / 2) / h;
    return { x: Math.min(Math.max(x, 0), 1), y: Math.min(Math.max(y, 0), 1) };
  }
  const buttonOf = (b: number): 0 | 1 | 2 | null => (b === 0 || b === 1 || b === 2 ? b : null);
  function releaseKeys() {
    for (const code of heldKeys.current) sendControlInput({ t: "keyup", code });
    heldKeys.current.clear();
  }
  useEffect(() => {
    if (!controlling) heldKeys.current.clear();
  }, [controlling]);

  // ⛶ Full screen (2026-12-03, a friend's stream looked choppy only in full screen): the buttons hide after 2.5 s
  // without a mouse move (with the cursor), so nothing sits on top of the picture and the browser can hand the video
  // straight to the screen; 📊 shows what arrives vs what is really shown, to tell a network/decoder problem apart
  // from the monitor's own sync (G-Sync / FreeSync in full screen).
  const [fs, setFs] = useState(false);
  const [idle, setIdle] = useState(false);
  const idleTimer = useRef<number | null>(null);
  useEffect(() => {
    const on = () => setFs(!!wrapRef.current && document.fullscreenElement === wrapRef.current);
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);
  const wake = () => {
    if (idle) setIdle(false);
    if (idleTimer.current) window.clearTimeout(idleTimer.current);
    idleTimer.current = window.setTimeout(() => setIdle(true), 2500);
  };
  useEffect(() => {
    if (!fs) {
      setIdle(false);
      if (idleTimer.current) window.clearTimeout(idleTimer.current);
      return;
    }
    wake();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fs]);
  const [showStats, setShowStats] = useState(false);
  const [fsStats, setFsStats] = useState<{ c: FrameCadence; rx: Awaited<ReturnType<typeof getReceivedStreamStats>> } | null>(null);
  useEffect(() => {
    if (!fs || !showStats) return;
    const v = ref.current;
    if (!v) return;
    return watchFrameCadence(v, (c) => {
      void (streamerId ? getReceivedStreamStats(streamerId) : Promise.resolve(null)).then((rx) => setFsStats({ c, rx }));
    });
  }, [fs, showStats, streamerId]);
  // "D" in full screen = the stats (the 📊 button hides with the other buttons after 2.5 s)
  useEffect(() => {
    if (!fs) return;
    const onKey = (e: KeyboardEvent) => {
      if (controlling || e.ctrlKey || e.altKey || e.metaKey || e.code !== "KeyD") return;
      setShowStats((s) => !s);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [fs, controlling]);

  return (
    <div className={`screen-share-wrap ${fs && idle && !controlling ? "fs-idle" : ""}`} ref={wrapRef} onPointerMove={fs ? wake : undefined}>
      {fs && (
        <button
          className={`stream-fs-stats-btn ${showStats ? "on" : ""}`}
          onClick={(e) => {
            e.stopPropagation();
            setShowStats((s) => !s);
          }}
          title={tr("Колко кадъра пристигат и колко се показват (клавиш D)", "Frames arriving vs frames shown (key D)")}
        >
          📊
        </button>
      )}
      {fs && showStats && (
        <div className="stream-fs-stats">
          {fsStats ? (
            <>
              <div>
                {tr("Показва", "Shown")}: <b>{fsStats.c.fps}</b> fps · {tr("скокове", "jerks")} <b>{fsStats.c.jumps}</b> · {tr("най-дълга пауза", "longest gap")} {fsStats.c.worstMs} ms ({tr("нормално", "usual")} {fsStats.c.usualMs})
              </div>
              <div>
                {tr("Екран", "Screen")}: {window.screen.width}×{window.screen.height} · {Math.round(window.devicePixelRatio * 100)}%
              </div>
              {fsStats.rx && (
                <>
                  <div>
                    {tr("Пристига", "Arriving")}: <b>{fsStats.rx.fps}</b> fps · {fsStats.rx.width}×{fsStats.rx.height}
                  </div>
                  <div>
                    {tr("Изпуснати", "Dropped")}: {fsStats.rx.droppedFrames} · {tr("загуби", "loss")} {fsStats.rx.lossPercent}% · {tr("засичания", "freezes")} {fsStats.rx.freezes}
                  </div>
                  <div>
                    {tr("Декодер", "Decoder")}: {fsStats.rx.decoder || "?"} · jitter {fsStats.rx.jitterMs} ms
                  </div>
                </>
              )}
              <div className="stream-fs-hint">
                {cadenceHint(fsStats.c, fsStats.rx)}
              </div>
            </>
          ) : (
            tr("Меря…", "Measuring…")
          )}
        </div>
      )}
      <video
        className="screen-share-video"
        ref={ref}
        autoPlay
        playsInline
        muted={preview}
        onClick={toggleFullscreen}
      />
      {popout && (
        <button
          className={`stream-popout ${poppedOut ? "on" : ""}`}
          onClick={(e) => {
            e.stopPropagation();
            void togglePopout();
          }}
          title={
            poppedOut
              ? tr("Върни стрийма тук", "Bring the stream back here")
              : tr("Изкарай стрийма в отделен прозорец — мести го на друг монитор и го оразмерявай; може за няколко стрийма едновременно", "Pop the stream out into its own window — move it to another monitor and resize it; works for several streams at once")
          }
        >
          {poppedOut ? `⧉ ${tr("Върни", "Bring back")}` : `⧉ ${tr("Изкарай", "Pop out")}`}
        </button>
      )}
      {controlling && !poppedOut && (
        <div
          className="rc-capture"
          tabIndex={0}
          title={tr("Управляваш — мишката и клавиатурата отиват при стриймъра", "You're in control — your mouse and keyboard go to the streamer")}
          onMouseMove={(e) => {
            const p = norm(e);
            if (p) sendControlInput({ t: "move", ...p });
          }}
          onMouseDown={(e) => {
            e.preventDefault();
            e.currentTarget.focus();
            const p = norm(e);
            const b = buttonOf(e.button);
            if (p && b !== null) sendControlInput({ t: "down", b, ...p });
          }}
          onMouseUp={(e) => {
            const p = norm(e);
            const b = buttonOf(e.button);
            if (p && b !== null) sendControlInput({ t: "up", b, ...p });
          }}
          onContextMenu={(e) => e.preventDefault()}
          onWheel={(e) => {
            const dy = Math.sign(e.deltaY) * Math.max(1, Math.round(Math.abs(e.deltaY) / 100));
            const dx = Math.sign(e.deltaX) * Math.max(1, Math.round(Math.abs(e.deltaX) / 100));
            sendControlInput({ t: "wheel", dx: e.deltaX ? dx : 0, dy: e.deltaY ? dy : 0 });
          }}
          onKeyDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            heldKeys.current.add(e.code);
            sendControlInput({ t: "keydown", code: e.code });
          }}
          onKeyUp={(e) => {
            e.preventDefault();
            e.stopPropagation();
            heldKeys.current.delete(e.code);
            sendControlInput({ t: "keyup", code: e.code });
          }}
          onBlur={releaseKeys}
        />
      )}
      {streamerId && !poppedOut && (
        <button
          className={`stream-control-btn ${controlling ? "on" : ""} ${requesting ? "waiting" : ""}`}
          disabled={busyElsewhere}
          onClick={(e) => {
            e.stopPropagation();
            if (controlling || requesting) {
              releaseKeys();
              cancelControl();
            } else requestControl(streamerId);
          }}
          title={
            controlling
              ? tr("Спри да управляваш", "Stop controlling")
              : requesting
                ? tr("Чакаме стриймъра да разреши — цъкни, за да се откажеш", "Waiting for the streamer to allow it — click to cancel")
                : tr("Поискай да управляваш компютъра на стриймъра (той трябва да разреши; само от десктоп приложението)", "Ask to control the streamer's PC (they must allow it; desktop app only)")
          }
        >
          {controlling ? tr("✋ Спри контрола", "✋ Stop control") : requesting ? tr("⏳ Чакам…", "⏳ Waiting…") : tr("🖱 Поискай контрол", "🖱 Request control")}
        </button>
      )}
      {clipEnabled && popout && (
        <button
          className="stream-clip-btn"
          disabled={clipping}
          onClick={(e) => {
            e.stopPropagation();
            void makeClip();
          }}
          title={tr("Клип от последните 30 секунди — гледай го, прати го в канал или го запази", "Clip the last 30 seconds — watch it, post it to a channel or save it")}
        >
          {clipFromNow
            ? tr("⏺ Записвам от сега — пак след малко", "⏺ Buffering from now — try again soon")
            : <>{clipping ? "⏳" : "✂️"} {tr("Клип", "Clip")}</>}
        </button>
      )}
      {clip && popout && (
        <ClipDialog blob={clip.blob} seconds={clip.seconds} streamerName={popout.title} onClose={() => setClip(null)} />
      )}
      {poppedOut && <div className="stream-popped-note">{tr("Стриймът е в отделен прозорец", "The stream is in a separate window")}</div>}
      {autoMuted && !poppedOut && !preview && (
        <button
          className="stream-unmute-btn"
          onClick={(e) => {
            e.stopPropagation();
            setAutoMuted(false);
            const el = ref.current;
            if (el) {
              el.muted = muted;
              void el.play().catch(() => {});
            }
          }}
        >
          🔇 {tr("Цъкни за звук", "Click for sound")}
        </button>
      )}
      {blocked && !poppedOut && <div className="stream-popped-note">{tr("Браузърът спря изскачащия прозорец — разреши pop-ups за сайта", "The browser blocked the pop-up — allow pop-ups for this site")}</div>}
      {!preview && !inWindow && (
      <div className="stream-volume" onClick={(e) => e.stopPropagation()}>
        <button
          className="stream-volume-button"
          onClick={() => {
            if (silent && volume === 0) setVolume(50);
            setMuted(!silent);
          }}
          title={silent ? tr("Включи звука", "Unmute") : tr("Заглуши стрийма", "Mute the stream")}
        >
          {silent ? "🔇" : volume < 50 ? "🔉" : "🔊"}
        </button>
        <input
          type="range"
          min={0}
          max={100}
          value={muted ? 0 : volume}
          onChange={(e) => {
            setVolume(Number(e.target.value));
            setMuted(false);
          }}
          aria-label={tr("Сила на звука на стрийма", "Stream volume")}
        />
        {!hasAudio && <span className="stream-volume-note">{tr("няма звук", "no sound")}</span>}
      </div>
      )}
    </div>
  );
});

export default ScreenSharePlayer;
