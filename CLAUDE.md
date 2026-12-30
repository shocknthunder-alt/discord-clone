# ШмиркаТа (repo: discord-clone) — context for Claude

Friend-group Discord/Slack-style app, built iteratively with the owner (Bulgarian speaker; short
messages + screenshots; expects: implement → type-check → commit → push → deploy). Reply in Bulgarian.
Owner pronouns unknown: use they/them.

## Layout / deploys
- `client` Vite+React+Zustand → Vercel (auto on push to `main`), https://shmirka.vercel.app
- `server` Express+Socket.IO+Prisma+Postgres(Neon) → Render (auto; runs `prisma migrate deploy` on start;
  build command scoped to shared+server, set in the Render dashboard). Prod URL: https://discord-clone-xhmz.onrender.com
- `media-server` mediasoup SFU on **Hetzner Cloud CPX02** (Helsinki, 1 vCPU/1 GB + 2 GB swap, 20 TB traffic,
  ~€6.6/mo, since 2026-11-12) → **manual deploy**: `ssh -i ~/.ssh/hetzner_ed25519 root@65.21.151.146`, then as
  user `shmirka` in `~/discord-clone`: git pull, `npm ci -w media-server`, `npm run build -w media-server`;
  `systemctl restart shmirka-media.service` (restart drops calls). nginx + certbot, ufw (22/80/443, 44444 tcp+udp).
  URL https://65.21.151.146.nip.io = Vercel env `VITE_MEDIA_SERVER_URL` (change there + Redeploy).
  UDP buffers (2026-12-16): the one WebRtcServer socket had the 208 KB default and the kernel dropped packets of 40 Mbps
  streams (viewers 23 of 44 fps; check `ss -uamn "sport = :44444"` d<N> / `RcvbufErrors`) → `/etc/sysctl.d/90-shmirka-udp.conf`
  (rmem/wmem max 16 MB, default 8 MB) + `recvBufferSize`/`sendBufferSize` 8 MB in mediasoupConfig.ts.
  Measured: 1 viewer of a ~35 Mbps stream ≈ 24% CPU — upgrade to CPX22 via Rescale if 4+ viewers stutter.
  Old Oracle SFU (https://130.61.251.202.nip.io, `~/.ssh/oracle_sfu_ed25519 ubuntu@`) still running as fallback.
- `packages/shared` types + socket events (rebuild with `npm run build -w packages/shared` before tsc).
- `desktop` Electron shell (loads the live site). **Self-update since 1.6.0** (electron-updater, GitHub
  Releases of this public repo): bump `desktop/package.json` version, then in `desktop/`
  `GH_TOKEN=... npm run release` (or `npm run dist` + upload `dist/Shmirka-Setup-X.exe`, `.blockmap` and
  `latest.yml` to a GitHub release tagged `vX`). Apps check every 30 min, download quietly, page shows
  "Рестартирай" (DesktopUpdateBanner); shells < 1.6.0 get a one-time "install the new version" banner.
  First GitHub release: v1.6.1 (2026-11-14, owner uploads manually — no `gh`/token here). Download links
  (`DESKTOP_DOWNLOAD_URL`) point to `/releases/latest`, so no more Drive uploads.
- Windows machine: Git Bash + PowerShell; prefer the Write tool for files with quotes/heredocs.
- Type-check: `npx tsc --noEmit -p client/tsconfig.json` and `-p server/tsconfig.json`. Commit trailer: Co-Authored-By.
- `prisma migrate dev` locally hits the PRODUCTION Neon DB — write migrations by hand when possible.

## What exists (all deployed unless noted)
- Text chat: Slack-style message toolbar (reactions, reply threads, ⋮ menu), custom emojis, live channel
  rename, drag-and-drop channel reorder, **message search** (Ctrl+K, all channels, jump-to-message).
- Voice (SFU): mic processing/noise gate (2026-12-05: chain = highpass → **GTCRN** (`webrtc/gtcrn.ts`, @sapphi-red/web-noise-suppressor, worklet source patched to post "ready") → RNNoise only as the speech detector of Само глас (`denoise:false`; it cleans itself only if GTCRN fails) → gate; `MicProcessingHandle.chain()`; NVIDIA Broadcast / SteelSeries Sonar / AMD Noise Suppression / Krisp virtual mics are picked automatically (`webrtc/denoiseMic.ts`, pref `audioAutoDenoiseMic`, our cleaning skipped, a silent one = back to the usual mic; `voiceStore.micDenoiser`); e2e turns AI off (the fake mic is a beep) and tests the chain in 28-mic-processing), push-to-talk (browser only — global PTT needs the desktop app),
  **camera**, screen share with Smooth (60fps, H.264 if router offers it) / Sharp modes, single layer,
  movable user tiles (unlock layout), LIVE banner/edge/title for the streamer, music player (YouTube,
  synced; collapsed/expanded persisted; default volume 10 (old saved 15 migrates to 10)); others' voices default 100% (`DEFAULT_PEER_VOLUME`, was 50; saved up to 200).
- Stream **frames** (Settings → Stream Frame; button 🎬 while watching): retro TV, cinema, monitor, neon,
  furry monster, dark fantasy, PoE2, fire&ice, dragon, berserker, pickle jar. Image frames are cut-outs in
  `client/public/tv/*.webp` (made with GrabCut/Pillow; geometry in `client/src/components/streamFrames.tsx`).
- **Themes**: 15+ palettes via CSS variables (`client/src/theme/themes.ts`), default Path of Exile 2.
- **Trivia channel** (`🎲 trivia`, type="trivia"): IRC-style bot (`server/src/trivia/*`), free-text answers,
  hints, streaks, `!trivia [n] [category|en]`, `!top`, `!score`, `!cats`; ~990 Bulgarian questions + endless
  math/anagrams + English from OpenTDB/The Trivia API.
- **Events board** (📅 above Text Channels; `ServerEvent`/`EventRsvp`, `server/src/events/scheduler.ts`):
  name/description/date/time/end/cover image/voice channel or place/limit+reserves/daily-weekly repeat,
  RSVP ✅/🤔/❌, today banner + 📅 dot on the server icon, toasts for new events, personal reminders
  (Settings → Известия, 5/15/60 min) done client-side; the "Събития" bot posts in #general 15 min before
  (server, every 30 s — missed if Render is asleep). .ics + Google Calendar export.
- **Ranks & permissions** (`Role`, `Membership.roleId`; bit flags in `packages/shared/src/permissions.ts`,
  server checks in `server/src/permissions.ts` — `can()` / `outranks()`): one rank per member, default rank
  "Член" auto-created; owner = everything; you only manage people/ranks BELOW yours. Server Settings has
  Общи / Рангове / Членове tabs. Usernames are coloured by rank.
- **Member list** on the right (👥 in the chat header toggles it): online grouped by rank, then offline,
  🔊 shows who is in voice; click → message / rank / move / disconnect / kick. Voice channels show a count.
  Drag a person onto another voice channel to move them (`voice:move-member` → `voice:moved`, the moved
  client re-joins itself).
- Voice HUD buttons are docked by default at the bottom of the channel list (2 rows of 4 + lock button);
  `hudLayoutV2` reset everyone's saved HUD positions once.
- 🔇 Mute / deafen sounds (2026-12-08, pref `muteSound`, toggle right under „Звук при пуснат стрийм“ in Settings): synth blips in
  `voiceSounds.ts` `playMuteSound` (falling = off, rising = on; deafen 3 notes); mine in toggleMute/toggleDeafen, others' on
  `VoicePeerState` changes only (deafen also sends a mute → one blip), others' silent while I'm deafened. e2e 05.
- Update banner: polls `/version.json`; silent reload if not in voice and tab hidden.

- **yogurthub music** (friend's Navidrome/Subsonic; octo.* = library + Tidal on demand): Render env
  `SUBSONIC_URL` (https://octo.yogurthub.xyz), `SUBSONIC_USER`, `SUBSONIC_PASSWORD` (never in the repo).
  `server/src/music/subsonic.ts` + `/api/music/subsonic/*`; socket `music:add-tracks`; queue items with
  `source:"subsonic"` + signed `streamUrl` (192k MP3 transcode, not seekable → `&timeOffset=N` for the
  shared position); client plays them in an `<audio>` in `musicPlayerEngine.ts`; 🎧 button → SubsonicSearchModal.
- **Remote control** (ticket 001, desktop 1.7.0+ streamer): viewer "🖱 Поискай контрол" on a watched
  stream → streamer prompt Разреши/Откажи → viewer's mouse/keys over the picture (`rc-capture` overlay in
  ScreenSharePlayer, coords 0..1 of the letterboxed video) relayed by the server (`control:*`, same voice
  channel only) → `desktop/remoteControl.js` injects with SendInput via **koffi** (screen = display bounds,
  window = DWM frame bounds; scan codes from uiohook keycodes). Safety: red always-on-top bar with Спри,
  Ctrl+Alt+Esc, streamer moving own mouse, stream end/leave/reload all stop it; held keys released.
  Client logic in `client/src/webrtc/remoteControl.ts`. Not from pop-out windows; anti-cheat games may ignore it.
- **Google / Microsoft sign-in**: Render env `GOOGLE_CLIENT_ID`, `MICROSOFT_CLIENT_ID` (public IDs; no
  secrets). Client gets an ID token (Google Identity Services button / MSAL `loginPopup`, redirect page
  `client/public/msal-redirect.html`), server verifies it with `jose` against the providers' JWKS
  (`server/src/utils/oauth.ts`, `controllers/oauth.controller.ts`); `OAuthIdentity` table links accounts.
  Same e-mail: Google (email_verified) links directly, Microsoft asks the password once (`/oauth/link`).
  New people get an account with a random password. Desktop app: Google refuses embedded sign-in, so the
  button opens the system browser at `/desktop-login?code=` and the app polls `/api/auth/handoff/:code`.
- **Accounts**: login with e-mail OR username; Settings → Акаунт и парола (change password/e-mail);
  login page: Забравена парола / Забравен имейл (masked) / Смяна на паролата; `/reset-password?token=`
  page. Reset tokens use a key derived from JWT_SECRET (never valid as sessions) + a fingerprint of the
  current password hash (single use). E-mail only if Render env `BREVO_API_KEY` + `MAIL_FROM` are set;
  otherwise the server OWNER makes a 24 h link (Членове → person → 🔑 Линк за нова парола).

- **🔗 Discord bridge** (2026-12-07, `media-server/src/discordBridge.ts`): a Discord bot (discord.js + @discordjs/voice + @discordjs/opus,
  token = env `DISCORD_BOT_TOKEN` in media-server/.env on Hetzner, never in the repo) links ONE Discord voice channel with ONE of ours,
  only while both sides have people (12 s grace). Config `bridge.json` (cwd, or `BRIDGE_FILE`), set by the server OWNER in Server
  Settings → 🔗 Discord (`DiscordBridgeTab.tsx`, own media socket, `bridge:get` / `bridge:set`; owner checked via the main API
  `GET /api/servers/:id` with the caller's token, `API_URL`). Discord → us: every Discord person = virtual SFU peer `discord:<id>`
  with an audio producer on a DirectTransport (their Opus packets re-wrapped in RTP, no decoding); client shows them as tiles
  "Name · Discord" (`onAudioStream` appData, socketId = userId, kept by applyPeerSnapshot). Us → Discord: our mic producers consumed
  on the DirectTransport, decoded, mixed every 20 ms, encoded, played by the bot (paused when silent). Voice only. e2e 32 uses
  `BRIDGE_FAKE=1` (pretend Discord person playing a tone, `GET /__bridge` counts what would go to Discord).
  **2026-12-09 several pairs** (`BridgeConfig.pairs`, same Discord server; top-level ids = pairs[0] for old pages): Discord allows a bot in
  ONE voice channel per server, so it sits in the pair with people on both sides (fullest first) and FOLLOWS them (current pair empty
  + another wanted for 3 s = stop + start there). Status `pairs[]` per row; tab rows "link ↔ our channel" + ➕. e2e 32 test 2
  (`GET /__bridge/move?to=<discordChannelId>` moves the pretend person). Simultaneous calls would need a 2nd bot token.
- **Soundboard sources up to 1 h / 300 MB** (2026-12-07, `SoundboardPanel.tsx`): ≤ 5 min (`LONG_SEC`) decoded whole as before;
  longer = pick a place (slider + ▶ listen) → `utils/longAudio.ts` `captureWindow` pulls out ~24 s (2× playback, no pitch keep,
  into a 96 kHz AudioContext → 48 kHz samples; any playable format, exact position) → WaveformTrimmer. Only the ≤ 10 s cut is
  uploaded. e2e `31-soundboard-long` (SB_FILES=a.mp3;b.webm for more formats).
- **Clips / voice messages / watch together / overlay** (2026-11-15):
  - Attachments ride in `imageUrl` with a URL fragment (`#voice=<ms>.<peaks>`, `#clip=<ms>`,
    `client/src/utils/attachments.ts`), uploaded to Cloudinary `video/upload` (clips play the `.mp4`
    Cloudinary makes). ChatImage dispatches to VoiceMessage/ChatVideo.
  - ✂️ Клип (last 30 s): `webrtc/clipBuffer.ts` → worker `clipWorker.ts` (MediaStreamTrackProcessor on cloned
    tracks → WebCodecs H.264 with a keyframe every 1 s we request + Opus, ~35 s kept) → `webmMux.ts` (own
    WebM writer, checked with ffprobe). MediaRecorder ignored keyframe requests → 5 s clips. Setting `clipBuffer`.
    Clip audio (2026-11-24) = `ClipAudioMix` (WebAudio, 48 kHz + limiter): the stream's sound + the call's voices
    (`getClipVoiceTracks`: others' mic consumers, own processed mic — silent when muted), re-synced every 2 s;
    prefs `clipVoices` / `clipMyMic` (Settings → Клипове).
  - Screen-share adaptation also cuts on UPLOAD packet loss (remote-inbound-rtp; 8% once / 4% twice → 80% of the
    sent rate, +15% after 30 s clean); 📊 shows "Загуби при качване" + the ceiling.
  - 📺 in the music player: the synced YouTube iframe box (never moved in the DOM) is repositioned
    over `MusicVideoWindow`.
  - Desktop 1.8.0 `overlay.js`/`overlay.html`: click-through always-on-top window, shown only when the
    foreground window covers its display without a title bar (koffi) and our window isn't focused;
    fed by `DesktopOverlayFeed` via `overlay-update`. Settings → Глас → Овърлей в игрите.

- **Chat upgrades** (2026-11-16):
  - **Formatting** `client/src/utils/markdown.tsx` (own parser: **b** *i* __u__ ~~s~~ `code` ```block```
    ||spoiler|| > quote # heading -# small, \ escapes, <link> = no preview) via `MessageText.tsx` in
    channel/thread/DM views. Message box is `ChatTextarea` (Enter sends, Shift+Enter new line, @-suggestions).
  - **@mentions** `packages/shared/src/mentions.ts` (whole-name match, names may contain spaces; @everyone/@here).
    Server `notifyMentions` in chat.gateway → `mention:new` to `user:<id>` rooms; client `mentionStore`
    (red @N on channel + server icon, cleared when viewed), ding `playMentionSound`, notification click jumps.
  - **📌 Pins**: `Message.pinnedAt/pinnedById` (migration 20261116120000), `message:pin` (any member, max 50
    per channel) → `message:pinned`; `GET /api/text-channels/:id/pins`; `PinsPanel` from the 📌 header button.
  - **Link previews**: `GET /api/media/unfurl?url=` (`server/src/utils/unfurl.ts`: public IPs only, 6 s,
    512 KB, 6 h cache; YouTube via oEmbed) → `LinkPreviews.tsx` (YouTube plays inline). Pref `linkPreviews`.
  - **GIFs**: Tenor API died 2026-06-30 → GIPHY via `/api/media/gifs/*`; needs Render env `GIPHY_API_KEY`
    (button hidden without it). GIF is sent as `imageUrl`.
  - **🎮 What I'm playing**: desktop 1.9.0 `activity.js` (koffi K32EnumProcesses + exe paths every 15 s; known
    exe list + Steam/Epic/Xbox/GOG/EA/Ubisoft/Riot library folder names) → `onActivity` → `ActivityReporter`
    → `presence:activity` → server memory map (`server/src/presence/activity.ts`, cleared on disconnect) →
    `presence:activity-updated`; `MemberDTO.activity`; shown in member list + 🎮 in voice lists. Pref `shareActivity`.
    Desktop **1.11.0** also sends the game's icon (`app.getFileIcon(exe)` → 32×32 PNG data URL, `activity.icon`,
    server accepts only `data:image/png;base64` ≤ 16 KB); `GameIcon.tsx` shows it (🎮 fallback) in the channel
    list, member list and voice tiles.
  - **Edit history** (`MessageEdit`, saved on every edit; `GET /api/messages/:id/edits`; "(редактирано)" opens it),
    **📊 polls** (`Poll`/`PollVote`, `server/src/polls.ts`, `poll:create` / `poll:vote` {close} → `poll:updated`;
    `Polls.tsx`; results hidden until you vote), **custom status** (`User.customStatus/Until`, PATCH /api/auth/me
    `customStatus` + `customStatusHours`; set by clicking yourself in the member list), **🔕 mutes** (client-only
    `muteStore`; right-click a text channel / server icon; direct @mentions still come through).
  - **🗂️ Forum channels** (`TextChannel.type = "forum"`): `ForumView` (topics = thread roots, content
    `# Title\nbody`; `GET /api/text-channels/:id/forum`, `GET /api/messages/:id/thread`), replies in `ThreadPanel forum`.
  - **🏷️ Stickers** (`Sticker` table, `/api/servers/:id/stickers`, `stickers:changed`; sent as `imageUrl#sticker`,
    `StickerPicker`; add = ADD_EMOJIS perm, delete = uploader or MANAGE_MESSAGES).
  - Gotcha: `node - <<'EOF'` edit scripts LOSE backslashes in this shell (`/\s+/` became `/s+/`) —
    put such scripts in a .cjs file in the scratchpad, or use the Edit tool.

- **📱 Mobile** (2026-11-17):
  - Phone layout below 760px (`store/mobileStore.ts`, `mobile.css`): `.app-shell.mobile.pane-nav|pane-content`,
    ☰ `MobileNavButton` in chat headers, history entry so Back returns to the list, `MobileVoiceBar` replaces
    the floating HUD, member list / threads full screen. No screen share on phones.
  - PWA: `client/public/manifest.webmanifest`, `icons/`, `sw.js` (no caching, only push + notification click).
  - Push (`server/src/push/push.ts`, `/api/push/*`, `PushSubscription`, `AppConfig` tables): Web Push with
    VAPID keys auto-made and stored in AppConfig (own RFC 8291 encryption) + FCM v1 (Render env
    `FCM_SERVICE_ACCOUNT`, optional). Sent for direct @mentions/@everyone, DMs, calls — only when none of the
    user's sockets reports visible (`client:visibility`; sockets that never report count as visible).
    Client `native/push.ts`, Settings → Известия → 📱. Tap → `/?go=ch:server:channel:msg:root` or `dm:<id>`.
  - Android app `mobile/` (Capacitor 8, standalone package, NOT a workspace; loads the live site via
    `server.url`): `ShmirkaNativePlugin` (info / startCall / stopCall / openExternal), `CallService`
    foreground service (mic + media) while in voice. Client talks to it via `window.Capacitor` (`native/native.ts`).
    `.github/workflows/android.yml` builds a signed `Shmirka.apk` onto the **"android" pre-release** (pre-release
    so the desktop updater's `/releases/latest` is untouched). Secrets: `ANDROID_KEYSTORE_BASE64`,
    `ANDROID_KEYSTORE_PASSWORD` (keystore kept on the owner's PC in `~/.shmirka-android/`, alias `shmirka` —
    never lose it, or phones refuse updates), optional `GOOGLE_SERVICES_JSON`. New APK: bump versionCode/Name in
    `mobile/android/app/build.gradle` + `LATEST_ANDROID_VERSION_CODE` in `native/native.ts`. Web changes need no new APK.
  - 2026-12-07 a friend's APK went black right after the Google hand-over sign-in; not reproduced (e2e `29-android-shell`
    fakes `window.Capacitor`, no Notification/PushManager — fine). `components/CrashScreen.tsx` (`CrashBoundary` round App +
    `watchForBlankCrash` for start-up errors) now shows the error + Презареди / Копирай / Изход instead of a black page.
    Cause found with it: the real shell's plugin `addListener()` returns the HANDLE, not a Promise → `.then` threw
    (push tap listener + Back button) → black. Always wrap in `listenerOf()` (native.ts); e2e 29's fake does the same.

  - APK **1.1.0** (versionCode 2, 2026-12-30): a friend's Galaxy S20 FE (Android 13) went silent to the server for 2–3 min several
    times an hour (nginx: media websocket ends, next one 2–3 min later from the same IP) → in a call `CallService` also holds a
    WifiLock (LOW_LATENCY / HIGH_PERF), the plugin keeps WebView's renderer process important (`setRendererPriorityPolicy`, it is a
    separate process the foreground service didn't cover) and asks ONCE for the battery-optimisation exemption; plugin methods
    `batteryStatus` / `openBatterySettings` (not used by the page yet). Not tested on a device (no Android SDK here; CI builds it).
    Phone sockets in nginx: `grep socket.io /var/log/nginx/access.log | grep " wv)"`.
- **⌨️ Hotkeys** (2026-11-18, Settings → Клавиши, hidden on phones): `client/src/hotkeys/hotkeys.ts` (actions +
  defaults, `useHotkeyStore` in localStorage `hotkeysV1` = only overrides + per-channel rows, combo strings
  `Ctrl+Alt+Shift+Meta+<KeyboardEvent.code|Mouse3|Mouse4|Mouse5>`, `startHotkeys` listener), `hotkeyActions.ts`
  (what each does, started in AppShell), `HotkeySettings.tsx`, `HotkeyToast.tsx`. Component-owned actions
  (voice message record/send, clip, music volume/mute/type box, open settings) register via
  `useHotkeyTarget(name, fn)` — newest mounted wins. Desktop global keys run only when `!document.hasFocus()`
  (no double fire) and only for 🌐 actions. Plain keys are refused (need Ctrl/Alt/Shift) except F-keys, Numpad,
  mouse buttons; inside text boxes arrow/Backspace combos without Alt stay with the text box. Ctrl+K is now
  just the default of the "search" action. Push-to-talk accepts mouse buttons too. Desktop **1.10.0**
  `globalKeys.js` also forwards uiohook mouse buttons 3–5 as `Mouse3..5` (preload flag `mouseButtons`).

- **🧱 Шметрис** (2026-11-22, channel type="blocks", solo falling blocks; owner asked for "Tetris like the
  original" — refused the name/look, own palette + name): migration 20261122120000 adds `BlockScore` + a "шметрис"
  channel to every server. Game runs client-side: `components/blocks/engine.ts` (10×20 + 2 hidden rows, rotation
  kicks, 7-bag, hold, 3 next, ghost, 500 ms lock delay / 15 resets, T-spin 3-corner, combo, back-to-back, level per
  10 lines; **2026-11-25 extras**: spins for every piece (stuck after a rotation) + T-mini, perfect clear bonus, back-to-back
  chain ×1.5..×3, fever (clears ≤1 piece apart: 3/5/8 in a row = ×1.5/×2/×3, glowing well), bonus cells in 10% of pieces
  (`tags` grid parallel to `board`, `queueBonus`/`holdBonus`, `bonusCell()` follows rotation): 💣 5×3, ⚡ column,
  🌈 same colour, ⏳ gravity ×2.5 slower 10 s — fire when their row clears, then column gravity + cascades; 🐉 rage meter
  (lines/combos/spins/missions) → V / 🔥 touch button burns the bottom 3 rows + ×2 points 10 s; 🎯 missions (`MISSION_TEXT`,
  +500×level, dragon +3 growth, +30 rage); 🪙 golden rows (value 8, every 30 pieces while the top half is empty; clear
  = 150×level per cell; after 25 pieces → stone 9). Dev `window.__blocksGame()` for e2e. Server ceiling raised ×6), `BlocksGameView.tsx` (canvas, keys ←→↓ ↑/X Z A Space C/Shift P, touch buttons on coarse pointers,
  ↓ soft drop speed picker (`SOFT_DROP_MS`, localStorage `blocksSoftSpeed`, default 75 ms/row; a new piece waits 140 ms before soft-dropping), cells stamped from cached sprites + canvas size via ResizeObserver + the falling piece drawn between rows (`dropOffset`) for smoothness, pauses on blur, an unfinished game is kept paused when you leave the channel (module map `savedGames`); well fits the window, corner drag handle = own height in localStorage `blocksWellHeight`, ⛶ full screen), `sounds.ts` (WebAudio effects, glassy shatter on line clears; owns the audio graph), `music.ts` (`blocksMusic`: own tunes in 6 styles, 2 levels each — сърф рок (twang guitar + combo organ), диско, 80-те, рок, драм енд бас, епично 11+ (climbs a semitone per level); own synth voices (marimba, funk bass, supersaw pad, distorted power chords, reese, brass, choir, tremolo strings) + drums; riser + crash on level up, heartbeat when the stack is near the top; 🎵 toggle + volume, localStorage `blocksMusic`/`blocksMusicVol`), `Dragon.tsx` + `dragon.css` (🐉 the pet left of the well, replaced the old Бай Шмирко mascot the owner disliked: our own SVG dragon in profile looking at the well, every game starts from a new egg and it grows with THAT game's lines: Яйце 0 → Бебе 2 → Малко 8 → Младо 20 → Дракон 40 → Легендарен 70 (gold runes); colour = levels climbed in the game (`DRAGON_COLORS`, green → teal → blue → indigo → purple → magenta → orange → red → crimson → black-red with a red outline); per-stage scale of body/head/wings/eyes, horns + spikes appear; baby + small stay round/cute, from "Младо" on (stage 3+) `DragonFierce.tsx` draws a lean fantasy dragon (wedge head, slit eye, swept horns, bat wings with finger bones, S-neck, ridge spikes, tail blade; same class names, `.dr-fierce` origins) — owner wanted it less round as it grows (2026-11-25); egg cracks with progress and eyes peek out. Moods: sleep (not playing/paused), idle (bobs to the beat), c1–c4 by lines (hop → flaps + smoke → loop in the air → breathes fire at the well), danger, sad, grow (pop + sparkles + level sound). Owner's lines in the bubble, always Bulgarian. Name is editable (localStorage `blocksDragonName`, default Змейчо). Dev-only `window.__dragon(mood, stage?, color?)` for screenshots). Server `server/src/blocks.ts`: GET `/api/text-channels/:id/blocks`
  (top 10 + mine), POST `.../blocks/score` (sanity ceiling only, friends app).

- **🍬 Шмиксер** (2026-11-24, channel type="match", solo match-3; owner asked for "Candy Crush" — refused the name/look, own gems + name): migration 20261124120000 adds `MatchScore` (per server + user + mode "time"|"moves") + a "шмиксер" channel to every server. Server `server/src/match.ts` (GET `/api/text-channels/:id/match` = top + mine for both modes, POST `.../match/score`, sanity ceiling only). Client `components/match/`: `engine.ts` (8×8, 6 gems, a move → steps {popped, blasts, made, falls, spawned, combo, points}; 4 in a row = row/col rocket, L/T = bomb, 5 = prism; special pairs: cross / 3 rows+3 cols / 5×5 / prism+special / prism+prism = whole board; cascades; auto-shuffle when no move is left; **2026-11-25**: 2×2 square → ✨ firefly (pops its 4 neighbours + flies to a far gem, often a special; + rocket/bomb = carries it there, + firefly = 3 flights, prism + firefly = all of a colour become fireflies; blasts carry `tr/tc`), 🔥 fever = `streak` of strong moves (a cascade or a special) → ×1.5/×2/×3 (`feverOf`), move bonuses ⚡ Двоен удар (2+ specials made) / 💥 Мега ход (30+ gems), `timeBonus` seconds for long combos; server ceiling 200 000 per move), `MatchGameView.tsx` (DOM tiles moved with `transform` + `will-change` (never top/left: the blurred gem glows made that stutter), each tile a memoised `TileView`, sparks on one canvas (`SparkLayer`), the clock keeps the exact time in a ref and re-renders once a second, for falling, sparks / beams / rings / screen shake, combo banner Супер/Машина/Невероятно, hint after 6 s, modes 4 min / 60 moves (30 before 2026-11-26, same "moves" key) / ⚔️ duel, ⏸ 🔄 ⏹ buttons (`.mx-controls`), pause P/blur, unfinished game kept when leaving the channel, dev-only `window.__matchMove()` / `__matchBusy()` / `__matchBoard()` + `__matchSync()` for e2e), `Gems.tsx` (own SVG gem symbols, real cuts: hexagon, round brilliant, emerald cut, trillion, marquise, oval, each with a blurred glow + a glowing rune: fire / frost / lightning / sun / void / ember; owner rejected hearts/stars/drops; + rocket stripes / bomb / rainbow prism), `sounds.ts` (pentatonic pops rising with the combo, rocket whoosh, bomb boom, prism shimmer, fanfare). Music = `matchMusic` in `blocks/music.ts` (`MusicPlayer` takes a `StyleSet`; **2026-11-26** three own rock songs that take turns (`StyleSet.rotate` = 4 times round each; `Style.riff` power-chord riff with "x" palm-mute chugs, `bassFollowsRiff`, `leadEvery` 2 = lead every other time round, crash lane `z`): Галоп (E, 146), Пънк (D, 176), Хард рок (A, 128, shuffle); voices `rockGuitar` (double-tracked L/R, hot asymmetric drive + cabinet EQ), `rockBass`, `rockLead` (bends); hurry = +16 bpm + a semitone up in the last 20 s / 5 moves; board resizable by its corner, localStorage matchBoardSize). Board size uses container units (`100cqw`) of `.mx-view`.
- **⚔️ Duels** (2026-11-26) for Шмиксер and Шметрис: shared `packages/shared/src/matchDuel.ts` + `match:*` socket events, server `server/src/matchDuel.ts` (in memory: `match:watch` lobby per channel, seek / accept (`with`), 3.5 s countdown, relays scores + tiny board pictures (`MatchBoard.codes()` 64 / Шметрис visible well 200) + attacks, 10 s grace for a reload, end on time / forfeit / left / Шметрис top-out (`out: true`); wins in `MatchScore` mode "duel" / "blocks-duel": best = wins, bestCombo = best duel score; GET match lists have `duel`, GET blocks has `duel: {top, mine}`). Шмиксер duel = 2 min, higher score wins; attacks from a move (`attackOf`): prism → 🌀 scramble, bomb → 🪨 stones (engine `special:"stone"`, color -2, can't move, broken by a match next to it or a blast), rocket → 🌫️ fog (CSS overlay), combo ×4+/firefly → 🧊 ice (`tile.ice`, can't move); fever ×2+ = power +1; shown 1.8 s first (`DUEL_WARN_MS`), a strong move in that time blocks it (`match:duel-block`). UI `match/DuelPanel.tsx` (DuelLobby, OpponentCard + MiniBoard, AttackHelp). Шметрис duel = last one standing (max 10 min): `BlocksGame.versus`, `garbageOf(clear)` (2→1, 3→2, 4→4, spin ×2, b2b +1, combo, perfect +6, cascades, fever), your clears cancel `pending` first, the rest rise on a lock without a clear (grey rows with one hole, `GARBAGE` = STONE), dragon fire sends 3; red bar `.blk-garbage`, opponent `MiniWell`, Соло/Дуел switch (localStorage `blocksMode`), no pause in a duel.
  **👁 Spectating** (2026-11-24): lobby `playing` rows carry `duelId` + `spectators`; `LiveDuels` (👁 Гледай, in the duel lobby and under Play in the other modes) → `DuelSpectator` (DuelPanel.tsx, absolute over `.blk-view`, `container-type: size` sizes the boards) with `match:spectate` / `-stop` → server `Duel.spectators` (socket ids) gets `match:spectate-state` / `-update` (scores, boards, combo = Шметрис lines) / `-event` (attack / block) / `-over`. Шмиксер sends its board at the duel start too.
- **🧟 Шмиркленд** (2026-11-25, channel type="survivors", "survive the hordes" genre; owner said "like Vampire
  Survivors" — own name/folklore look, no copied names/art): migration 20261125120000 adds `SurvivorProfile` (userId PK:
  gold, upgrades {key: lvl}, bought heroes, stats `SurvStats`) + a "шмиркленд" channel to every server; top lists reuse
  `MatchScore` modes "surv" / "surv-coop" (best = seconds, bestCombo = kills). Shared `packages/shared/src/survivors.ts`
  (heroes + unlock rules, gold shop `SURV_META` cost = base × (lvl+1), curses + gold %, `survGoldMul`, co-op DTOs). Server
  `server/src/survivors.ts` (GET lists+profile, POST run (sanity ceilings, gold = (picked + s/10) × curses/greed, unlocks
  from stats), buy / refund / hero) and `server/src/survivorsCoop.ts` (in-memory parties ≤ 4 per channel, relays
  `surv:state` host→guests+👁 (volatile), `surv:input` guest→host (volatile), `surv:msg` reliable; host gone 10 s →
  "host-left"; guests' shop levels ride in `SurvMemberDTO.meta`). Client `components/survivors/`: `content.ts` (10 weapons ×8
  levels: цървул boomerang, прасе bouncing pig, Тесла chain lightning, кобилица orbit, гайда pulse ring, баница arc blast,
  чесън aura, ракия fire puddles, мартеница homing, пищов; 11 passives; evolution = weapon 8 + its passive, from a chest; 9
  heroes with a skill on Q/E; 9 enemies + 4 bosses Караконджул/Мора/Ламя/Змей every `BOSS_EVERY` 180 s; map events
  оброк/имане/прилепи/кукери/градушка; 7 curses), `engine.ts` (`World`, DOM-free; endless difficulty `hpMul` etc., spatial
  grid, dash Space with i-frames, shared XP `xpFor(level, players)`, level-up pauses until all picked (`round`), revive by
  standing next to a fallen mate, "Второ раждане"), `net.ts` (12 Hz snapshots: enemies/projs/gems as Int16 relative to an
  origin, gems every 3rd; `lerpView`; guests move themselves locally and send x/y), `sprites.ts` (all pictures drawn with
  canvas paths, cached + flash/ice/mirror variants, decor from a position hash), `render.ts` (zoom by area of ~920×540),
  `sounds.ts`, music = `survMusic` in `blocks/music.ts` (gaida + drone voices, 2 own folk-rock songs, boss = faster).
  `SurvivorsGameView.tsx`: menu (heroes, curses, co-op lobby, shop, top, bestiary), loop for solo / host / guest / 👁,
  HUD, cards (keys 1–4, 🎲 reroll), solo pause + kept when leaving the channel (`savedGames`). Dev-only `window.__surv()`,
  `__survXp(n)`, `__survWorld()`. e2e `15-survivors`. Balance checked with a headless autopilot sim (tsx).
  **2026-11-26 v2** (owner: waves, more weapons/bosses, harder, faster, bigger pickup radius, renamed heroes):
  WAVES (`WAVE_SECONDS` 30 + `WAVE_BREAK` 3; `World.wave/waveT/breakT/waveLeft/waveTotal`; difficulty by wave, not
  time; every `BOSS_WAVE_EVERY` 5th = boss wave until the bosses fall, two bosses from wave 25; swarm waves from 7);
  8 bosses (`BOSS_ORDER` + Вълчият цар, Баба Чума, Хала, Цар Вампир; enemy zone projs poison/tornado, batshot); new
  mobs wolf, yuda, pot (breakable стомна, always drops something); elite affixes (`AFFIXES`: бесен / брониран /
  взривоопасен / водач / неуморим, ring + label); 7 new weapons сърп (front arc slash), брадва (gravity arc), кавал
  (spiral notes), кошер (persistent bees), казан (bean turret), крик (delayed slam + stun), плашило (taunts enemies
  within 280); passives бяло сирене (+xp), пита мед (gold drops), луканка (+dmg to bosses/elites); kill streaks
  (`STREAKS` bonus gold); damage by weapon (`Player.dmgBy`, end-screen table); BASE_MAGNET 140, faster `xpFor`.
  Heroes keep their ids but are now: tseko = Киро Брейка (b-boy), gitsa = Спаска, strahil = Баткан (брадва, ground
  punch), gosho = Бай Гошууу, mitko = Митьо Крика (крик). Angular detailed hero art via `figure()` in sprites.ts.
  `SurvStats.bestWave`, `SurvRunDTO.wave` (optional, additive).
  **v3 (2026-11-26, owner: "more 3D, less emoji", better animations, big two-handed axes, harder, Пейо → Бай Шмирко)**:
  no real 3D (would need a WebGL engine + models for 400 enemies) — "2.5D" instead: heroes are rigged (`rig()` joints,
  frames 0..7 walk cycle, 8..9 breathing; `tube()` cylinder-shaded limbs, `shaded()` gradient shapes, shaded `head()`),
  sprite keys `h3:`; enemies / projectiles get a volume pass in `make(…, volume)` (keys `e:` / `p:`); renderer bobs and
  squashes walking enemies, Киро spins upside down, motion trails for spinning projectiles (`SPIN_TRAIL`, `lastPos`),
  garlic aura = wavy mist + circling garlic heads, gaida = wavy sound ring with notes, yoke swoosh + water drops, bee wing
  flaps. Брадва = a 64-px double-bladed axe thrown low through the crowd, curving, pierce ∞.
  **v4 (2026-11-26, goals + variety)**: every hero skill cd 20 s with its own big effect (`Renderer.skillFx`: rings,
  screen flash, cracks, particles; FX.skill carries x/y/`HEROES_ORDER` index), skill button glows when ready. 14 bosses
  (`BOSS_EASY` first then `BOSS_HARD`, shuffled per game in `World.bossQueue`, no repeat until all seen, then "Тъмен …"
  with +60% hp per cycle); each boss has 2 extra moves picked by its kind (`BossMove`: leap / firering / meteors /
  shield / summon / nova, telegraphed with MK.leap / MK.nova marks) + rage under 50% hp (faster, red glow); shield/rage
  bits 4096/8192 in the enemy flags. 5 new mobs (skeleton, raven, spider, firespirit, bear). Waves have named
  `WAVE_THEMES` (not repeated within the last ~6). 🎯 wave tasks (`World.task`, kill N of a kind / 12 s no hit / gems /
  pots / streak / elite → chest or heal + gold + XP). Meta goals: skins (`SURV_SKINS`, palette + tint, bought per hero
  "hero:skin" or unlocked by an achievement), 22 achievements (`SURV_ACHIEVEMENTS`, checked on POST run, gold added to
  goldEarned, `newAchievements`), bosses ever beaten (`bossTypes`). Stored in `SurvivorProfile.extra` (migration
  20261126120000); POST `/survivors/skin`; co-op members carry `skin` (server checks ownership).
  **v5 (2026-11-27, readability + bosses + skills)**: render order = our attacks (on an offscreen layer when the HUD
  ✨ slider `survFxAlpha` < 1) → danger marks + poison → actors → enemy shots (`FOE` kinds: dark halo + pulsing red edge,
  always on top). 🖱 mouse movement (`survMouseMove` off / hold left button / follow cursor; right click = dash; keys
  win). Every boss has its OWN two named spells (`BOSS_SPELLS` in content.ts, shown in the bestiary; moves + spiral /
  blink / wall-with-a-gap / acid (MK.acid → poison puddles)); first 10 waves cast less often. Skills scale with the wave
  (`skillDmg` = might × (1 + wave·0.14)); Баткан = "Вихър от брадви" (5 s whirl, pulls in, half damage, 12 axes at the
  end), Гошо 3 bell waves, Вела freeze → double damage (`shatterT`), Стана herb poison cloud (`herbs` flag 16), Спаска
  throws 16 banitsas. Skins are whole costumes (`costumeBack/Front/Glow` in sprites.ts, hero canvas 60×96, key `h4:`):
  Хайдутин (hood, cloak, mask), Сватбар (flower wreath, ribbons), Цар (crown, ermine, cape), Златен юнак (halo, laurel),
  Нестинар (charcoal + lava cracks + fire hair), Призрак (legs fade to a wisp, chains, glowing eyes).
  Co-op level-ups no longer stop the world (`World.pauseOnLevel` = solo only): whoever has cards open is shielded,
  host auto-picks after 15 s, a new level waits for the round. The host glides guests towards their 20 Hz positions
  (`netX/netY` + prediction along `dirX/dirY`) — they used to jump. Range inputs don't count as "typing" for the keys.
  **v6 (2026-11-27, owner: "look as good as Jotunnslayer, add similar features")** — 🧊 REAL 3D: `render3d.ts` (three.js,
  lazy-loaded chunk ~180 KB gz) on a WebGL canvas `.sv-canvas3d` UNDER the 2D canvas; `Renderer.draw(…, {three: true})` then
  skips ground/decor/actors/pickups and only overlays effects, numbers, marks, bars. Camera = hand-made OBLIQUE projection
  (`K` = 1.2: ground maps 1:1 to the 2D pixels, height goes up the screen) so both layers line up; 2D `shakeX/Y` is passed on.
  Models: CC0 KayKit packs (Adventurers / Skeletons / Halloween Bits) in `client/public/surv3d/*.glb`, built by
  `tools/surv3d/build.mjs` (meshopt, one shared rig, clips only in `skeleton_minion.glb`). Heroes = KayKit models recoloured by
  swatch cells of the 8×4 palette texture (`HERO3D`: model, visible parts, borrowed weapons, `cells(look)` from `skinLook`),
  AnimationMixer (idle/run/dodge/death/skill one-shot; Киро headspin, Баткан `2H_Melee_Attack_Spinning`). Humanoid enemies
  (`EN3D`) = skeleton models with the walk BAKED into float textures (VAT, `bakeVat`, gl_VertexID + texelFetch, one InstancedMesh
  per kind, per-instance tint/phase/flash); bosses (`BOSS3D`) own SkinnedMesh; animals/pickups = upright instanced sprites from
  the old 2D pictures (`bbSet`); props instanced per map set. 3D ANIMALS (2026-11-27): CC0 `a_*.glb` (oosawak/cc0-monsters, built by
  `tools/surv3d/animals.mjs`) — rat, vampire bat, wolf, bear, werewolf (own clips baked as VAT; models without clips bob +
  squash; `Enemy3D.clip` = clip name, `yaw` offset, `lift` for fliers) and bosses wolfking / bearking / zmey / lamia
  (`BossObj.own` clips). Spider, raven, fire spirit, pot stay upright pictures (the free 3D ones looked worse). Files can hold extra copies
  (rat.glb = 3 rats, vampire bat = static copies + a ground plane): `Enemy3D.only` keeps the named parts; the wolf model
  faces ±X (`yaw: -π/2`), the dragon +Z (no offset — check facing from the mesh, the highest part leans to the
  head; a wrong guess made Ламя walk tail first). Bosses face where they walk (they circle / charge), else the hero.
  Boss looks follow the old pictures (bestiary): `Boss3D.look` recolours KayKit people like heroes (Мора = witch with hat,
  Чума = hooded hag + staff, Цар Вампир = black/red cape, …), Караконджул = black werewolf; hala / swampking / ghostking
  have no fitting model and stay big upright pictures (not in BOSS3D). 3D zooms out by `THREE_ZOOM` 0.78 (`Renderer.zNow` is passed to the 3D layer); SPAWN_R 770.
  Balance after the gods: `giftHp()` = +5% enemy/boss hp per gift level (average per hero), wave bosses ×1.5 (and the map's
  hpMul), mission giants ×1.8. Toggle 🧊/🖼️ in the HUD (localStorage `survGfx`, phones default 2D).
  💎 BOSS LOOT (2026-11-26): every wave boss = `bossLoot()`: 💰 gold rain (8–15 coins + a 15-gold bag, ×2 for a "Тъмен"
  boss, `bossCycle > 0`) + 25% (dark 40%, + luck) its RELIC (`RELICS` in content.ts, id = boss id, 14; giants drop none —
  the game ends): pickup `GK.relic` 9 (v = `RELIC_IDS` index, light pillar + 💎 arrow in render.ts), whoever touches it, EVERY
  player gets their own (`takeRelic`, FX.chest popup); `Player.relics`, effects in statsOf / hurt / hurtPlayer / dashEnd /
  `stepRelics`; damage index -4 = relics; net player index 27. Card "Пропусни" = `pick(-1)` (+3 gold).
  🔨 TEMPERS (`TEMPERS`, net index 28; 2026-12-06 owner: linear, at most `TEMPER_MAX` 100 of each — but Сила (4% each) has NO cap since 2026-12-06: `temperCap`/`temperEff(n, id)`/`temperCount`): a full build
  (all offers temper / heal / swap) gets a random temper AUTOMATICALLY in `openOffers` (no cards, no pause; all full = heal + 3 gold);
  a chest with nothing to give = 1 temper. 🔗 COMBOS = pairs of specific WEAPONS (`COMBOS`, `comboTier(weapons)`:
  both lvl 4+ = I, both 8/evolved = II; computed from weapons so guests need nothing extra): on-hit in `comboHit` (by
  `WEAPON_IDS[wi]`), timed in `stepCombos`; damage index -5; banner via `announceCombos`; card hints `combosOf`.
  Skills buffed (owner said weak): Киро 6 s vortex (pull 400, grind 190, ring every s, speed buff, end 320 blast + stun);
  Спаска = feast (60% heal/revive, `buffs.cheers` 8 s for all, 3 widening banitsa rings via `volley`).
  Никола = Верижна мълния (`p.storm` 14 chains every 0.28 s, 9 jumps within 280 via `nearest(…, hit)`, ×0.93 per jump, the
  last one 18 jumps ×2). Стана = Чумна отвара (8 s cloud r 270: poison + slow, the party heals 4%/s; poisoned enemies that
  die near her go to `World.plague` and burst next frames (6/frame, ≤ 60) spreading poison — no more gem gathering, the
  pets do that). Every hero has `skill.quote` (content.ts) shown as a speech bubble (`Renderer.bubbles`, on FX.skill).
  ✨ slider (`fxAlpha`) also fades particles, blasts (not enemy kind 7), rings, lightning and the skill flash. Цървул flies
  ~2× as far (out 1.1 s). 🔗 combos have their own look: `FX.combo` [index, x, y, r] → `Renderer.comboLook`. 💀 DEATH RECAP:
  `hurtPlayer(p, dmg, src)` (sources = `nameOf(e)` + move, enemy shots carry `Proj.src`) → `Player.recap` {by, last 8,
  killer}; net player index 32 (only when down / over); end screen `.sv-recap`. 🎒 gear v2: items drag & drop (bag →
  slot / hero, slot → bag = take off; `dragRef`), click = details popover `.poe-pop` fixed under/over the item (Сложи /
  Свали / ♻️). ♻️ recycling gives ✨ DUST (`extra.dust`, `survSalvageDust` 1/3/8/20 × (1+0.1d); full-bag auto-recycle too),
  mode with "mark all <rarity>" + one by one; ⚒️ CRAFT POST `/survivors/craft` {hero, kind, tier} (`SURV_CRAFT` 30/90/250
  dust, rarity weights per tier, item level = highest difficulty open).
  ⚡ PERF (2026-11-27, friends lost fps in big fights; the engine is ~1 ms/step, the CANVAS DRAWING is the cost): Renderer
  `quality` auto/high/low (HUD ⚙️ button with fps, localStorage `survQuality`) — auto lowers the resolution (`q` 0.5..1, by
  an fps EMA, `adapt()`) and sets `lowFx`; caps: particles 650 (300 low), texts 55 (25), bolts 50; fire puddles + garlic
  aura are cached gradient canvases; projectile sprites drawn ≤ 2× (the hit radius stays); motion trails off when
  lowFx / > 160 projs; jack / scarecrow rings plain (no dashes). Area can't grow silly: hero area past +50% counts 40%,
  max +80%; weapon area × hero area ≤ 2.2 (garlic too). Perf test `e2e/tests/90-surv-perf.spec.ts` (SURV_PERF=1, SURV_Q=high|low):
  frame times + a CPU profile → explore/surv-perf.txt. 26 → 58 fps auto / 36 high in headless (software GL).
  UI v3: the 🎒 tab has three parts (`gearView`): 🧍 Екипировка (doll left, bag right with slot chips), ♻️ Рециклиране
  (rarity mark buttons with counts, sticky summary bar), ⚒️ Ковачница (1. kind, 2. tier cards with a chance bar, 3. the
  result pops in). In-game buttons = ⚙️ Настройки (with FPS) + ⏸ Пауза + ✖; the panel `.sv-settings` has labelled rows
  (effects slider, quality, 2D/3D, mouse, music, numbers; `settingsRows` shared with the pause screen); a one-time
  `.sv-hint-bubble` points at it (`survHintSettings`). No ✖ in the bar: Esc / P = pause with the settings + "Край на играта"
  (solo) or the settings panel with "Напусни играта" (co-op / spectator).
  Balance 2026-11-27: `xpFor` = 1.5·(6 + 10L + 0.6L²) (~level 15 by wave 7, was 28); every boss beaten = hordes +8% hp /
  +5% dmg (`bossGrow`, uses `World.bosses`, wave bosses too). Elite chests: min(25%, 10% + luck·0.15), at most 1 a wave
  (2 from wave 15, `eliteChests`) — it was 35% + luck.
  2026-11-30: BOSSES have five OWN spells each (`BOSS_SPELLS`; normal = first 2, difficulty 1/2/3 add the 3rd/4th/5th;
  giants 3 + up to 2) incl. new kinds `barrage` (own shot `BOSS_SHOT`), `dash3`, `pull`, `root` (`Player.rootT`, 30% speed;
  host-local players only), `drain`, `trail`, `clones` (`BOSS_CLONE` elites), `quake`; summons use `BOSS_SUMMON` (own
  kind). Difficulty 4..10 add `DIFF_MECHANICS` one each: rage at 70%, escort every 15 s, shield at 50%, casts twice as
  often, poison trail, comes back once at 35% (`mechF`), Пъкъл (faster). Legendary items ~2× rarer but each has a ✦ UNIQUE
  POWER (`SURV_UNIQUE_POWERS`: dash bolts, kill nova, last stand, fire steps, burn aura, crit heal, full-hp damage, thorns,
  gold from kills; engine hooks + `stepUniques`; damage index -6). Gear +projectiles count up to 2 (was capped at 1).
  Пищов aims at the nearest enemies, new flintlock icon. Item details on HOVER (`.poe-pop` unpinned, no buttons), click =
  pinned with Сложи / ♻️. Бяло сирене has a drawn white-brick icon (`passiveIcon` + `pIcon`).
  🔒 server/src/survivors.ts serializes every POST per user (`profileLocks`): two at once (a run being saved + an equip)
  wrote the stale profile over the new one — won difficulties / items vanished, gear went back. Salvage never takes worn
  items. Mimic: tongue = `MK.tongue` mark exactly 380 long / ±38 wide = what it hits; the `pull` spell warns 0.9 s first and
  pulls only inside its circle (`PULL_R` 430). Crafting 3× cheaper (10 / 30 / 80 dust).
  2026-11-30 fixes: a won mission auto-selects the highest open difficulty for that map (`afterRun`; "Пак" used to replay the
  same one, so later wins unlocked nothing) and the end screen says why nothing opened; menu `reload()` ignores answers older
  than a saved run (`listsGen`). The loop re-deals level-up cards when the world waits for my pick but none are shown (leaving
  the channel with cards open froze the kept game).
  🎭 SKINS per hero: `SURV_SKINS[].heroes` (the six old costumes = Бай Шмирко only; costumes bought earlier for another
  hero still count via "hero:skin"), every other hero has two own (`COSTUMES` in sprites.ts: tint + gear pieces merged
  under worn gear via `costumeLook` + a `front` drawing): Киро Диско/Ултрас, Никола Луд учен/Директорът, Спаска Готвачка/
  Баба на сватба, Баткан Борец/Викинг, Вела Зимна/Горска, Гошо Мечкар/Бял кукер, Митьо Монтьор/Миньор, Стана Вещица/
  Пчеларка (500 / 900 gold). Pictures: `SURV_SKINS=1 npm test -- tests/91`. The mission giant rises 420 px from the portal
  (you stand in it) and is stunned 2.5 s (no touch / spells); Караконджул hp 1000 → 2200.
  ✧ MYTHIC rarity 4 (2026-12-01, "Митичен" #ff3d7f, `SURV_RARITY_MAX`): ×3.4 stats, 4 extra stats + a ✦ unique power + a ✧
  mythic power (`SURV_MYTHIC_POWERS`: phoenix revive, storm bolts, leech, chrono slow, crit explosions, +1 projectile past
  the cap); drop weight 0.08+0.07d (~0.1% at d0, ~0.8% at d10), royal forge 1%; pickup `GK.item + 4` (14), dust 60. Item
  stats now grow +15% per difficulty level they dropped at (`survDiffStatMul`, was +6%; powers +8%). Old items keep their stats.
  +PROJECTILES (`amount`) only on WEAPONS (rare 15% / legendary 30% / mythic 50%), value by drop difficulty
  (`survAmountRange`: 0–3 → 1–2, 4–7 → 3–4, 8+ → 5–6); only the weapon slot counts them (old amount on other slots ignored).
  Dust ×2 (2/6/16/40/120), forging 8/24/60, the royal forge 70% rare / 25% legendary / 5% mythic. HUD loadout slots are
  hoverable (`.sv-loadout .sv-slot` pointer-events auto, CSS tooltip from `data-tip`: level, what it does, evolution).
  Equip view v4: the bag shows only FREE items (worn ones live on the doll; items worn by your other heroes in a folding
  "Носят ги други твои герои" part), sort by rarity / level / kind (`bagSort`), slot chips with free counts, "⚡ Облечи
  най-доброто" fills empty slots, the hover box compares with the piece in the target slot (`itemView(it, extra, vs)` ▲/▼). Никола starts with 🖍️ ТЕБЕШИР (`tebeshir`, PK.chalk 31: thrown at
  the nearest, bounces to the nearest not-hit enemy, pierce 3 = 2 bounces, evo +3 and a dust puff); Тесла stays a card with
  fewer jumps (base 2, max 4 +1 at 6, evo ×1.5, more damage). Мартеница pierce 2 (one bounce) and homes on enemies it hasn't
  hit (`nearest(…, q.hits)`). Item `bobina` = Показалката на даскала. 📖 Наръчник tab + in the pause (`guide(mine, passives)`):
  every combo (both weapons, own levels, I/II text) and evolution; level-up cards show `.sv-hint-box` for the evolution
  (needs lvl 8 + passive ✔/✘) and each combo — later made ONE short line each (`.sv-hl`): "🌟 8 + <passive> → <evo>",
  "🔗 4 + <other weapon> 4 → <combo> · <`COMBO_SHORT`>", own parts green; full text in the title.
  🎒 GEAR + ☠️ DIFFICULTY (2026-11-27, `packages/shared/src/survItems.ts`): items are PERMANENT in SurvivorProfile.extra
  `items` (≤ 80) + `gear` {hero: {weapon|armor|amulet: itemId}}; bases `SURV_ITEM_BASES` (weapons = 2 per hero, armour /
  amulets anyone), rarity 0..3 = 1..4 stats (`survRollItem`, legendary may get +1 projectile), names in content.ts
  `ITEM_TEXT`. In a game: bosses 50%+4%/diff (+5%/diff a second), elites 3%, the giant gives 2 straight to everyone
  (`giveItem`); pickup `GK.item + rarity` (10..13), everyone gets one (`Player.loot` rarities, net index 29). The run
  POST sends `loot` rarities, the SERVER rolls the items (cap `survLootCap` = flat 100 per game (owner), RAREST kept first, `lootCut` = how many common ones were dropped; until 2026-11-30 the first picked were kept and late mythics vanished), full bag = weakest unworn salvaged.
  POST `/survivors/equip` {hero, slot, item|null}, `/survivors/salvage` {items}. Gear stats → `PlayerSetup.gear` (solo
  from the profile, co-op `SurvMemberDTO.gear` from `survGearOf`); `heroWeapon` = +% to the hero's own weapon, `skillDmg`,
  `skillCd`. Difficulty 0..10 (`extra.diffs` stored per map, but `survDiffOpen` = the highest over ALL maps since 2026-12-05 — owner: one unlock counts on every map): winning the mission at d opens d+1; server clamps
  the played diff; ×(1+0.25d) gold. Engine: hp +20%/d, dmg +12%/d, waves + cap +15%/d, bosses learn `DIFF_MOVES` one per
  level (names `DIFF_SPELL_NAMES`), rage at 70% from d3, cast faster. Party `diff` (host sets; clamped to the host's).
  Menu tab 🎒 Снаряжение; picker `.sv-diff`. e2e 15 test 4.
  (later 2026-11-27) 10 SLOTS `SURV_GEAR_SLOTS` (weapon helmet shoulders armor=chest gloves pants boots amulet ring1 ring2;
  item kind `slotKind`, "ring" fits both fingers, one item once per hero); paper doll `.sv-doll` (slots around the hero,
  click a slot = bag filtered). Classic-loot look: rarities Обикновен/Магически/Рядък/Уникален (white/#8888ff/#ffff77/
  #e0782c), `.poe-tip` tooltips (serif, coloured header, blue mods, unique flavour `ITEM_FLAVOUR`), bag `.poe-grid` of
  `itemIcon(base, r)` canvas pictures (sprites.ts; weapons = the hero's weapon icon), ground labels "<rarity> предмет" in
  render.ts. 👕 GEAR CHANGES THE HERO (2D): `survLookKey` "slot:base:r,…" → `PlayerSetup.look` / `SurvMemberDTO.look`
  (`survLookOf`) / net player index 30 (`cleanSurvLook`) → `heroSprite(…, look)` (cache key) → `gearFront()` draws hat /
  shoulders / chest / gloves / amulet / ring / boot+trouser details, `LOOK` makes body() use the trouser + boot colours,
  far pieces via `destination-over`; `GEAR_COL` colours, `TRIM` rarity trims, uniques glow. 3D models don't show gear.
  2D is the default (localStorage `survGfx2`). Harder base game: hp ×1.3 (+0.27w), dmg ×1.2, waves ×1.2, bosses ×1.9,
  giants ×2.2; per difficulty +30% hp (bosses too), +15% dmg, +18% mobs, +2.5% speed, more elites; `giftHp` also grows
  with gear damage. Run POST never rejects big numbers any more: kills / bosses / gold / wave are CUT to ceilings
  (a 50-wave game got refused and lost its items); the client keeps an unsaved run in localStorage `survPendingRun:<ch>`,
  retries quietly (server waking up), shows 💾 Опитай пак да запиша, and resends it next time the channel opens.
  🛡️ Stagger: all stuns go through `stun(e, t)` and pushes through `ccMul(e)` = (1 − min(0.6, 0.04·diff + 0.006·wave)) ×
  (1 − `Enemy.ccRes`) (× 0.6 elites); each stun / push raises ccRes (≤ 0.85, −0.22/s); push speed capped (240 / elites 140 /
  bosses 60); explosions push 90 (was 160). Before this a CC build kept every mob away on difficulty 6.
  🔥 HORDE after level 25 (`HORDE_FROM`, `hordeOver(level)`): +4% hp / +2.5% dmg per level (wave bosses too), items: bosses
  +2%/lvl, elites +1.2%/lvl, ordinary mobs ≤ 2%; HUD `.sv-horde`. 🐾 PETS (`SURV_PETS` shared, gold, `extra.pets` + `extra.pet`,
  POST `/survivors/pet` {pet|null} buy/pick; `SurvMemberDTO.pet` via `survPetOf`): Сврака gems, Котарак gold, Шаро chests /
  items / relics / bread, Змейче all + faster (`PET_PICKS` gem kinds); engine `stepPet` flies to the nearest one within 620
  and sets `mag` on it + its neighbours (later: target = richest spot score, speed 950, pulls everything within 110 it flies
  over, grab 150 on arrival, search 1000; 250 gems in ~25 s vs half in 60 s before); net player index 31; drawn by `petSprite` in render.ts (both 2D and over 3D); shop
  tab section. 📦 MIMIC boss (`mimic`, BOSS_HARD, own AI: hops, telegraphed tongue lash that pulls you in, fake-coin rings;
  sprite = chest with teeth, tongue, 4 clawed legs; 3D = billboard): drops 3 chests + 2 items + gold; from wave 6 an elite
  chest has 6% to come alive as a mimic.
  🗺️ MAPS (`MAPS` in content.ts, shared `SURV_MAPS`/`survMapsOpen`): Поляната → Мъртвата гора → Блатото → Пирин, each opens
  after winning the previous one's mission; own ground (`groundTile(map)`), light, scenery, favoured mobs, hp/dmg multiplier.
  🎯 MISSION mode (`World(…, {map, mission})`): 5 `altar` enemies (капища; guards wake on the first hit), each one = a
  gods'-gifts card round for everyone → portal (`MK.portal` 7, stand in it 4 s) → the map's giant (`FINAL_BOSSES`: velikan,
  gorskicar, blatnamaika, ledenvelikan, own AI cases) → `won` → over after 4 s; after `MISSION_SECONDS` (12 min) the giant
  comes by itself (+40% hp). Server: run `map/mission/won` (won only if ≥ 60 s; was 180 until strong builds won in 2:02), `missions` in SurvivorProfile.extra, win gold
  `winGold` (×2 first time), achievements mission1 / missionAll. ⚡ GODS' GIFTS (`GIFTS`, 4 gods × 4, levels 1–3): Перун
  lightning / crit chains / dash thunder / storm when hit, Велес poison (enemy `poisonT`, net bit 15) / bloom / skin / fang,
  Мокош veil (`veilN`, player flag 32) / water / thread / harvest, Дажбог flare / burn / wheel / dawn; 3 gifts of one god =
  blessing (`blessed`). Cards: every 5th level and every sanctuary = gifts only, else 22% one gift card. Damage index -3 =
  gifts. ᚱ RUNES (shared `SURV_RUNES`, POST `/survivors/rune` buy, `/survivors/runes` wear; 2 slots +1 at 3 bosses +1 after a
  mission win): stat runes + god runes (start with a gift of that god); co-op members get their worn runes from the server
  (`survRunesOf`). Net: enemy type now 6 bits (bit 14 = +32: there are > 32 kinds), snapshot `ms` = mission. e2e 15 test 3.
  2026-12-01 (owner): Ламя = "Ламята Спаска"; Баткан (id strahil) = "Стоян Колев" (new quote; short blond hair, blue eyes, sunglasses, gold chain, leather jacket, white tee, jeans);
  Спаска's skill = feast + ONE huge banitsa (`PK.bigBanitsa` 32) rolling on a widening spiral round her for 6 s; Митьо Крика =
  bodybuilder (2D tank top / bare arms / belt, 3D barbarian), weapon id `krik` is now 🏋️ Гири (`PK.dumbbell` 33: arc throw, slam +
  stun, hops on up to 3 times; evo Чугунени гири; item hidrokrik = Чугунена гира; combo Гръмовни гири), skill "Нацепин!" (2026-12-02) = PUMP 8 s: skillT, buffs.might, ×2 size (2D draw, 3D root scale 1.8), dumbbells ×1.7, half damage, no pull/root (old: 8 rolling
  barbells (`PK.barbell` 34) + 6 s pump on himself. Mythic mLeech = crits only (≤3%), mChrono = own slow `Enemy.chronoK` ≤ 25%
  (old items capped in the engine). Crafting ×2 (16/48/120 dust). Full build: a 🔁 swap card (`Offer` kind "swap": one weapon →
  a random weapon you don't have, same level, not evolved) for party gold, 40 + 25 per swap (≤ 200).
  2026-12-02 (owner): legendary ✦ powers are GONE (not rolled; `isDeadPower` drops them from `survGearStats` and hides them on
  items). Mythic ✧ powers all fire together every `SURV_MYTHIC_EVERY` 15 s (`stepUniques`, timer `stormMT`): Буря (6 bolts),
  Огнен пръстен (fire ring), Метеори (4), Спряно време (freeze ≤ 2 s, not bosses); power capped at 70; old mLeech = 5% heal,
  old mVolley = 1.5 s shield (both no longer rolled). +projectiles only on weapons, max +4 (`SURV_AMOUNT_MAX`, ranges 1–2/2–3/3–4).
  2026-12-01 (owner): a boss every 3rd wave (`BOSS_WAVE_EVERY` 3; `bossGrow` now +5% hp / +3% dmg per boss, was +8/+5 at every 5th);
  boss poison puddles (PK.poison) warn `POISON_ARM` 1 s first (q.a 0..1 = arming, drawn as a bright ring) — Блатната майка's
  could not be dodged; HUD loadout tooltips list evolutions (passives) and combos (weapons) with ✔, and stay hoverable over
  the level-up cards (`.sv-hud-top.over-cards`). 🥨 New boss **Крали Марко** (`kralimarko`, BOSS_EASY, appended LAST in ENEMIES
  because ENEMY_IDS indexes go over the network; 2D picture: fur hat, vest, sash, huge mustache, mace (the trouser pouch was removed 2026-12-03);
  3D = upright picture): own AI throws maces (PK.rock fan) + charges; spells mustache (new BossMove: 2 halves `PK.mustache` 35
  orbit him via `Proj.follow`, ZONES, no harm for `MUSTACHE_WIND` 0.7 s, rage = 3 halves), leap, quake, barrage, dash3; relic
  "Мустакът на Крали Марко". Pictures: `SURV_MARKO=1 npm test -- tests/92`.
  💀 BOSS FIGHTS v2 (2026-12-02, owner: harder by mechanics, not damage): a boss every 2nd wave (`BOSS_WAVE_EVERY` 2,
  `bossGrow` +3% hp / +2% dmg, boss item chance 35% base), bosses ×1.3 hp (+5%/difficulty, `bossHpX`). Rules in engine.ts:
  `HAZ` = how long each spell's danger lasts, at most 2 at once + `SPELL_GAP` 1.5 s; `tele()` warnings shrink 3%/difficulty,
  never < 0.6 s; one boss hit ≤ 35% max hp (`BOSS_SRC` regex of boss names in the hurt source). PHASES (`Enemy.phase`): 66% →
  2 (75% from difficulty 4), 33% → 3 (45%); `nextPhase`: 2 s invulnerable (`invT`), `clearHazards`, phase 2 learns the next
  own spell + `BOSS_TOTEMS` bosses raise 3 `totem` enemies (`totemOf`; boss shielded while one stands), phase 3 = rage +
  its ULT (`BOSS_ULT` / `ULT_DESC` in content.ts, `Enemy.ult`, `startUlt` → cast bar (`World.casts`, deal `INTERRUPT` 6% max
  hp during it = `interrupt`: stunned + dizzy) → `beginUlt`/`stepUlt`: sweep (arms of orbiting shots via `Proj.follow`,
  d = [angle, R, ω, spin-up, 1]; Марко = his mustache), dark (`World.darkT`, light round each hero, shots stay visible), safe
  (MK.safe circles, poison bursts outside, `fogT`), decoy (mimic + 2 `decoyOf` fakes), rockfall (8×8 hail grid with holes),
  bullethell, stampede (MK.lane → a fast shadow shot); every 20 s again). DIZZY (`dizzy()`: stunned, ×2 damage) when a charge /
  dash3 / leap hits nobody (`hitT` vs `chargeT0`). 🪨 ARENA (`World.arena`, r `ARENA_R` 760, clamps players + bosses, guests clamp
  themselves). ⏳ after `TIME_RAGE` 90 s casts ×1.67. Co-op (2+ alive, phase 2+, 30%): "mark" (MK.target follows a player, burst
  hurts the others near) / "share" (MK.share, split among those inside). Net: Wire `u` (arena, dark, fog, casts), `b[3]` phase.
  Bears 180 → 85 hp; "Наплечници" → "Нараменници". Test: `SURV_BOSSES=1 npm test -- tests/93`.
  Orbiting weapons buffed (2026-12-02): кобилица 2 from the start, orbit 150×area, r 26, dmg 18; кошер 3 bees, roam 480,
  circle 95; кавал dmg 10, dur 2.2; чесън aura 140 base, dmg 18. New looks in render.ts (kob swoosh + water + trail, bee
  streaks, notes glow/dance, garlic edge + waves). Cards + HUD tooltips show "⚔️ X → Y щети на удар" (`dmgLine`, base values).
  Weapon damage by range (2026-12-02, owner): `WEAPON_RANGE` melee (сърп 26, гайда 15, чесън 20, кобилица 22, гири 26) hit
  hard, ranged multi-hit (кавал 7, кошер 7, мартеница 7, Тесла 12, пищов 13, тебешир 11, цървул 10) less; `RANGE_TEXT` on cards.
  Texts: ⚡ "оръжията стрелят по-често" = weapon cooldown only, 🔮 "умението (Q/E)" = hero skill; `weaponUpText` shows before → after.
  Kept game input bug: `synced` WeakMap lines the world's lastDash/lastSkill up with the view's counters (e2e 16).
  🎲 v7 (2026-12-02, owner: "make them all"): bosses from wave 7 ×(1 + 0.04·(w−6)^1.6) hp. 🛒 MERCHANT after every 4th wave
  (not missions): `World.openSpecial("shop")` = a card round of its own (`roundKind` level|shop|deal, queued in `specials`), Offer kinds
  buy/chest/reroll/banish with `cost` (party gold of the game; `offerCost`), stays open after a purchase (`shopVer` → host resends
  to guests), -1 = leave. ⚖️ DEALS: altar `MK.deal` 13 (wave 3+, 30%, ≥3 waves apart, stand 2 s) → `dealOffers` (`DEAL_IDS`, text
  `DEAL_TEXT`; Player.deal hp/might/taken/cd/speed, `bossBet` → next boss ×2 hp + mythic for all, `dealHp` hordes +15%).
  🤝 joint strike: two skills within 2 s (`skillAt`, cd 12 s). 🔥💧⚡☣️ ELEMENTS: `WEAPON_ELEMENT` / `ELEMENT_TEXT` in content.ts,
  `World.react()` in hurt (fire on poisoned = blast, fire on wet = steam ×1.5, lightning on wet ×1.6 + 2 hops, on frozen ×3;
  Enemy.wetT/reactT; damage index -7). 💣🧪❄️ carried things `CONS` (pickup GK.cons 15 from pots 25% / elites 22%, ≤3,
  key R = Input.use / GuestInput.us / net player index 33 `bag`). Tasks "runner" (enemy `runchest`, appended LAST, flees, 22 s)
  and "fires" (`MK.fire` 14, lit = p ≥ 1). 📅 WEEKLY (`survWeekly(key)` shared: hero/map/2 curses/diff/seed; no meta/gear/runes/pet;
  `WorldOpts.seed` → `World.seeded()` swaps Math.random during step/pick/reroll/ctor; MatchScore mode `surv-w<key>`; prizes
  `SURV_WEEK_PRIZE` paid lazily by `payWeek` (AppConfig `survWeekPaid:<server>:<key>`, `extra.weekPrizes`)). 💀 BOSS RUSH
  (`WorldOpts.rush`, `World.bw(w)` replaces isBossWave inside the engine; mode "surv-rush", best = bosses, bestCombo = seconds).
  Menu "🎮 Режим" (localStorage `survPlayKind`). 🌳 TALENTS (survItems.ts `SURV_TALENTS` 3 branches × 3, `survHeroLevel` from
  `extra.heroXp`, POST talent / talent-reset; stats merged into gear: `survGearOf` server + `myGear` client). 📜 BESTIARY `extra.kt`
  (run `kt` = World.killsBy, sum ≤ kills) → `survSlayMap` +3/6/10% at 100/1000/5000 (PlayerSetup.slay, co-op DTO `slay`).
  🐾 PETS GROW `extra.petXp` → `survPetLevel` 1..5 (speed/grab +, trick from 3: `petTrick`, `PET_TRICK`; DTO `petLvl`).
  e2e 17 (shop/deals/elements/tasks), 18 (weekly/rush), 19 (talents/bestiary).
  2026-12-02 later: difficulty 8+ = always 2 bosses per boss wave (`count` in startWave); orbit melee a bit weaker (кобилица 18,
  чесън 17, гайда 13, smaller dmg ups); Крали Марко = a skin-coloured pouch hanging under the потури (two lobes, crease, wrinkles);
  end screen `.sv-over` scrolls (`safe center`) with sticky `.sv-over-actions` (full screen at 2K cut the buttons).
  🪙 GOLD SINKS for long-time players (2026-12-02): ⭐ Слава = extra `SURV_META` keys gMight/gHealth/gHaste/gLuck/gWisdom/gGreed
  (`after` = the base upgrade that must be maxed, `survMetaOpen`; 20–30 levels, cost base × (lvl+1); engine statsOf +2% dmg /
  +3% hp / +1% cd / +3% luck / +2% xp, gold via `survGreedOf` = greed + gGreed·0.4; ride in co-op `meta` like the others; refund
  returns them too). 🏪 forging for gold: POST craft with `pay: "gold"`, `survCraftGold(tier, diff)` = 600/1800/5000 × (1+0.2·diff).
  🧹🎒 Two more bosses (2026-12-02, appended LAST in ENEMIES): **Баба Кукуруз** (`babakriva`, BOSS_EASY: fat granny, red
  polka-dot headscarf, huge hooked nose with a wart, apron, hoe; own AI lobs jars) — spells `broom` (MK.broom 18 strip, flies
  1150 px/s 2×/3×, `Enemy.ride` → renderer draws the broom + lifts her), `jars` (MK.jar 15 falling jar → glass shards + MK.brine 16
  sticky pickle = `Player.stickT` ×0.55 speed; big ult jars only break), `hoe` (MK.hoe 17 strip `HOE_LEN` 400, enraged a fan of 3,
  hit + root 0.6 s), root, summon (ravens); ult rockfall with jars. **Торбалан** (`torbalan`, BOSS_HARD: troll with a patched sack)
  moves in hops (`Enemy.jump` + `startJump`/`stepJump`, `Enemy.z` lifts the 2D sprite, no touch damage in the air) — spells `sack`
  (circle in front; caught = `Player.bagT`/`bagE`: carried, invulnerable, then `bagOut` throws you 230 px + hurts; host-local
  players only), `hops` (3 big jumps + rock rings), meteors ("Изсипва чувала"), pull, quake; ult dark. Marks carry optional
  `d` (total time) / `dmg`. Relics: broom +15% speed, dash cd ×0.7; sack +50% magnet, +15% hp, +10% gold. z / ride are not
  networked (guests see them slide). Pictures: `SURV_NEWBOSS=1 npm test -- tests/97`.
  🌳 TALENTS v2 (2026-12-02, owner: branching tree, deeper = needs investment + stronger, own per hero): `survTalentTree(hero)`
  in survItems.ts (`TREES` per hero: W/S/D branches of root (3×1 pt) → two nodes (3×1) → deep (2×2 pt, "+1 снаряд" 1×4) → ★
  keystone (1×3) + bridges X1 (W3|S2) / X2 (S3|D2) at 2 pts a rank that also open the neighbour's deep node); a node opens when
  ONE node in `req` is full; `survTalentSpent/CanAdd/Open/Stats/cleanSurvTalents` all take the hero. Ids are uppercase (W1..X2):
  the old w1..d3 points are dropped (points come from the level, so they're just free again). Keystones = talent-only gear
  stats `t*` (`SURV_TALENT_KEYS`: tBoss, tFirst, tCrit, tLowHp, tSkillHeal, tSkillShield, tSkillRush, tRevive, tDashNova,
  tKillHeal; engine hooks in hurt / kill / hurtPlayer / dashEnd / castSkill), names per hero `TALENT_KEY_NAME`, other nodes
  named by stat `TALENT_STAT`. UI `.sv-ttree`: absolute nodes over an SVG of lines (lit = parent full, gold = used), hover tip.
  Viewer full screen (2026-12-03, a friend: choppy only in full screen): ScreenSharePlayer hides every overlay + the cursor after
  2.5 s still (`.fs-idle`), 📊 in full screen = shown fps (requestVideoFrameCallback) vs arriving fps / dropped / decoder; all
  frames shown but still choppy = the monitor's G-Sync/FreeSync in full screen (Fixed Refresh for Shmirka.exe / the browser).
  Stream (2026-12-02): `SfuMediaManager.startEncoderGuard` — media-source frames rise but framesEncoded doesn't for ~4 s = the GPU
  encoder hung (a friend saw 2 s then black) → `forceCpu` + saved setting "cpu" + `refreshScreenVideo`; no frames at all in
  the first 40 s → a hint (`onScreenNotice`).
  2026-12-03 (owner): 🛒 MERCHANT = Дядо Добри every 5th wave (`MERCHANT_EVERY`): `MK.merchant` 19 mark (a = direction, p = 1 stopped,
  own fields tx / st 0 drive in → 1 shop open → 2 drive off), drawn by `merchant.ts` (horse + cart + grandpa, canvas paths); the shop
  opens when he stops. His cards = 4 `WARE_IDS` (`WARE_TEXT`, `applyWare`, `Player.wares` / `wineW`): bundle (rare+ item kept after the
  game), mythbox (legendary, 20% mythic), wine (+40% dmg 3 waves), horseshoe, beads (veilN +4), recipe (evolve a lvl-8 weapon without
  its passive), dice, honey, rakia (skill cd), cross (tBoss +40) + 🔄 `restock`; old cards kept as `oldShopOffers`. ✧ Mythic powers
  STACK: `survMythicValue` caps each item (`SURV_MYTHIC_CAP`) inside survGearStats, then they add up (2 × 2 s freeze = 4 s).
  Forge: "Плащаш с: ✨ Прах | 🪙 Злато" toggle (localStorage `survForgePay`). Empty slot pictures = `SlotIcon.tsx` (engraved SVGs,
  pauldron for shoulders); `SLOT_ICON` emojis unused there. Full screen fps: Renderer caps the backing canvas at a pixel budget
  (auto 1080p, high 1440p, low 720p; 3D layer 1080p). Boss warnings (`tele`) ×0.85 (min 0.5 s), boss shots ×1.12 faster, ⚖️ bet boss ×2 damage too, sweep ult turns 0.75 rad/s
  (was 0.42). 🌱 SEASON 2: migration 20261203180000 clears `extra` items / gear / dust for everyone (one-time menu note,
  localStorage `survSeason2`). Migration 20261203200000 also clears `extra` diffs / missions (note `survSeason2b`).
  🗺️ Season-2 maps (order polyana → strandzha → gora → rodopi → blato → more → planina): Странджа (oak wood, embers, giant
  Огнен змей `ognenzmey`), Родопските пещери (always ≥ 0.55 dark, glowing crystals, giant Пещерният крал `peshtenkral`),
  Черноморието (sand, foam, gulls, giant Морският цар `morskicar`); decor kinds 10–13 / 20–23 / 30–33 (`DECOR_BY_MAP`),
  `ambient()` in render.ts = per-map particles + vignette, decor 11/21/22 are light sources at night.
  🌱 SEASON 3 (2026-12-03): shared `SURV_SEASON`; server `seasonReset` in `profileOf` clears an older season's profile lazily
  (one SQL UPDATE … WHERE season <> N: gold 0, upgrades {}, extra − items/gear/dust/pets/pet/petXp/diffs/missions/runes/equipped/
  talents/heroXp + season (season 4 added runes + talents, owner);
  backup in AppConfig `survSeasonBak:<N>:<userId>`); `extraOf` always writes `season`; a run without `season` = no loot
  (old unsaved runs in localStorage). Menu note `survSeason4`. Bump SURV_SEASON for the next season. e2e 96.
  Wave bosses −30% hp until wave 6, back to full by wave 12 (`early`); the first 3 bosses of a game −15% more (`bossesMet`).
  Missions: boss waves only from `MISSION_BOSS_FROM` 4 (`isBossWaveIn(w, mission)`, also the HUD); the very first boss ×0.9 more;
  Дядо Добри comes in missions too. Rooster = the owner's recording `client/public/sounds/surv/rooster.mp3` (mono 96k, `playSample` in sounds.ts, gain 0.35 × sfx volume). Ability buttons (R / Space / Q) explain themselves on hover via `data-tip`.
  🌗 DAY / NIGHT by the CLOCK (2026-12-03, was by waves): `DAY_SECONDS` 240 (120 day + 120 night, starts early morning),
  `dayCycle(t)` {c, night, k darkness, dusk, left s}, `World.nightNow` (checked before the break return),
  night mobs join at dusk (`nightMix`, removed at dawn); `nextBossType` picks at RANDOM among the queued bosses of this time of
  day (75%) or the timeless ones. 🌙 NIGHT EVENTS (`NIGHT_EVENTS`, one per night, two from the 3rd; `nightEvAt`): ✨ wisps
  (`MK.wisp` 20, flee, touch = coins + XP + heal, all 5 = chest), 🌕 wolf night (wolves ring + werewolf elite, FX.daynight 2 =
  howl), 🕯️ Задушница (ghost procession), 🩸 blood moon (`bloodMoonT` 30 s: mobs ×1.25 speed, XP gems ×2, red tint; net `bm`,
  RView/Hud `blood`). Sky `DayDial.tsx` = `.sv-sky` absolute top right of `.sv-hud-top`: a WHEEL (day half + sun, night half + moon + stars) turning
  `c·360°` round a centre on the horizon, seen through an arched window over hills (owner asked for a slowly turning cycle).
  Old notes: `World.nightNow`, FX.daynight 21 → banner + `survSound.rooster()` (dawn) / `howl()` (dusk) (formant `voice()` synth);
  render: dusk tint + half-res night layer with light holes (players, fires, merchant, shrines, foe shots, decor lights);
  3D `dayK` dims the lights; HUD `DayDial.tsx` (`.sv-clock`). `BOSS_TIME` picks day / night bosses from the queue,
  `NIGHT_MOBS` join night waves, night coins +1 at 15%. Four new bosses (appended last): Полудницата `poludnitsa` + Горянинът
  `goryanin` (day), Нощницата `noshtnitsa` + Песоглавецът `pesoglavets` (night), own pictures / AI / spells / ults / relics.
  Tests 94 (SURV_MAPS=1 pictures) + 95 (SURV_DN=1). Note: `invulnT` > 0 makes the hero blink → some screenshots miss him.
- **🦇 Шмирколет** (2026-12-03, channel type="bat", one-button night flyer; owner asked for "like Flappy Bird" — own
  name, bat, places and look): migration 20261203120000 adds a "шмирколет" channel to every server; scores reuse
  `MatchScore` mode "bat" (best = gates, bestCombo = fireflies), `server/src/bat.ts` (GET `/text-channels/:id/bat`,
  POST `.../bat/score`, ceiling score ≤ ms/700 + 3). Client `components/bat/`: `engine.ts` (fixed step 1/120 s, gravity
  1550, flap −440, hit circle 12.5 < drawing, gap 198→136, swaying gates from 12, fireflies, places by score
  `biomeOf`: 0 Нощното село <15, 1 Мъртвата гора <35, 2 Пирин <60, 3 Звездното небе <90, then take turns; friends'
  bests = name tags on those gates (`setMarkers`); dev `debugSkip`), `render.ts` (canvas paths only: sky + moon /
  aurora / milky way, 3 cached parallax layers + ground per place (`LW` 1500, tiles drawn 1 px wider), gates per place
  (chimney + beam with lantern / dead trunk + roots + mushrooms / ice + icicles / rune stones), the cute bat `drawBat`
  (fuzzy body, ears, big shiny eyes, blush, fangs, beating wings, × eyes + dizzy stars when down), particles, fog,
  HUD; auto low quality under 45 fps), `audio.ts` (own AudioContext + generated reverb: 4 songs, one per place —
  music box / kalimba / celesta / pluck arpeggio, pad, flute, bass, brushed drums; layers by score 0 menu → 4; sound
  effects tuned to the song's scale; muffled after a crash), `BatGameView.tsx` (Space / ↑ / W / Enter / click / tap;
  P / Esc + blur = pause; result card + top list; prefs `batMusic` / `batMusicVol` / `batSfx`; dev `__bat()`,
  `__batPress()`, `__batSkip(n)`). e2e `21-bat` (autopilot, pictures of all places in explore/bat-*.png).
  **2026-12-03 v2** (owner: top obstacles looked like boards, grass like dashes): gate halves are own files —
  `gateTops.ts` (village beam + tiled eave + peppers + lantern, forest trunk → tangled roots + moss + cobweb, Pirin ice
  stalactite + icicles + drip, stars chipped rune blocks + crystal capital) and `gateBottoms.ts` (old brick chimney with
  whitewash, soot, ivy, tiled hood + smoke; broken stump with splinters, bracket fungi, owl hollow, roots; ice crag with a
  dripping snow overhang + crystals; rune blocks + violet bells). Every piece ends exactly at the hit edge. Ground layer has
  `GRASS_UP` room above the line (the blades used to be cut off) and is drawn AFTER the gates (`drawGround`): 3 rows of
  filled blades + flowers / mushrooms / star bells. 🎨 SKINS: shared `batSkins.ts` (`BAT_SKINS`: bat, coal = Кюмюр, emerald = Зелка, sunset = Shiny,
  aurora = TOoShiny, squirrel = ЧипИдеО 350, dragon = Спаска 600; names by the owner), wallet per person in AppConfig `bat:<userId>` {ff, total, owned, skin} (server bat.ts,
  per-user lock; fireflies of every saved flight are added; GET returns `wallet`, POST `.../bat/skin` {skin} buys + wears);
  pictures in `flyers.ts` (`drawFlyer`, `BatRenderer.skin`); shop overlay in BatGameView (🎨 Скинове in the menu / result).
  e2e `24-bat-skins` (explore/bat-shop.png, bat-skin-*.png).
  🐓 **2026-12-04** the default hero is ПЕТЛЬО (skin id `rooster`, price 0, own goofy rooster — owner showed a movie
  rooster as the mood, NOT copied: real-rooster colours, head turned TO THE VIEWER (two equal sleepy eyes, beak from the
  front, tongue always hanging out), wobbling comb,
  dangling legs, a feather drifting off; side view via `sideWing(a)`). The bat Шмирко is a free skin everyone owns.
  Server wallet `v: 2`: older wallets still wearing the old default bat switch to the rooster once. Спаска redrawn as a
  side-view dragon (snout, horns, back spikes, finger-boned wings, spade tail, sparks from the nostril).
  🛡️✨ **2026-12-04** firefly goals (engine.ts): every `SHIELD_EVERY` 20 fireflies in a flight = a shield (one at a time, takes
  one gate / ground hit → `safeT` 1.1 s flying through + ground bounce); golden firefly (`Firefly.gold` {gate, off} = near
  the edge of the gap, follows a swaying gate; ~1 in 10 gates from gate 5, ≥ 6 apart) = +`GOLD_VALUE` 10 and `GOLD_SLOW_S` 5 s
  slow motion (step dt × 0.6). HUD shield bar + ⏳ bar, bubble `shieldBubble`, `goldFly`, sounds gold/shieldUp/shieldPop.
  ❓ Как се играе legend (`.bat-help`, `.bat-help-btn`) next to Скинове. Dev `__batGame()`. e2e `25-bat-shield`.
  Crash sound = the owner's recording `client/public/sounds/bat/whoo.mp3` (trimmed 1.8 s mono 96k, `playSample`, preloaded on start).
  🎄 **2026-12-04** place 2 is now „Коледен Пирин“ (owner: the ice zone was too bright): dark snowy-night palette, muted
  snow, cabins with warm windows + firs with lights (`cabin`, `xmasLights`) and snowmen (`snowman`) in render.ts, dark
  ice gates with a twinkling `garland` (gateTops.ts) + holly / a present at the foot; song „Коледа“ = Jingle Bells chorus
  (public domain) with `Song.chordBars` 1, `lead` celesta, `bells` (sleigh bells instead of the shaker).
- **🎮 Games section** (2026-11-24): ChannelList puts channels of type trivia/draw/blocks/match/survivors/bat (`GAME_TYPES`) in a folding "🎮 Игри (N)" section under the text channels (localStorage `gamesSectionOpen`; collapsed = only the open game + a dot for unread/mentions). New game types must be added to `GAME_TYPES`. ⛶ full screen for draw/match/survivors = `useGameFullscreen` (GameFullscreen.tsx) in TextChatView: header button + wrapper `.game-fs-wrap`, 🗗 bottom-left to leave; Шметрис keeps its own.
- **💬 DM quick message + toasts** (2026-12-18): ProfileCard has a labelled textarea `.profile-message-input` (Enter sends, Shift+Enter new line) + Изпрати ➤ / 💬 Чат; sending OPENS the DM.
  `dm:unread` now also carries authorId / authorUsername / authorAvatarUrl / preview (additive) → `DmToasts.tsx` (`useDmToastStore`, one card per
  conversation at the top centre, count, 10 s, click = `openDmConversation`); desktop notification title = 💬 name. e2e 03.
  2026-12-22 clearer unread DMs: `dmStore.unreadFrom` (name / avatar / preview per conversation, from dm:unread); the 💬 button
  (`.dm-home.has-unread`) turns red, pulses + wiggles, big badge + "НОВО" tag; under it one avatar per person with unread messages
  (`.dm-unread-avatar`, ≤ 5, newest first, click = open that chat). DM list: "Непрочетени" section on top (red bar, bold name,
  message preview), 34 px avatars + online dot, 🔎 search when > 3 chats.
- **🔔 New-message dot + 🎨 channel backgrounds** (2026-12-10): a glowing accent dot on a text channel's icon while it has unseen
  messages (`.ch-icon-wrap` / `.ch-new-dot` in ChannelList, same unreadStore as the bold name; not for muted / the open channel; pref
  `unreadIconDot`). Text channels named Path of Exile / PoE get our own gold "PoE" sigil (`isPoeChannelName`, ChannelIcon `name` prop).
  Themed message-list backgrounds by channel NAME (`utils/channelThemes.ts`: poe / music / media / memes / news / code / trivia / games /
  general; inline SVG tiles at ~5% + soft glows, light-theme variants via `html[data-mode]`), only when the channel has no own picture;
  pref `channelThemes`.
- **Channel icons** (2026-12-02): `components/ChannelIcon.tsx` draws SVG icons for survivors (fur hat + huge mustache), match (cut gem),
  blocks (falling T); other types stay emoji. The "🎮 Игри" title shimmers lilac (`.games-title-text`, like `.owner-name-text`).
  e2e helper `openTextChannel` accepts names without an emoji prefix.
- **🎨 Paint Wars** (draw & guess; 2026-11-20, channel type="draw"; migration 20261120120000 adds a
  channel to every server + `DrawScore`, 20261120180000 renames it "paint wars"; owner asked for
  "Skribbl" — refused, that's another game's name): server `server/src/draw/game.ts` (all in memory, per
  channel: lobby → choosing 15 s → drawing N s with letter hints → reveal 6 s, every player draws once per
  round → over; guess points 50–150 + 25 first, drawer +30 per guesser; those who know the word chat only
  among themselves), words `draw/words.ts` (~390 BG). Socket `draw:*` (`packages/shared/src/draw.ts`):
  ops on a fixed 800×600 canvas (line chunks + flood fill, undo by stroke id), personalised `draw:state`.
  Client `components/draw/DrawGameView.tsx` + `drawCanvas.ts`; TextChatView renders it for draw channels.

- **🧪 E2E tests** (2026-11-21, `e2e/`, standalone package like `mobile/`, NOT a workspace): `npm run e2e` (or in `e2e/`:`npm test [-- tests/05] [-- -g name]`, `npm run report`). `run.mjs` starts a throw-away
  `embedded-postgres` (UTF-8!) → `prisma migrate deploy` → server/media/Vite on 4610/4710/5610 with their own JWT_SECRET,
  cwd `e2e/` so `server/.env` (PRODUCTION DB) is never loaded, plus a canary-user check in the local DB. Playwright with
  fake mic/camera; voice tests read real WebRTC inbound bytes. Plan + coverage + bugs found: `e2e/TEST_PLAN.md`.
  Contexts from `openAs()` must get permissions explicitly (newContext ignores `use`); voice channel locators need
  a case-sensitive regex ("General" also matches "# general").

- **✍️ Text style + 👑 owner look** (2026-11-21): `User.textStyle` (JSON, migration 20261121120000) = "Моят текст" in
  Settings → Чат (`MyTextStyleCard`, saves at once: colour / bold / italic / font mono|serif|hand|round), cleaned by shared
  `cleanTextStyle`, sent in `UserDTO` + `MemberDTO`; `useAuthorTextStyle` + `textStyleCss` wrap message text in
  `.styled-text`. Inline colour syntax `{#rrggbb}text{/}` in `markdown.tsx`. `ChatTextarea` has the **Aa** format bar
  (B/I/U/S, code, spoiler, quote, heading, 🎨) + Ctrl+B/I/U/E, Ctrl+Shift+X. Owner names: `AuthorName` (gold shimmer
  `.owner-name` + 👑 + "собственик" tag in chat) in chat/threads/member list/profile card/voice list.

- **🖼️ My pictures + 🖱️ cursors** (2026-11-21): `User.personalLooks` (JSON, migration 20261121180000) = own server
  icon / banner / channel backgrounds only that person sees (missing = server's, URL = mine, "" = hidden); shared
  `cleanPersonalLooks` (https only), PATCH /api/auth/me `personalLooks`; client `utils/personalLooks.ts` hooks
  (`useServerIcon/Banner`, `useChannelBackground`, `setPersonalLook`) + `MyLooksCard` (Settings → Външен вид). AppShell
  now calls `fetchMe()` on start so account changes from other devices show up. Cursors: `client/src/cursors/`
  (19 hand-drawn SVG skins incl. 8 dark-fantasy/arena ones with a `gauntlet()` pointer: arrow + pointer, colour, size 24–64, localStorage `cursorSkinV1`, `CursorCard`); a PostCSS
  step in `vite.config.ts` rewrites every `cursor: pointer|default` to `var(--cur-pointer|--cur-default, …)`.

- **💤 Idle cost** (2026-12-07, a friend: ~15% CPU/GPU after the app was open long, restart fixed it): measured with
  `e2e/tests/98-voice-idle.spec.ts` (VOICE_IDLE=1: 5 min voice + media drops, then every game → chat; nothing piles up)
  and `98c-owner-chat` (40 owner messages). The cost was the owner-name shimmer (`background-position` on clipped text +
  drop-shadow = a repaint of EVERY owner name every frame): now one sweep then still (`owner-shine` 30% move / 70% hold),
  in chat messages only 2 sweeps + on hover, all paused while the window isn't focused (`html.win-blur`, main.tsx).
  Game AudioContext (blocks/sounds.ts) suspends after 15 s unused; the speaking-detection context 5 s after the last user.

- **📱 Games on phones** (2026-12-07): `hooks/usePhoneGame.ts` (coarse pointer + narrow OR low = a phone; tablets keep the
  normal layout). Шметрис `.blk-view.phone(-playing)`: `.blk-phone-bar` (hold = tap, score/level/lines, 3 next, ⏸), side
  panels hidden while playing, the well flexes to the free height (no saved custom height), two-thumb `.blk-touch.phone`
  grid (← ↓ → left, ↺ ↻ + big ⤓ right), gestures on the well (`onWell*`: tap = rotate, slide = move cell by cell, drag
  down = soft drop, flick down = hard drop, flick up = hold). Шмиркленд `.sv-view.phone`: title + text stacked,
  sideways-scrolling tabs, level-up / shop cards in one column with the picture on the left, the settings hint is not
  shown on touch, QuestPanel folded at first on a phone. Шмиксер / Шмирколет / Paint Wars already fitted.
  e2e `30-phone-games` (real CDP touch swipes); pictures with `SHOTS=1 npm test -- tests/99` (99b Шмиркленд, 99c Paint Wars).
  Шметрис duel: a lobby update that comes just before the result no longer makes it "Равенство" (1.5 s wait).
  In-game phone HUD (2026-12-07 later): a 2nd finger never makes a `click` while the joystick finger is down → HUD buttons
  act on the finger's pointerdown (`tapButton`); `[data-tip]` boxes follow `pointerover` with pointerType mouse only (a tap
  left the skill text over the screen); `.sv-view.phone` zooms the HUD parts (`zoom`, smaller when height ≤ 500); Renderer
  `DrawOpts.ui` 0.6 shrinks edge arrows / goal markers and `avoidBR` keeps them out of the thumb buttons' corner.
  A phone held sideways now gets the phone LAYOUT too (`mobileStore` QUERY + mobile.css: coarse pointer and height ≤ 500).
  CDP multitouch in tests: `touchEnd` lists the fingers that LEFT (e2e 30 Шмиркленд test).

## Pending / ideas
1. Hardware encoding (NVENC/AMF): measured on the owner's RTX 5060 Ti — Chromium hands only H.264
   **High** (64xxxx) to the GPU ("MediaFoundationVideoEncodeAccelerator (NVIDIA H.264 Encoder MFT)"),
   Constrained Baseline 42e01f is ALWAYS OpenH264, and Electron 33 never used the GPU at all (45 does,
   no flags needed; Chromium feature flags didn't help). So: router offers H.264 High 640034 first,
   client prefers it in Smooth mode, desktop 1.4.0 = Electron 45. Diagnostics "Енкодер" row shows which.
2. Streamer diagnostics panel (real fps, bitrate, `qualityLimitationReason`) — colleague saw stutter only in
   Torchlight Infinite (particle-heavy) while CS2/Apex were smooth.
3. Electron desktop app (bundled client, global PTT via uiohook-napi, screen/window picker + loopback audio,
   icon, installer; friends keep the installed version until given a new one).
4. Cleaner cut-outs for fire&ice/dragon/berserker frames; optional DM search; more trivia questions
   (owner may supply a question file); Cinema/Monster frames are still vector, not image-based.
5. Rename project "discord-clone" → "Шмирка" eventually (owner wants it, not urgent).

## Gotchas learned
- 🛑 Neon compute quota (2026-12-17, WHOLE APP DOWN: "Your account or project has exceeded the quota"): the free plan = 100 CU-h
  per month = 400 h at 0.25 CU, and the DB never slept (scale to zero after 5 min idle) because the events scheduler queried every
  30 s on a server kept awake + every open client reloaded events every 5 min. Now the scheduler plans its next look
  (`planNextCheck`, ≤ 6 h, `eventsChanged()` from the events controller) and clients reload every 30 min only when visible.
  NEVER add a periodic server/client job that touches the DB more often than ~30 min. Owner moved to Neon Launch (usage-based,
  $0.106/CU-h) the same day; can go back to Free if a month stays under 100 CU-h.
- Render free plan sleeps after ~15 min idle (first visitor waited ~20 s for the server list): `.github/workflows/keep-awake.yml`
  pings `/health` every 10 min (744 h/month < 750 free); AppShell shows the cached server list at once (localStorage
  `serversCache:<userId>`) and a "⏳ Сървърът се събужда…" toast after 3 s. Also a cron on the Hetzner box
  (`/etc/cron.d/shmirka-keepalive`, curl every 5 min) — the reliable one.
- Don't touch `updatedAt` of music state without folding elapsed time into `positionSeconds` (restart bug).
- `videoTrack.contentHint = "detail"` forces screencast mode (low fps) — keep "motion" for games/video.
- Older deployed clients keep talking to the shared server: change it additively.
- Game music in a background tab (2026-12-04): window timers fire ≤ 1/s there → the 0.15 s note schedulers crackled.
  `utils/audioTicker.ts` (`startAudioTicker` = a blob-Worker interval, `audioLookahead` = ≥ 1.2 s while hidden) drives
  `blocks/music.ts` (Шметрис/Шмиксер/Шмиркленд) and `bat/audio.ts` — use it for any new scheduler.
  2026-12-05 (a friend streaming Шмиркленд: sound cut out / stuttered): game AudioContexts use `GAME_AUDIO_LATENCY` 0.06
  (not the ~10 ms "interactive" default), the stream mixer "playback", visible lookahead ≥ 0.35 s.
- Games' sound in a screen share (2026-12-04): a whole screen leaves our own app's audio out (voices), which cut the games
  too → `webrtc/gameAudioTap.ts`: game AudioContexts `registerGameAudio(ctx, out)` (blocks/sounds.ts, bat/audio.ts — add new
  game audio graphs there), `mixGameAudio(screenStream)` in toggleScreenShare (desktop native + screen, or browser monitor),
  `stopGameAudioMix()` next to every `stopNativeAppAudio()`.
- Шмиркленд 🎯 goals panel (2026-12-04): mission / wave task / map event left the top HUD for `QuestPanel.tsx` (right side,
  `.sv-quests`, fold = localStorage `survQuestsMin`, click a card = hide its text) with a compass + metres to the nearest
  target; `quests.ts` = texts (`TASK_HOW`, `EVENT_HOW`, `MISSION_HOW`) + `questGoals(view, …)` targets → `DrawOpts.goals`
  (pulsing edge arrows with metres, bouncing pointer + word when on screen), `insetR` keeps edge arrows left of the panel.
  Net: `tk` carries kind + enemy type, `ev` = [event id, s left] (optional). The runaway chest has an arrow at last.
- Шмиркленд renames (2026-12-04, owner): bearking = Беър Грилз, wolfking = Биг Бад Wolf, samqueen = Феята на зъбките,
  ghostking = Каспър, ledenvelikan = Айс Кюб, kukerchief = Кукера, vampking = Дракула, poludnitsa = Пенка Лудата,
  pesoglavets = Рекс Едноокия (ids unchanged; relics renamed too). Pet zmeyche = 🌪️ Вихър (own storm-dragon drawing, 4 wing frames).
  Pets: with nothing of their own kinds around they fetch XP crystals too, patrol round you, and show "🐾 +N".
- Шмиркленд 2026-12-06 (later): item/talent stat `magnet` → `critDmg` (+% crit damage, added to tCrit in hurt; `cleanSurvItems` rewrites old
  magnet rolls). The bag cap `SURV_INV_MAX` 80 counts FREE items only (`survFreeCount`, `survWornIds`; hard list ceiling `SURV_ITEMS_HARD`).
  ⬆️ Upgrades = gold sink: `SurvItem.u` 0..`SURV_UP_MAX` 10, +10% stats each (`survItemStats` folds it in; not amount/setN),
  `survUpCost` = [150,300,600,1200,2500,2500][r] × (u+1)² × (1+0.1d), POST `/survivors/upgrade` {item}, button in the item popover.
  ⚔️ `lateMight(wave)` (engine, `LATE_FROM` 10): hero might × (1 + 0.072·(w−10) + 0.0036·(w−10)²), refreshed every wave; bosses take
  +3.6%/wave past 10 more (doubled, then −40%, 2026-12-06).
  Bag filter 🔎 (`bagStat`, `STAT_SHORT` in SurvivorsGameView: only items with that stat, strongest first). Full bag never refuses:
  shared `survTrimBag(items, gear, max)` recycles the weakest FREE items for dust (upgraded / set last) on run save AND on craft.
  XP gems: `MAX_GEMS` 260 counts only XP gems now (coins/food on the ground filled it late game → all XP folded into one far gem);
  folds into the nearest within 260 px, anywhere only past 780 pickups in all.
  ⚡ A non-boss wave ends early once everything is spawned (waveLeft 0, waveElites 0, waveT > 5) and no hostile enemy lives
  (pots / altars / `stay` / runchest don't count) — banner "Вълната е изчистена!".
  🧲 Items drop with `mag: true` (fly to the nearest hero at once); `endWave` sets mag on every XP gem / coin / gold bag / item
  left on the ground (food, chests, relics, bombs, carried things stay).
- Шмиркленд bosses: from wave 4 (`BOSS_FROM`) in endless AND missions (boss rush = every wave).
- 🟢 Шмиркленд SET ITEMS (2026-12-06, owner): rarity 5 "Сет" (#3fdc5a, `SURV_RARITY_SET`), weight = mythic/2; mythic ✧ powers are
  dead too now (`isDeadPower` = all unique powers; mythics keep only stats). A set piece is bound to the run's hero (`SurvItem.h`,
  server rolls it with the hero, `survItemFits` checks it); `survGearStats` counts worn pieces into gear stat `setN` (≤ 10, rides in
  co-op gear). Texts / colours / emblem per hero = `SURV_SETS` in content.ts (bonuses at `SURV_SET_TIERS` 2/4/6/10; Митьо = set "Протеин",
  the owner's B pick). Engine: `setOn`, `setWeapon` (weapon numbers), `setKill`, `stepSets` (timers), `stepDog` (PK.ghostDog 40),
  `sparks` (PK.spark 41), `stepSoul` (PK.soul 42), `drinkShake` (GK.shake 17); set drops = GK.set 16 (`isItemGem`/`itemGemRarity`).
  `Player.ss` = host state, `RPlayer.sv` (net player index 34) = what the renderer draws: ring under the feet (4), emblem + sparkles
  (6), signatures (10, `setGround`/`setOver` in render.ts), Стоян's rage bar, Митьо's 🥤×N, Киро's echo. Sprites: set pieces take the
  set's main/accent colours (`SET_HERO`, `colOf`/`trimOf`), 6+ pieces add `SET_BACK`/`SET_FRONT` costume bits. Gear tab: tooltip +
  under the doll `setBox` (lit tiers). Boom kind 8 = party colours. 🟢 Сетово коване = `SURV_CRAFT[3]` (400 dust / 15 000 gold ×diff, always
  a set piece for the chosen hero). Pets Шаро / Вихър also fetch mythic (14), set (16) items and shakes (17). Same day: bosses never heal
  (drain spell only hurts, "tireless" regen skips bosses), Блатник hp 140 → 60, the gold shop's `magnet` key = 🎯 Ловец на босове
  (+8% vs bosses/elites per level; pick-up range came from it before).
- 📋 Perf report (2026-12-05, friend PS: Ryzen 5 5600G + RX 6600, game + voice choppy): ⚙️ → "Копирай отчет"
  (`survivors/perfReport.ts` `PerfMeter`: frame / step / draw / 3D ms of the last 10 s, long tasks, WebGL renderer,
  `micHealth()`, game audio, stream encoder, verdict). Audio health = `audioClock()` in micProcessing.ts (Chrome
  `playbackStats` underruns; currentTime alone is ±2% noise). Mic context latencyHint 0.03 (GTCRN bursts every 16 ms);
  < 95% real time 3× → GTCRN dropped for the session. AMD encoders auto-refresh every 5 min unless chosen
  (Settings → Стрийм "Автоматично", key absent).
- Stale LIVE (2026-11-26): `isScreenSharing` lives in the Render roster and only the streamer clears it. Now the streamer's
  app runs `startShareWatchdog` (SfuMediaManager `screenShareAlive`: producer/track/send transport; 3 misses ≈ 9 s → stop +
  notice), a viewer's Watch checks `hasScreenFrom(userId)` after 5 s and drops the LIVE locally, and the server re-broadcasts
  occupants on share start/stop (channel-list badge for people outside the voice room).
- Surprise logouts (2026-12-03): every 401 "Invalid or expired token" first tries POST `/api/auth/refresh` (server accepts our own
  token up to 30 days past expiry, `verifyTokenForRefresh`) and retries the request; only a refused renewal logs out. AppShell
  renews every 3 h (`keepLoginFresh`), a socket refusal logs out only on the server's own `User not found` 404 JSON. `logout(reason)`
  keeps localStorage `lastLogout` → the login page shows why (`.auth-why`); `lastLogin` pre-fills the name. Server logs `[auth] 401 …`.
  e2e 23-auth-refresh. The MEDIA server refuses an expired token (`connect_error` "Invalid or expired token", socket.io never
  retries a server refusal): `mediaSocket.ts` then runs `keepLoginFresh()` and reconnects (≤ 5 tries) — a desktop app open for days
  couldn't join voice (2026-12-03, nginx log: 40-byte polling replies = that error).
- 🩺 Voice report (2026-12-23, one friend's call stuttered now and then, others fine; Hetzner showed 0 UDP drops, ~25% CPU):
  🩺 button in VoiceStatusBar → `voiceReport()` (useVoiceChannel) from `SfuMediaManager.voiceHistory` (every 2.5 s in pollStats, last 2 min:
  per-peer inbound audio loss / concealed-sample ratio (= heard as choppy) / jitter, my mic's remote-inbound loss, page timer lag, link
  UDP/TCP/relay) + a verdict (network to the server / one person / busy PC / TCP). Copies to the clipboard. e2e 05 "отчет".
  Same day, push-to-talk (that friend uses it): the RAW mic stays enabled between presses (it follows mute only; PTT pauses the
  producer) so GTCRN / the gate don't wake up on every press and cut the first syllable; `PTT_RELEASE_MS` 250 tail after the key
  is let go; own speaking indicators use `isTransmitting` (voiceStore). e2e 05 "push-to-talk".
- Socket rooms (`server:`, `channel:`, `dm:`, voice) are per connection: anything that joins a room must join again on
  `socket.on("connect")` (reconnects after Wi-Fi drops / Render restarts / sleep). Missing this froze voice lists and chat (fixed 2026-11-23, e2e 13-reconnect).
- SFU link drops (fixed 2026-12-02, e2e 20-sfu-reconnect): the media server forgets a peer the moment its socket
  drops, and the client never re-joined → a friend periodically heard nobody, nobody heard them, ping gone. Now
  `useVoiceChannel` `recoverSfu` re-joins on media-socket "connect" and on `onMediaLost` (transport ICE "failed", or
  "disconnected" > 6 s) via `SfuMediaManager.rejoin(micTrack)` (sfu:leave + join + mic/camera/screen re-produced with
  the SAME tracks — mic/camera/screen-audio producers use `stopTracks: false`, so their owners stop them; watched
  streams kept); `sfuReconnecting` keeps the share watchdog from stopping a share meanwhile. Media socket `auth` is a
  callback (fresh token on every reconnect); requests time out after 15 s.
- Screen-share bitrate ceilings (SfuMediaManager): Light 7 / Standard 14 / High 40 Mbps (Sharp a bit more);
  too-low ceilings = "smears when moving". Viewers get `jitterBufferTarget = 120` ms on screen consumers.
  Settings → Stream → Кодиране: GPU (H.264 High) / CPU (Baseline OpenH264 or VP8) + auto "refresh encoder"
  every 3/5/8 min; 🔄 in the 📊 panel = `refreshScreenVideo()` (new producer, same track, `stopTracks:false`;
  media server closes the old one; viewers keep watching via a 4 s grace in handleProducerClosed; since 2026-12-06 no black flash: the dead old video track stays in the
  stream (frozen frame) up to 2.5 s and the new consumer is swapped in only after it decoded a frame, `firstFrame`). Added for
  a friend on RX 7900 XTX whose game lost fps ~every 10 min of streaming until the share was restarted.
  Black viewer picture (2026-12-08, a friend: black until the streamer restarted the share): a swapped-in video track now
  always gets a NEW MediaStream (same srcObject + changed tracks left the <video> black once its old track had ended), and
  ScreenSharePlayer has a guard: no frame shown 6 s (visible, not popped out) → `healScreenStream` (SfuMediaManager.healScreen:
  frames still decoded = fresh stream, no live video consumer = re-consume). e2e 09 now checks frames SHOWN (totalVideoFrames)
  after two encoder refreshes, not only bytes. Not reproduced headless — the old code passed too.
  2026-12-22 (still black for a friend until the share was restarted): `healScreen` no longer needs `watchedScreens` (an encoder
  refresh slower than the 4 s grace dropped the viewer from it → heal did nothing); grace 4 → 12 s, frozen frame 2.5 → 6 s. The
  player guard also checks for a BLACK picture (32×18 canvas probe): black + nothing arriving = re-consume (new keyframe); still black
  at the next try = `stream:heal-request` → server relays (same voice channel) → streamer's `registerStreamHeal` →
  `healOwnScreen()` = `refreshScreenVideo` (≤ 1 per 20 s); asked again within 2.5 min or capture dead = notice to restart the share.
  Stream sound (2026-12-19, a friend's 📊: `capture:NotReadableError: Could not start audio source` = Chromium's whole-system
  loopback couldn't open the playback device): desktop **1.11.1** `appAudio.js` finds a window's process with koffi (PowerShell only
  as a fallback) and, when the window's program can't be captured, uses process loopback "all sound but ours" before ever falling
  to Chromium's loopback. Windows < 20348 (Windows 10) still only has Chromium's loopback — 📊 lists the Windows sound settings to check.
  Desktop **1.12.0** (2026-12-23, FakeTaxi on Windows 10 still got NotReadableError): before Chromium's loopback, `appAudio.start` tries OUR classic
  WASAPI loopback of the default output (`startWholeOutput` = loopback-capture `startSystemAudio()` without an exclude pid, Windows converts to
  48 kHz stereo) → mode "native-all" (whole PC incl. voices; client treats it like native but skips `mixGameAudio`). Win11 path unchanged.
  🎙️➖ The call's voices are then taken back OUT of that capture (2026-12-23, viewers heard themselves): `startNativeAppAudio({removeVoices})`
  feeds every peer's audioStream (× its volume, 0 when muted/deafened) into the PCM worklet (`webrtc/appAudioWorklet.ts`): GCC-PHAT on 8 kHz
  copies finds the delay (every 0.5 s while voices talk), a 32-tap least-squares filter round it (3 s forgetting, solved 4×/s) subtracts them.
  An adaptive per-block filter (NLMS / FDAF) was tried first and lost to a loud game (3–13 dB); LS ≈ 27–31 dB in headless Chromium, no
  underruns. 📊 row "Гласовете от стрийма" (delay + dB, `nativeVoiceRemovalInfo`), console `[stream-aec]`. Only the voices: our own
  soundboard / music player still go into the stream.
  2026-12-25 Evgeni (Win 11?) still had the voices in his stream: the voice filter now runs in BOTH native modes (`removeVoices: true`)
  — audio software that re-plays our sound through its own process (Sonar / Voicemeeter / Nahimic) defeats "all sound but ours".
  Without voices in the capture it never locks (conf 4–5 < 9) and the game sound is untouched. 📊 Звук shows the capture mode
  (`screenAudioMode`: app / all-but-us / whole / loopback / browser). "loopback" (Chromium) and browser shares have NO filter yet.
  2026-12-27 FakeTaxi's 📊 "махат се · −0 dB · 42 ms" and the voices still in his stream: every person has their OWN <audio>
  element = own playout delay, and the filter had ONE delay for all (+ a ±0.33 ms window but re-centred only past 0.5 ms, + underruns
  not followed). Now one worklet input per person (`VOICE_SLOTS` 6, feedVoices; more people share the last), each with its own
  GCC-PHAT delay + 96-tap LS filter (Levinson), underruns / drops shift every delay at once, dB measured on the correlation with each
  voice (the whole sound under a game said −0 dB even when it worked). Headless test (scratchpad aec-multi.mjs: 2 voices 42/95 ms,
  loud game, 40 ms jitter): old = nothing removed, new ≈ −28..−34 dB within ~4 s. 📊 "махат се · N гласа · −X dB".
  👀 Watching 2–3 streams (2026-12-25, server logs 2026-12-24): viewers asked for keyframes 35–280×/min (≈1 with one stream)
  at ~0 loss = their DECODER failing (stayed choppy after closing the other stream until the share restarted); each request
  = a keyframe for everyone (producer `keyFrameRequestDelay` 1000 already caps it at 1/s). Now only ONE watched stream keeps a
  ✂️ clip buffer (`ClipBuffer.all`, newest wins, a parked one's Клип button = `takeOver()` "записвам от сега"), and
  `SfuMediaManager.checkScreenDecoders` (in pollStats): ≥ 3 PLIs / 2.5 s (or > ⅓ frames dropped) for 15 s at < 2% loss, or
  `powerEfficientDecoder` true → false = unwatch + watch (fresh decoder), ≤ 1/min, console "[stream] … fresh decoder". e2e 33.
  2026-12-29 (Chrome viewers: black stream; desktop viewers: fell out of full screen now and then): every self-heal (black guard,
  decoder watchdog) did unwatch + watch = a null stream in between → the StreamFrame unmounted (full screen lost) and the player's
  guard started over (no frame in 6 s → again → could loop black). Now `SfuMediaManager.reconsumeScreen` (unwatchScreen keepPicture)
  keeps the old stream until the new consumer's first frame; the guard also re-plays a paused <video>. e2e 09 "нов консуматор"
  (dev hooks `__healScreen` / `__reconsumeScreen`). Chrome's root cause not confirmed (no Electron streamer + Chrome viewer here).
  Server per-viewer loss check: journalctl `[stream]` lines (in lost=0 = the sharer's upload is fine; out lost = that viewer's line).
  Browser sharers on Firefox show "H264 · процесор", no "Енкодер" row, ~30 fps — tell them to use the desktop app.
