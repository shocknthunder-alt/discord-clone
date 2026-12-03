import axios from "axios";
import { getAuthToken, renewAuthToken, useAuthStore } from "../store/authStore";
import { getSocket } from "../socket/socket";

export const http = axios.create({
  baseURL: import.meta.env.VITE_API_URL,
});

http.interceptors.request.use((config) => {
  const token = getAuthToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

/**
 * One renewal at a time: an expired login is first renewed with POST /api/auth/refresh (the server accepts our own
 * token up to 30 days past its expiry). Resolves to the new token, null when the server says the login is really dead,
 * and throws on a network / server error (then nobody is logged out). (2026-12-03)
 */
let refreshing: Promise<string | null> | null = null;
function refreshLogin(): Promise<string | null> {
  if (!refreshing) {
    const token = getAuthToken();
    refreshing = (token
      ? axios
          .post<{ token: string }>(`${import.meta.env.VITE_API_URL ?? ""}/api/auth/refresh`, {}, { headers: { Authorization: `Bearer ${token}` }, timeout: 15_000 })
          .then((r) => r.data.token || null)
          .catch((e: { response?: { status?: number } }) => {
            if (e?.response?.status === 401) return null;
            throw e;
          })
      : Promise.resolve(null)
    ).finally(() => window.setTimeout(() => (refreshing = null), 1000));
  }
  return refreshing;
}

/** renew the login now if it is old (kept running while the app is open, see AppShell) */
export async function keepLoginFresh() {
  try {
    const t = await refreshLogin();
    if (t) {
      renewAuthToken(t);
      const socket = getSocket();
      if (socket) socket.auth = { token: t };
    }
  } catch {
    // offline / server asleep: try again next time
  }
}

http.interceptors.response.use(
  (res) => {
    // Sliding session: the server hands out a fresh token while the app is being used.
    const fresh = res.headers["x-refreshed-token"];
    if (typeof fresh === "string" && fresh) {
      renewAuthToken(fresh);
      const socket = getSocket();
      if (socket) socket.auth = { token: fresh }; // used on its next reconnect
    }
    return res;
  },
  async (err) => {
    // The login expired (or the account is gone): every request fails from now on, so go to the
    // login page instead of a "logged in" app where nothing works. Wrong password on the login
    // form itself has no token yet and isn't affected.
    // Only the session check's own answers count — a wrong *current password* is a 401 too.
    const status = err?.response?.status;
    const reason = err?.response?.data?.error;
    const sessionDead = reason === "Invalid or expired token" || reason === "Missing token";
    const sentToken = typeof err?.config?.headers?.Authorization === "string";
    if (status === 401 && sessionDead && sentToken && useAuthStore.getState().token) {
      // (2026-12-03) try to renew the login first; only a refused renewal logs out
      const cfg = err.config as (typeof err.config & { _renewed?: boolean }) | undefined;
      if (cfg && !cfg._renewed) {
        let fresh: string | null;
        try {
          fresh = await refreshLogin();
        } catch {
          return Promise.reject(err); // the server can't be reached right now: keep the login
        }
        if (fresh) {
          renewAuthToken(fresh);
          const socket = getSocket();
          if (socket) socket.auth = { token: fresh };
          cfg._renewed = true;
          cfg.headers.Authorization = `Bearer ${fresh}`;
          return http.request(cfg);
        }
      }
      useAuthStore.getState().logout(`401 ${reason} · ${cfg?.method ?? ""} ${cfg?.url ?? ""}`);
    }
    return Promise.reject(err);
  },
);
