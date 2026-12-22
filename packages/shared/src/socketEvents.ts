export const SocketEvents = {
  // chat / presence
  ServerJoin: "server:join",
  ServerJoined: "server:joined",
  ChannelsChanged: "channels:changed",
  /** Someone posted in a text channel of a server you're in (for unread markers). */
  ChannelActivity: "channel:activity",
  ChannelJoin: "channel:join",
  MessageSend: "message:send",
  MessageNew: "message:new",
  MessageEdit: "message:edit",
  MessageUpdated: "message:updated",
  MessageDelete: "message:delete",
  MessageDeleted: "message:deleted",
  MessageReact: "message:react",
  MessageReactionsUpdated: "message:reactions-updated",
  TypingStart: "typing:start",
  TypingStop: "typing:stop",
  TypingUpdate: "typing:update",
  PresenceUpdate: "presence:update",
  /** client → server: { messageId, pinned } (any member). */
  MessagePin: "message:pin",
  /** server → channel room: MessagePinnedPayload. */
  MessagePinned: "message:pinned",
  /** client → server: { textChannelId, question, options: string[], multi, hours (0 = no end) }. */
  PollCreate: "poll:create",
  /** client → server: { pollId, option } (toggles your vote). */
  PollVote: "poll:vote",
  /** server → channel room: PollUpdatedPayload. */
  PollUpdated: "poll:updated",
  /** server → user room: MentionPayload (someone @mentioned you). */
  MentionNew: "mention:new",
  /** client → server: { activity: { name } | null } — what I'm playing (desktop app). */
  PresenceActivity: "presence:activity",
  /** server → server rooms: { userId, activity: UserActivity | null }. */
  PresenceActivityUpdated: "presence:activity-updated",
  /** client → server: { visible: boolean } — is this app on screen? (no push while one is) */
  ClientVisibility: "client:visibility",

  // voice signaling
  VoiceJoin: "voice:join",
  VoiceLeave: "voice:leave",
  VoicePeers: "voice:peers",
  VoicePeerJoined: "voice:peer-joined",
  VoicePeerLeft: "voice:peer-left",
  VoiceSignal: "voice:signal",
  VoiceMute: "voice:mute",
  VoiceDeafen: "voice:deafen",
  VoicePeerState: "voice:peer-state",
  // Each client reports its OWN round-trip time to the SFU; the server relays it to the room.
  VoicePing: "voice:ping",
  // The streamer reports their outgoing screen-share numbers (or null when they stop); relayed to the room.
  VoiceStreamStats: "voice:stream-stats",
  VoiceChannelOccupants: "voice:channel-occupants",
  /** client → server: play a soundboard clip in my voice channel. */
  SoundboardPlay: "soundboard:play",
  /** server → voice channel: play this clip now (stops whatever clip was playing). */
  SoundboardPlayed: "soundboard:played",
  /** server → server room: { serverId } the sticker list changed, refetch. */
  StickersChanged: "stickers:changed",
  /** server → server room: the soundboard list changed, refetch. */
  SoundboardChanged: "soundboard:changed",

  // members & ranks
  /** server → server room: members / ranks of server X changed, refetch. */
  MembersChanged: "members:changed",
  /** server → the kicked user's room. */
  ServerKicked: "server:kicked",
  /** { server: ServerDTO } — name/icon/AFK settings changed (to everyone in the server). */
  ServerUpdated: "server:updated",
  /** client → server: move someone to another voice channel (null = disconnect them). */
  VoiceMoveMember: "voice:move-member",
  /** server → the moved person's socket. */
  VoiceMoved: "voice:moved",

  // server events (📅 board)
  /** server → each member's user room: the events of server X changed, refetch. */
  EventsChanged: "events:changed",
  /** server → each member's user room: a new event was created (toast). */
  EventCreated: "events:created",

  // screen share
  ScreenShareStart: "screenshare:start",
  ScreenShareStop: "screenshare:stop",
  ScreenShareStarted: "screenshare:started",
  ScreenShareStopped: "screenshare:stopped",

  // direct messages
  DmJoin: "dm:join",
  DmSend: "dm:send",
  DmNew: "dm:new",
  DmEdit: "dm:edit",
  DmUpdated: "dm:updated",
  DmDelete: "dm:delete",
  DmDeleted: "dm:deleted",
  DmTypingStart: "dm:typing:start",
  DmTypingStop: "dm:typing:stop",
  DmTypingUpdate: "dm:typing:update",
  DmRing: "dm:ring",
  DmUnread: "dm:unread",

  // synced music ("watch party" style — no real audio bot, see MusicState)
  MusicState: "music:state",
  MusicAdd: "music:add",
  MusicAddError: "music:add-error",
  MusicEnded: "music:ended",
  MusicRemove: "music:remove",
  MusicPlay: "music:play",
  MusicPause: "music:pause",
  MusicSkip: "music:skip",
  MusicSeek: "music:seek",
  /** { voiceChannelId, trackIds?: string[], albumId?: string } — songs from the music server (yogurthub). */
  MusicAddTracks: "music:add-tracks",
  /** { voiceChannelId, itemId, toIndex } — drag a queued song to another place (not the playing one). */
  MusicMove: "music:move",
  /** { voiceChannelId, itemId } — play this queued song now (the current one is dropped, like a skip). */
  MusicPlayItem: "music:play-item",

  // Remote control of a streamer's PC (desktop app only). Client→server events carry
  // { toUserId, ... }; the server relays them to that person (same voice channel only) as the
  // matching *In/*ed event with { fromUserId, fromUsername, ... }.
  ControlRequest: "control:request", // viewer → streamer: may I?
  ControlRequested: "control:requested",
  ControlResponse: "control:response", // streamer → viewer: { granted, reason? }
  ControlAnswered: "control:answered",
  ControlInput: "control:input", // viewer → streamer: { ev: ControlInputEvent }
  ControlInputIn: "control:input-in",
  ControlStop: "control:stop", // either side ends it: { reason? }
  ControlStopped: "control:stopped",
  // (2026-12-22) A viewer whose picture of a stream stays black even after re-consuming asks the streamer's app to
  // restart its encoder (what "stop + start the share" did by hand): { toUserId } → { fromUserId, fromUsername }.
  StreamHealRequest: "stream:heal-request",
  StreamHealRequested: "stream:heal-requested",

  // 🎨 "Рисувай и познай" (channels with type "draw"); see draw.ts for the payloads.
  DrawWatch: "draw:watch", // client → server: { channelId } (the channel is on screen)
  DrawUnwatch: "draw:unwatch", // { channelId }
  DrawJoin: "draw:join", // become a player
  DrawLeave: "draw:leave",
  DrawStart: "draw:start", // { channelId, rounds, seconds }
  DrawStop: "draw:stop",
  DrawPick: "draw:pick", // drawer: { channelId, index }
  DrawOps: "draw:ops", // drawer → server → others: { channelId, ops: DrawOp[] }
  DrawUndo: "draw:undo",
  DrawClear: "draw:clear",
  DrawGuess: "draw:guess", // { channelId, text }
  DrawTop: "draw:top", // { channelId } + ack(DrawTopRow[])
  DrawState: "draw:state", // server → one socket: DrawStateDTO (personalised)
  DrawCanvas: "draw:canvas", // server → room: { channelId, ops } (whole picture, after undo/clear/late join)
  DrawChat: "draw:chat", // server → socket: DrawChatLine

  // ⚔️ Шмиксер / Шметрис duel (channels with type "match" / "blocks"); see matchDuel.ts for the payloads.
  MatchWatch: "match:watch", // client → server: { channelId } (the channel is on screen)
  MatchUnwatch: "match:unwatch", // { channelId }
  MatchLobby: "match:lobby", // server → room: DuelLobbyDTO
  MatchDuelSeek: "match:duel-seek", // { channelId, with?: userId } — wait for an opponent / accept someone waiting
  MatchDuelCancel: "match:duel-cancel", // { channelId }
  MatchDuelStart: "match:duel-start", // server → both: DuelStartDTO
  MatchDuelUpdate: "match:duel-update", // player → server: { duelId, score, board, combo, lines?, out? } (out = I topped out)
  MatchDuelOpponent: "match:duel-opponent", // server → the other: DuelOpponentDTO
  MatchDuelAttack: "match:duel-attack", // player → server: { duelId, kind, power }
  MatchDuelAttacked: "match:duel-attacked", // server → the other: DuelAttackDTO
  MatchDuelBlock: "match:duel-block", // defender → server: { duelId } (blocked the incoming attack)
  MatchDuelBlocked: "match:duel-blocked", // server → the attacker: { duelId }
  MatchDuelForfeit: "match:duel-forfeit", // { duelId }
  MatchDuelOver: "match:duel-over", // server → both: DuelOverDTO
  // 👁 watching someone else's duel (anyone who has the channel open)
  MatchSpectate: "match:spectate", // client → server: { channelId, duelId }
  MatchSpectateStop: "match:spectate-stop", // { duelId }
  MatchSpectateState: "match:spectate-state", // server → spectator: DuelSpectateDTO (also after a reconnect)
  MatchSpectateUpdate: "match:spectate-update", // server → spectators: DuelSpectateUpdateDTO
  MatchSpectateEvent: "match:spectate-event", // server → spectators: DuelSpectateEventDTO (attack / block)
  MatchSpectateOver: "match:spectate-over", // server → spectators: DuelSpectateOverDTO
  // 🧟 Шмиркленд co-op (channels with type "survivors"); see survivors.ts for the payloads.
  SurvWatch: "surv:watch", // client → server: { channelId } (the channel is on screen)
  SurvUnwatch: "surv:unwatch", // { channelId }
  SurvLobby: "surv:lobby", // server → room: SurvLobbyDTO
  SurvCreate: "surv:create", // { channelId, hero, curses } → you host a new party
  SurvJoin: "surv:join", // { partyId, hero }
  SurvLeave: "surv:leave", // { partyId }
  SurvSetup: "surv:setup", // { partyId, hero?, curses? } (curses: host only)
  SurvStart: "surv:start", // host: { partyId }
  SurvStarted: "surv:started", // server → members / spectator: SurvStartDTO
  SurvState: "surv:state", // host → server → guests + spectators (volatile): SurvRelayDTO (snapshot)
  SurvInput: "surv:input", // guest → server → host (volatile): SurvRelayDTO
  SurvMsg: "surv:msg", // reliable, both ways: SurvRelayDTO (offers, picks, events)
  SurvMember: "surv:member", // server → host: SurvMemberEventDTO (a guest left / came back)
  SurvProgress: "surv:progress", // host → server: { partyId, seconds, kills } (for the lobby)
  SurvEnd: "surv:end", // host → server: { partyId, seconds, kills }
  SurvOver: "surv:over", // server → members + spectators: SurvOverDTO
  SurvSpectate: "surv:spectate", // { partyId }
  SurvSpectateStop: "surv:spectate-stop", // { partyId }
} as const;

export type SocketEventName = (typeof SocketEvents)[keyof typeof SocketEvents];
