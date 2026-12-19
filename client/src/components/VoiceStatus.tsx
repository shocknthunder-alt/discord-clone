import { tr } from "../i18n";
import { HeadphoneIcon, MicIcon } from "./HudIcons";

/** What a person in voice can do right now: "muted" = we don't hear them, "deafened" = they
 * don't hear us (deafen normally mutes too, but an old client may send only one of them). */
export function voiceStatusText(isMuted: boolean, isDeafened: boolean): string {
  if (isDeafened && isMuted) return tr("Без микрофон и без звук — не говори и не чува", "Muted and deafened — can't talk or hear");
  if (isDeafened) return tr("Без звук — не чува останалите", "Deafened — can't hear anyone");
  if (isMuted) return tr("Без микрофон — не го чувате", "Muted — you can't hear them");
  return "";
}

function shortText(isMuted: boolean, isDeafened: boolean): string {
  if (isDeafened && isMuted) return tr("Не говори · Не чува", "Muted · Deafened");
  if (isDeafened) return tr("Не чува", "Deafened");
  return tr("Без микрофон", "Muted");
}

/** Small red crossed-out mic / headphones for the channel list rows (one icon per state). */
export function VoiceStatusIcons({ isMuted, isDeafened, size = 14 }: { isMuted: boolean; isDeafened: boolean; size?: number }) {
  if (!isMuted && !isDeafened) return null;
  return (
    <span className="voice-status-icons" title={voiceStatusText(isMuted, isDeafened)}>
      {isMuted && (
        <span className="vs-icon muted" data-state="muted">
          <MicIcon size={size} color="#f23f43" slash="#f23f43" muted />
        </span>
      )}
      {isDeafened && (
        <span className="vs-icon deafened" data-state="deafened">
          <HeadphoneIcon size={size} color="#f23f43" slash="#f23f43" muted />
        </span>
      )}
    </span>
  );
}

/** Round red badge(s) on the corner of a voice tile's avatar / camera. */
export function VoiceStatusBadges({ isMuted, isDeafened }: { isMuted: boolean; isDeafened: boolean }) {
  if (!isMuted && !isDeafened) return null;
  return (
    <div className="vs-badges" title={voiceStatusText(isMuted, isDeafened)}>
      {isMuted && (
        <span className="vs-badge" data-state="muted">
          <MicIcon size={14} color="#ffffff" slash="#ffffff" muted />
        </span>
      )}
      {isDeafened && (
        <span className="vs-badge" data-state="deafened">
          <HeadphoneIcon size={14} color="#ffffff" slash="#ffffff" muted />
        </span>
      )}
    </div>
  );
}

/** The line under a tile's name: a red pill when muted / deafened, a quiet mic when all is on. */
export function VoiceStatusPill({ isMuted, isDeafened }: { isMuted: boolean; isDeafened: boolean }) {
  if (!isMuted && !isDeafened) {
    return (
      <div className="vs-pill ok" title={tr("Микрофонът и звукът са пуснати", "Mic and sound are on")}>
        <MicIcon size={13} color="currentColor" />
      </div>
    );
  }
  return (
    <div className={`vs-pill ${isDeafened ? "deafened" : "muted"}`} title={voiceStatusText(isMuted, isDeafened)}>
      {isMuted && <MicIcon size={13} color="#ffffff" slash="#ffffff" muted />}
      {isDeafened && <HeadphoneIcon size={13} color="#ffffff" slash="#ffffff" muted />}
      <span>{shortText(isMuted, isDeafened)}</span>
    </div>
  );
}
