import React from "react";

/**
 * When the page crashes (an error while drawing, or before React even started) the screen used to
 * stay black — a friend's Android app after sign-in (2026-12-07). Now it says what broke, with a
 * reload button and the error to copy, so a screenshot tells us the cause.
 */

function describe(err: unknown): string {
  if (err instanceof Error) return `${err.name}: ${err.message}\n${(err.stack ?? "").split("\n").slice(0, 8).join("\n")}`;
  return String(err);
}

function info(): string {
  const cap = (window as { Capacitor?: { getPlatform?: () => string } }).Capacitor;
  return [
    `url: ${location.pathname}`,
    `app: ${cap ? `android shell (${cap.getPlatform?.() ?? "?"})` : (window as { shmirkaDesktop?: unknown }).shmirkaDesktop ? "desktop" : "browser"}`,
    `ua: ${navigator.userAgent}`,
    `size: ${window.innerWidth}×${window.innerHeight}`,
  ].join("\n");
}

export function CrashView({ error }: { error: string }) {
  const text = `${error}\n\n${info()}`;
  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "#1c1812",
        color: "#eee",
        font: "15px system-ui, sans-serif",
        padding: "24px 18px",
        overflow: "auto",
        zIndex: 2147483647,
      }}
    >
      <h2 style={{ margin: "0 0 8px" }}>😵 Нещо се счупи</h2>
      <p style={{ margin: "0 0 14px", opacity: 0.8 }}>Снимай този екран и го прати — така ще видим какво е станало.</p>
      <div style={{ display: "flex", gap: 10, marginBottom: 14, flexWrap: "wrap" }}>
        <button onClick={() => location.reload()} style={btn}>
          🔄 Презареди
        </button>
        <button onClick={() => void navigator.clipboard?.writeText(text).catch(() => {})} style={btn}>
          📋 Копирай грешката
        </button>
        <button
          onClick={() => {
            try {
              localStorage.removeItem("token");
              localStorage.removeItem("user");
            } catch {
              /* ignore */
            }
            location.href = "/login";
          }}
          style={{ ...btn, background: "#3a2a22" }}
        >
          🚪 Изход
        </button>
      </div>
      <pre style={{ whiteSpace: "pre-wrap", wordBreak: "break-word", fontSize: 12, background: "#0006", padding: 12, borderRadius: 8 }}>{text}</pre>
    </div>
  );
}

const btn: React.CSSProperties = {
  background: "#c8a24a",
  color: "#1c1812",
  border: 0,
  borderRadius: 8,
  padding: "10px 14px",
  fontWeight: 700,
  fontSize: 15,
};

export class CrashBoundary extends React.Component<{ children: React.ReactNode }, { error: string | null }> {
  state = { error: null as string | null };
  static getDerivedStateFromError(err: unknown) {
    return { error: describe(err) };
  }
  componentDidCatch(err: unknown) {
    console.error("crash", err);
  }
  render() {
    return this.state.error ? <CrashView error={this.state.error} /> : this.props.children;
  }
}

/** Errors outside React's drawing (start-up, event handlers) only matter if the page is empty. */
export function watchForBlankCrash(root: HTMLElement, show: (error: string) => void) {
  let shown = false;
  const check = (err: unknown) => {
    window.setTimeout(() => {
      if (shown || root.childElementCount) return;
      shown = true;
      show(describe(err));
    }, 300);
  };
  window.addEventListener("error", (e) => check(e.error ?? e.message));
  window.addEventListener("unhandledrejection", (e) => check(e.reason));
}
