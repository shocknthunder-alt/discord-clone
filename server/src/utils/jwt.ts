import jwt from "jsonwebtoken";
import { env } from "../env.js";

export interface JwtPayload {
  userId: string;
}

export function signToken(payload: JwtPayload): string {
  return jwt.sign(payload, env.JWT_SECRET, { expiresIn: env.JWT_EXPIRES_IN } as jwt.SignOptions);
}

export function verifyToken(token: string): JwtPayload {
  return jwt.verify(token, env.JWT_SECRET) as JwtPayload;
}

/**
 * A token whose signature is ours but that may have expired (for POST /api/auth/refresh). Returns null for a forged
 * token, or one that expired more than `graceS` ago.
 */
export function verifyTokenForRefresh(token: string, graceS: number): JwtPayload | null {
  try {
    const p = jwt.verify(token, env.JWT_SECRET, { ignoreExpiration: true }) as JwtPayload & { exp?: number };
    if (typeof p.userId !== "string") return null;
    if (typeof p.exp === "number" && Date.now() / 1000 - p.exp > graceS) return null;
    return { userId: p.userId };
  } catch {
    return null;
  }
}
