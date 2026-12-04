import { Router, type Request, type Response } from "express";
import { prisma } from "./db.js";
import { requireAuth } from "./middleware/auth.js";
import { BAT_SKIN_IDS, batSkinOf, type BatSkinId, type BatWalletDTO } from "@discord-clone/shared";

/**
 * 🦇 Шмирколет — a one-button flyer (a little bat through the night) in channels of type "bat".
 * The game runs in the browser; the server keeps each person's best per server in MatchScore
 * (mode "bat": best = gates passed, bestCombo = most fireflies in one flight) and serves the top list.
 * Friends-only app: only a sanity ceiling, not real anti-cheat.
 */
export const batRouter = Router();
batRouter.use(requireAuth);

const MODE = "bat";

async function batChannel(req: Request, res: Response) {
  const ch = await prisma.textChannel.findUnique({ where: { id: req.params.channelId } });
  if (!ch || ch.type !== "bat") {
    res.status(404).json({ error: "Not a bat channel" });
    return null;
  }
  const member = await prisma.membership.findUnique({ where: { userId_serverId: { userId: req.userId!, serverId: ch.serverId } } });
  if (!member) {
    res.status(403).json({ error: "Not a member of this server" });
    return null;
  }
  return ch;
}

async function lists(serverId: string, userId: string) {
  const rows = await prisma.matchScore.findMany({
    where: { serverId, mode: MODE, best: { gt: 0 } },
    orderBy: [{ best: "desc" }, { updatedAt: "asc" }],
    take: 10,
    include: { user: { select: { username: true, avatarUrl: true } } },
  });
  const mine = await prisma.matchScore.findUnique({ where: { serverId_userId_mode: { serverId, userId, mode: MODE } } });
  return {
    top: rows.map((r) => ({ userId: r.userId, username: r.user.username, avatarUrl: r.user.avatarUrl, best: r.best, fireflies: r.bestCombo, games: r.games })),
    mine: mine ? { best: mine.best, fireflies: mine.bestCombo, games: mine.games } : null,
  };
}

/* ✦ the firefly wallet + skins (2026-12-03): one per person (not per server), in AppConfig "bat:<userId>" */
interface Wallet {
  ff: number;
  total: number;
  owned: BatSkinId[];
  skin: BatSkinId;
  /** 2: the rooster era (2026-12-04); older wallets wearing the then-default bat switch to the rooster once */
  v?: number;
}
const walletKey = (userId: string) => `bat:${userId}`;
async function readWallet(userId: string): Promise<Wallet> {
  const row = await prisma.appConfig.findUnique({ where: { key: walletKey(userId) } });
  let w: Partial<Wallet> = {};
  try {
    w = row ? (JSON.parse(row.value) as Partial<Wallet>) : {};
  } catch {
    w = {};
  }
  const owned = (Array.isArray(w.owned) ? w.owned : []).filter((id): id is BatSkinId => (BAT_SKIN_IDS as string[]).includes(id as string));
  if (!owned.includes("bat")) owned.unshift("bat");
  if (!owned.includes("rooster")) owned.unshift("rooster");
  let skin: BatSkinId = w.skin && owned.includes(w.skin) ? w.skin : "rooster";
  if (w.v !== 2 && skin === "bat") skin = "rooster";
  return { ff: Math.max(0, Math.floor(Number(w.ff) || 0)), total: Math.max(0, Math.floor(Number(w.total) || 0)), owned, skin, v: 2 };
}
async function saveWallet(userId: string, w: Wallet) {
  const value = JSON.stringify(w);
  await prisma.appConfig.upsert({ where: { key: walletKey(userId) }, create: { key: walletKey(userId), value }, update: { value } });
}
const walletDTO = (w: Wallet): BatWalletDTO => ({ fireflies: w.ff, total: w.total, owned: w.owned, skin: w.skin });
/** one change at a time per person (a score being saved + a purchase must not overwrite each other) */
const locks = new Map<string, Promise<unknown>>();
function withWallet<T>(userId: string, fn: (w: Wallet) => Promise<T> | T): Promise<T> {
  const prev = locks.get(userId) ?? Promise.resolve();
  const next = prev.catch(() => {}).then(async () => fn(await readWallet(userId)));
  locks.set(userId, next);
  void next.finally(() => {
    if (locks.get(userId) === next) locks.delete(userId);
  }).catch(() => {});
  return next;
}

batRouter.get("/text-channels/:channelId/bat", async (req, res) => {
  const ch = await batChannel(req, res);
  if (!ch) return;
  res.json({ ...(await lists(ch.serverId, req.userId!)), wallet: walletDTO(await readWallet(req.userId!)) });
});

/** buy a skin (if not owned yet) and wear it; { skin } */
batRouter.post("/text-channels/:channelId/bat/skin", async (req, res) => {
  const ch = await batChannel(req, res);
  if (!ch) return;
  const def = batSkinOf(req.body?.skin);
  if (!def) return res.status(400).json({ error: "Unknown skin" });
  const out = await withWallet(req.userId!, async (w) => {
    if (!w.owned.includes(def.id)) {
      if (w.ff < def.price) return { error: "Not enough fireflies" as const };
      w.ff -= def.price;
      w.owned.push(def.id);
    }
    w.skin = def.id;
    await saveWallet(req.userId!, w);
    return { wallet: walletDTO(w) };
  });
  if ("error" in out) return res.status(400).json(out);
  res.json(out);
});

const int = (v: unknown, max: number) => (typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= max ? v : null);

batRouter.post("/text-channels/:channelId/bat/score", async (req, res) => {
  const ch = await batChannel(req, res);
  if (!ch) return;
  const score = int(req.body?.score, 100_000);
  const fireflies = int(req.body?.fireflies, 1_000_000);
  const ms = int(req.body?.durationMs, 24 * 3600_000);
  if (score === null || fireflies === null || ms === null) return res.status(400).json({ error: "Bad score" });
  // Gates come at most ~1 per second (fast late game), fireflies a handful per gate.
  if (score > ms / 700 + 3 || fireflies > (score + 2) * 8) return res.status(400).json({ error: "Implausible score" });

  const where = { serverId_userId_mode: { serverId: ch.serverId, userId: req.userId!, mode: MODE } };
  const prev = await prisma.matchScore.findUnique({ where });
  const record = !prev || score > prev.best;
  await prisma.matchScore.upsert({
    where,
    create: { serverId: ch.serverId, userId: req.userId!, mode: MODE, best: score, bestCombo: fireflies, games: 1 },
    update: {
      games: { increment: 1 },
      ...(record ? { best: score } : {}),
      ...(!prev || fireflies > prev.bestCombo ? { bestCombo: fireflies } : {}),
    },
  });
  const wallet = await withWallet(req.userId!, async (w) => {
    w.ff += fireflies;
    w.total += fireflies;
    await saveWallet(req.userId!, w);
    return walletDTO(w);
  });
  res.json({ record, ...(await lists(ch.serverId, req.userId!)), wallet });
});
