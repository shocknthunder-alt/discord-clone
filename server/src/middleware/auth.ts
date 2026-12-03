import type { NextFunction, Request, Response } from "express";
import { prisma } from "../db.js";
import { signToken, verifyToken, verifyTokenForRefresh } from "../utils/jwt.js";

declare global {
  namespace Express {
    interface Request {
      userId?: string;
    }
  }
}

// Sliding session: a token older than this gets a fresh one in the X-Refreshed-Token header, so
// people who use the app keep their login instead of hitting the expiry (7 days) silently.
const RENEW_AFTER_S = 12 * 60 * 60;

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  const token = header?.startsWith("Bearer ") ? header.slice(7) : undefined;

  if (!token) {
    return res.status(401).json({ error: "Missing token" });
  }

  try {
    const payload = verifyToken(token) as ReturnType<typeof verifyToken> & { iat?: number };
    req.userId = payload.userId;
    if (typeof payload.iat === "number" && Date.now() / 1000 - payload.iat > RENEW_AFTER_S) {
      res.setHeader("X-Refreshed-Token", signToken({ userId: payload.userId }));
    }
    next();
  } catch (e) {
    // (2026-12-03) why a login was refused, for the Render logs (surprise logouts) — never the token itself
    const err = e as { name?: string; message?: string; expiredAt?: Date };
    console.warn(`[auth] 401 ${req.method} ${req.path}: ${err.name ?? "?"} ${err.message ?? ""}${err.expiredAt ? ` (expired ${err.expiredAt.toISOString()})` : ""}`);
    return res.status(401).json({ error: "Invalid or expired token" });
  }
}

/** how long after it expired a login can still be renewed (someone who sat in voice for a week without any request) */
const REFRESH_GRACE_S = 30 * 24 * 60 * 60;

/**
 * POST /api/auth/refresh with the (maybe expired) token → a fresh one. (2026-12-03: the owner got sent to the login
 * page while sitting in a voice channel — a long-open app makes almost no HTTP requests, so the sliding renewal never
 * ran and the 7-day token ran out; the client now tries this once before logging anyone out.)
 */
export async function refreshSession(req: Request, res: Response) {
  const header = req.headers.authorization;
  const token = header?.startsWith("Bearer ") ? header.slice(7) : undefined;
  if (!token) return res.status(401).json({ error: "Missing token" });
  const p = verifyTokenForRefresh(token, REFRESH_GRACE_S);
  if (!p) return res.status(401).json({ error: "Invalid or expired token" });
  let exists: boolean;
  try {
    exists = !!(await prisma.user.findUnique({ where: { id: p.userId }, select: { id: true } }));
  } catch (err) {
    console.error("[auth refresh] database lookup failed", err);
    return res.status(503).json({ error: "Server busy" });
  }
  if (!exists) return res.status(401).json({ error: "Invalid or expired token" });
  res.json({ token: signToken({ userId: p.userId }) });
}
