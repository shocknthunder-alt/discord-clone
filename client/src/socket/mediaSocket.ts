import { io, type Socket } from "socket.io-client";
import { getAuthToken } from "../store/authStore";

// Separate connection from the main app socket (socket.ts) — this one talks only to the
// mediasoup SFU server (a different host entirely), carrying nothing but WebRTC signaling
// for voice/video. Authenticated with the same JWT the main server issues.
let mediaSocket: Socket | null = null;

export function connectMediaSocket(token: string): Socket {
  if (mediaSocket) {
    mediaSocket.disconnect();
  }
  mediaSocket = io(import.meta.env.VITE_MEDIA_SERVER_URL, {
    // Asked again on every reconnect: after hours in a call the first token may have run out,
    // and a reconnect with it was refused for good (no sound until a manual re-join).
    auth: (cb) => cb({ token: getAuthToken() ?? token }),
    autoConnect: true,
  });
  return mediaSocket;
}

export function getMediaSocket(): Socket | null {
  return mediaSocket;
}

export function disconnectMediaSocket() {
  mediaSocket?.disconnect();
  mediaSocket = null;
}
