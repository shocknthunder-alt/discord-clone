// Shmirka web client entry (deploy 2026-12-05 after the repo went public again: a blocked deployment cannot be redeployed on Hobby).
import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./index.css";
import "./components/chatExtras.css";
import "./mobile.css";
import { applyTheme, getStoredThemeId } from "./theme/themes";
import { initAppPrefs } from "./utils/appPrefs";
import { preventStrayFileDrops } from "./hooks/useImageDrop";
import { registerServiceWorker } from "./native/push";
import { captureInstallPrompt } from "./native/install";
import { startCursor } from "./cursors/cursorStore";
import "./cursors/cursors.css";
import { CrashBoundary, CrashView, watchForBlankCrash } from "./components/CrashScreen";

applyTheme(getStoredThemeId());
startCursor();
initAppPrefs();
preventStrayFileDrops();
registerServiceWorker();
// 💤 decorative animations pause while the window isn't focused (.win-blur in the CSS)
{
  const set = () => document.documentElement.classList.toggle("win-blur", !document.hasFocus());
  window.addEventListener("focus", set);
  window.addEventListener("blur", set);
  set();
}
captureInstallPrompt();

const rootEl = document.getElementById("root")!;
// A crash used to leave a black screen (Android app, 2026-12-07): now the error is shown.
watchForBlankCrash(rootEl, (error) => {
  const box = document.createElement("div");
  document.body.appendChild(box);
  ReactDOM.createRoot(box).render(<CrashView error={error} />);
});
ReactDOM.createRoot(rootEl).render(
  <React.StrictMode>
    <CrashBoundary>
      <App />
    </CrashBoundary>
  </React.StrictMode>,
);
