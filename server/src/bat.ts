import { Router, type Request, type Response } from "express";
import { prisma } from "./db.js";
import { requireAuth } from "./middleware/auth.js";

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

batRouter.get("/text-channels/:channelId/bat", async (req, res) => {
  const ch = await batChannel(req, res);
  if (!ch) return;
  res.json(await lists(ch.serverId, req.userId!));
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
  res.json({ record, ...(await lists(ch.serverId, req.userId!)) });
});
