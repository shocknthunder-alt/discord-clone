import { useEffect, useRef, useState, type ReactNode } from "react";
import { tr } from "../i18n";

/** Wraps a game view so it can go full screen; returns the wrapper + the header button. */
export function useGameFullscreen() {
  const ref = useRef<HTMLDivElement>(null);
  const [on, setOn] = useState(false);
  useEffect(() => {
    const onFs = () => setOn(!!ref.current && document.fullscreenElement === ref.current);
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);
  const toggle = () => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    else void ref.current?.requestFullscreen().catch(() => {});
  };
  const button = (
    <button className="server-settings-button" onClick={toggle} title={tr("Цял екран (Esc за изход)", "Full screen (Esc to exit)")}>
      ⛶
    </button>
  );
  const wrap = (children: ReactNode) => (
    <div ref={ref} className={`game-fs-wrap ${on ? "on" : ""}`}>
      {children}
      {on && (
        <button className="game-fs-exit" onClick={toggle} title={tr("Изход от цял екран (Esc)", "Exit full screen (Esc)")}>
          🗗
        </button>
      )}
    </div>
  );
  return { button, wrap };
}
