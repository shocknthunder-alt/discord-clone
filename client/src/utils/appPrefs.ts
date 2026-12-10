import { create } from "zustand";

/**
 * General, per-device preferences (Settings → Общи). Kept in localStorage — nothing here needs
 * the server, so older/newer clients never disagree about them.
 */
export interface AppPrefs {
  /** Message text size in px. */
  chatFontSize: number;
  /** 24-hour clock (14:05) instead of the locale default. */
  clock24h: boolean;
  /** Show seconds in message timestamps. */
  showSeconds: boolean;
  /** Desktop notifications for new messages / DMs while the window isn't focused. */
  desktopNotifications: boolean;
  /** Sound when someone joins your voice channel. */
  joinSound: boolean;
  /** Sound when someone leaves your voice channel. */
  leaveSound: boolean;
  /** Sound when someone in your voice channel starts a stream. */
  streamSound: boolean;
  /** Sound when I or someone in my voice channel mutes / deafens (and back). */
  muteSound: boolean;
  /** Turn off animations and the live fire effect. */
  reduceMotion: boolean;
  /** Mark text channels that have messages you haven't seen. */
  unreadMarkers: boolean;
  /** A glowing dot on the channel's icon when it has new messages. */
  unreadIconDot: boolean;
  /** Themed backgrounds in text channels (by the channel's name), unless the channel has its own picture. */
  channelThemes: boolean;
  /** Hear soundboard clips others play. */
  soundboardEnabled: boolean;
  /** Your own volume for soundboard clips, 0-100 (on top of each clip's own volume). */
  soundboardVolume: number;
  /** Remind me before events I signed up for (✅ / 🤔). */
  eventReminders: boolean;
  /** How many minutes before the start: 5, 15 or 60. */
  eventReminderMinutes: number;
  /** Keep the last 30 s of streams you watch so you can clip them (🎬). */
  clipBuffer: boolean;
  /** Clips also carry the voices of the voice channel (everyone else). */
  clipVoices: boolean;
  /** ...and your own microphone. */
  clipMyMic: boolean;
  /** Desktop app: show who's talking (and new messages) over games. */
  gameOverlay: boolean;
  /** Overlay corner: tl / tr / bl / br. */
  overlayCorner: "tl" | "tr" | "bl" | "br";
  /** Overlay also pops up new chat messages. */
  overlayMessages: boolean;
  /** Preview cards (title, picture, YouTube player) under links in messages. */
  linkPreviews: boolean;
  /** Desktop app: tell the others which game I'm playing ("🎮 играе …"). */
  shareActivity: boolean;
  /** Sound + notification when someone @mentions me. */
  mentionAlerts: boolean;
  /** "Trr" when I join a voice channel. */
  selfJoinSound: boolean;
  /** "Trr" for new messages, DMs and notifications. */
  notifySound: boolean;
}

const KEY = "appPrefs";

const DEFAULTS: AppPrefs = {
  chatFontSize: 16,
  clock24h: true,
  showSeconds: false,
  desktopNotifications: false,
  joinSound: true,
  leaveSound: true,
  streamSound: true,
  muteSound: true,
  reduceMotion: false,
  unreadMarkers: true,
  unreadIconDot: true,
  channelThemes: true,
  soundboardEnabled: true,
  soundboardVolume: 20,
  eventReminders: true,
  eventReminderMinutes: 15,
  clipBuffer: true,
  clipVoices: true,
  clipMyMic: true,
  gameOverlay: true,
  overlayCorner: "tl",
  overlayMessages: true,
  linkPreviews: true,
  shareActivity: true,
  mentionAlerts: true,
  selfJoinSound: true,
  notifySound: true,
};

function load(): AppPrefs {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<AppPrefs> & { v?: number };
    // v2: the soundboard default went 60 → 20 %. 60 saved by v1 was just the old default, not a choice.
    if ((stored.v ?? 1) < 2 && stored.soundboardVolume === 60) stored.soundboardVolume = 20;
    return { ...DEFAULTS, ...stored };
  } catch {
    return DEFAULTS;
  }
}

/** Puts the prefs that are pure CSS onto <html>. */
function applyToDocument(p: AppPrefs) {
  const root = document.documentElement;
  root.style.setProperty("--chat-font-size", `${p.chatFontSize}px`);
  root.classList.toggle("reduce-motion", p.reduceMotion);
}

interface PrefsState extends AppPrefs {
  set: (patch: Partial<AppPrefs>) => void;
}

export const useAppPrefs = create<PrefsState>((setState, get) => ({
  ...load(),
  set: (patch) => {
    setState(patch);
    const { set: _omit, ...prefs } = get();
    localStorage.setItem(KEY, JSON.stringify({ ...prefs, v: 2 }));
    applyToDocument(prefs);
  },
}));

export function initAppPrefs() {
  applyToDocument(useAppPrefs.getState());
}

export function getAppPrefs(): AppPrefs {
  return useAppPrefs.getState();
}

/** Message timestamp in the user's chosen clock style. */
export function formatTime(iso: string): string {
  const { clock24h, showSeconds } = getAppPrefs();
  return new Date(iso).toLocaleTimeString(undefined, {
    hour: "2-digit",
    minute: "2-digit",
    ...(showSeconds ? { second: "2-digit" } : {}),
    hour12: !clock24h,
  });
}

export function formatDateTime(iso: string): string {
  const { clock24h } = getAppPrefs();
  return new Date(iso).toLocaleString(undefined, {
    dateStyle: "short",
    timeStyle: "short",
    hour12: !clock24h,
  });
}

/**
 * Desktop notification for something that arrived while the user wasn't looking. Silent no-op
 * when the setting is off, permission wasn't granted, or the window is in focus.
 */
export function notifyDesktop(title: string, body: string, icon?: string | null, onClick?: () => void) {
  if (!getAppPrefs().desktopNotifications) return;
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
  if (document.hasFocus()) return;
  try {
    const n = new Notification(title, { body: body.slice(0, 200), ...(icon ? { icon } : {}) });
    n.onclick = () => {
      window.focus();
      onClick?.();
      n.close();
    };
  } catch {
    // Android Chrome only allows notifications from the service worker.
    void navigator.serviceWorker
      ?.getRegistration()
      .then((reg) => reg?.showNotification(title, { body: body.slice(0, 200), icon: icon ?? "/icons/icon-192.png" }))
      .catch(() => {});
    // some browsers only allow notifications from a service worker — best effort
  }
}
