import { useDmStore } from "../store/dmStore";
import { useServerStore } from "../store/serverStore";
import { useVoiceStore, type ConnectionQuality } from "../store/voiceStore";
import { tr } from "../i18n";
import { useState } from "react";
import { createPortal } from "react-dom";
import { useVoiceChannel, voiceReport } from "../webrtc/useVoiceChannel";

const QUALITY_COLOR: Record<ConnectionQuality, string> = {
  good: "#23a559",
  medium: "#f0b232",
  poor: "#da373c",
  unknown: "var(--t-4)",
};

export function SignalIcon({ quality, size = 16 }: { quality: ConnectionQuality; size?: number }) {
  const color = QUALITY_COLOR[quality];
  const activeBars = quality === "good" ? 3 : quality === "medium" ? 2 : quality === "poor" ? 1 : 0;

  return (
    <svg width={size} height={size * 0.85} viewBox="0 0 16 14" aria-hidden>
      {[0, 1, 2].map((i) => {
        const barHeight = 4 + i * 4;
        return (
          <rect
            key={i}
            x={i * 6}
            y={14 - barHeight}
            width="4"
            height={barHeight}
            rx="1"
            fill={i < activeBars ? color : "var(--c-line)"}
          />
        );
      })}
    </svg>
  );
}

export default function VoiceStatusBar() {
  const activeVoiceChannelId = useVoiceStore((s) => s.activeVoiceChannelId);
  const voiceChannels = useServerStore((s) => s.voiceChannels);
  const conversations = useDmStore((s) => s.conversations);
  const isScreenSharing = useVoiceStore((s) => s.isScreenSharing);
  const { toggleScreenShare } = useVoiceChannel();
  const [report, setReport] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  if (!activeVoiceChannelId) return null;

  let label = tr("Свързан с гласа", "Voice Connected");
  if (activeVoiceChannelId.startsWith("dm:")) {
    const conversationId = activeVoiceChannelId.slice(3);
    const conversation = conversations.find((c) => c.id === conversationId);
    if (conversation) label = conversation.otherUser.username;
  } else {
    const channel = voiceChannels.find((c) => c.id === activeVoiceChannelId);
    if (channel) label = channel.name;
  }

  return (
    <div className="voice-status-bar">
      <div className="voice-status-bar-row">
        <div className="voice-status-bar-text">
          <div className="voice-status-bar-title">{tr("Свързан с гласа", "Voice Connected")}</div>
          <div className="voice-status-bar-subtitle">{label}</div>
        </div>
        <button
          className="voice-report-button"
          title={tr("🩺 Отчет за гласа: засича ли ти разговорът? Натисни веднага след това — ще каже дали е от мрежата, от компютъра или от другия човек.", "🩺 Voice report")}
          onClick={() => {
            const text = voiceReport();
            if (!text) return;
            setReport(text);
            setCopied(false);
            void navigator.clipboard?.writeText(text).then(() => setCopied(true)).catch(() => {});
          }}
        >
          🩺
        </button>
      </div>
      {report &&
        createPortal(
          <div className="voice-report-backdrop" onClick={() => setReport(null)}>
            <div className="voice-report-modal" onClick={(e) => e.stopPropagation()}>
              <h3>🩺 {tr("Отчет за гласа", "Voice report")}</h3>
              <pre className="voice-report-text">{report}</pre>
              <div className="voice-report-actions">
                <span className="voice-report-hint">
                  {copied ? tr("✔ Копирано — постави го в чата (Ctrl+V).", "✔ Copied") : tr("Копирай и го прати в чата.", "Copy and paste it in chat.")}
                </span>
                <button
                  onClick={() => {
                    const text = voiceReport() ?? report;
                    setReport(text);
                    void navigator.clipboard?.writeText(text).then(() => setCopied(true)).catch(() => {});
                  }}
                >
                  📋 {tr("Обнови и копирай", "Refresh + copy")}
                </button>
                <button onClick={() => setReport(null)}>{tr("Затвори", "Close")}</button>
              </div>
            </div>
          </div>,
          document.body,
        )}
      <button
        className={`voice-stream-toggle ${isScreenSharing ? "on" : ""}`}
        onClick={() => toggleScreenShare()}
      >
        <span className="hud-live-dot" />
        {isScreenSharing
          ? tr("Цъкни тук, за да спреш стрийма", "Click here to stop streaming")
          : tr("Цъкни тук, за да пуснеш стрийм", "Click here to start stream")}
      </button>
    </div>
  );
}
