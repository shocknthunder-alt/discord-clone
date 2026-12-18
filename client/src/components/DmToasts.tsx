import { create } from "zustand";
import { useEffect } from "react";
import { useDmStore } from "../store/dmStore";
import { useMobileStore } from "../store/mobileStore";
import { tr } from "../i18n";
import "./dmToasts.css";

/**
 * 💬 "X ти писа" — a card at the top of the screen for every direct message that arrives while that
 * conversation isn't open: who wrote, their picture, the start of the message. Click = open the chat.
 * One card per person (a new message from them replaces the text and counts up), hides after 10 s
 * unless the pointer is on it.
 */
export interface DmToast {
  conversationId: string;
  authorId: string;
  name: string;
  avatarUrl: string | null;
  preview: string;
  count: number;
  at: number;
}

interface DmToastState {
  toasts: DmToast[];
  push: (t: Omit<DmToast, "count" | "at">) => void;
  dismiss: (conversationId: string) => void;
}

const MAX_SHOWN = 3;
const HIDE_AFTER_MS = 10_000;

export const useDmToastStore = create<DmToastState>((set) => ({
  toasts: [],
  push: (t) =>
    set((s) => {
      const old = s.toasts.find((x) => x.conversationId === t.conversationId);
      const next: DmToast = { ...t, count: (old?.count ?? 0) + 1, at: Date.now() };
      const rest = s.toasts.filter((x) => x.conversationId !== t.conversationId);
      return { toasts: [next, ...rest].slice(0, MAX_SHOWN) };
    }),
  dismiss: (conversationId) => set((s) => ({ toasts: s.toasts.filter((x) => x.conversationId !== conversationId) })),
}));

/** Opens a direct conversation (and on phones its pane). */
export function openDmConversation(conversationId: string) {
  const dm = useDmStore.getState();
  dm.setView("dms");
  dm.setActiveConversation(conversationId);
  useMobileStore.getState().showContent();
  useDmToastStore.getState().dismiss(conversationId);
}

function ToastCard({ t }: { t: DmToast }) {
  const dismiss = useDmToastStore((s) => s.dismiss);
  useEffect(() => {
    const id = window.setTimeout(() => dismiss(t.conversationId), HIDE_AFTER_MS);
    return () => window.clearTimeout(id);
  }, [t.at, t.conversationId, dismiss]);

  return (
    <div
      className="dm-toast"
      role="button"
      tabIndex={0}
      onClick={() => openDmConversation(t.conversationId)}
      onKeyDown={(e) => e.key === "Enter" && openDmConversation(t.conversationId)}
      title={tr("Отвори разговора", "Open the conversation")}
    >
      <div className="dm-toast-avatar">
        {t.avatarUrl ? <img src={t.avatarUrl} alt="" /> : <span>{t.name.slice(0, 2).toUpperCase()}</span>}
        <i className="dm-toast-bubble">💬</i>
      </div>
      <div className="dm-toast-body">
        <div className="dm-toast-head">
          <b>{t.name}</b> {tr("ти писа", "messaged you")}
          {t.count > 1 && <span className="dm-toast-count">{t.count}</span>}
        </div>
        <div className="dm-toast-text">{t.preview || "…"}</div>
        <div className="dm-toast-hint">{tr("Цъкни, за да отговориш", "Click to reply")}</div>
      </div>
      <button
        className="dm-toast-close"
        title={tr("Затвори", "Close")}
        onClick={(e) => {
          e.stopPropagation();
          dismiss(t.conversationId);
        }}
      >
        ×
      </button>
    </div>
  );
}

export default function DmToasts() {
  const toasts = useDmToastStore((s) => s.toasts);
  // Opening the conversation some other way clears its card too.
  const active = useDmStore((s) => (s.view === "dms" ? s.activeConversationId : null));
  useEffect(() => {
    if (active) useDmToastStore.getState().dismiss(active);
  }, [active]);
  if (toasts.length === 0) return null;
  return (
    <div className="dm-toasts">
      {toasts.map((t) => (
        <ToastCard key={t.conversationId} t={t} />
      ))}
    </div>
  );
}
