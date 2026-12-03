import { io, type Socket } from "socket.io-client";
import { getAuthToken } from "../store/authStore";
import { keepLoginFresh } from "../api/http";

// Separate connection from the main app socket (socket.ts) — this one talks only to the
// mediasoup SFU server (a different host entirely), carrying nothing but WebRTC signaling
// for voice/video. Authenticated with the same JWT the main server issues.
let mediaSocket: Socket | null = null;

export function connectMediaSocket(token: string): Socket {
  if (mediaSocket) {
    mediaSocket.disconnect();
  }
  const s = io(import.meta.env.VITE_MEDIA_SERVER_URL, {
    // Asked again on every reconnect: after hours in a call the first token may have run out,
    // and a reconnect with it was refused for good (no sound until a manual re-join).
    auth: (cb) => cb({ token: getAuthToken() ?? token }),
    autoConnect: true,
  });
  // (2026-12-03) The desktop app sat open for days, its login ran out and the media server refused it
  // ("Invalid or expired token"): socket.io never retries a refusal by the server, so voice never connected
  // and only the web app (fresh login) worked. Now: renew the login and try again (a few times, slower each time).
  let tries = 0;
  s.on("connect", () => (tries = 0));
  s.on("connect_error", (err) => {
    if (s.active || mediaSocket !== s || tries >= 5) return; // a network error: socket.io retries by itself
    tries++;
    console.warn("SFU media socket refused:", err.message, "→ renewing the login, try", tries);
    void keepLoginFresh().finally(() => {
      window.setTimeout(() => {
        if (mediaSocket === s && !s.connected) s.connect();
      }, 500 * tries);
    });
  });
  mediaSocket = s;
  return s;
}

export function getMediaSocket(): Socket | null {
  return mediaSocket;
}

export function disconnectMediaSocket() {
  mediaSocket?.disconnect();
  mediaSocket = null;
}
