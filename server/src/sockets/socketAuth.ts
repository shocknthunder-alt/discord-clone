import type { Socket } from "socket.io";
import { prisma } from "../db.js";
import { verifyToken } from "../utils/jwt.js";

export async function socketAuthMiddleware(socket: Socket, next: (err?: Error) => void) {
  const token = socket.handshake.auth?.token as string | undefined;
  if (!token) {
    return next(new Error("Missing auth token"));
  }

  let userId: string;
  try {
    userId = verifyToken(token).userId;
  } catch {
    return next(new Error("Invalid or expired token"));
  }
  // A database hiccup (Neon waking up / a dropped connection) is NOT a bad login: this used to fall into
  // the same catch and answer "Invalid or expired token", and the apps then logged people out.
  let user: { username: string; avatarUrl: string | null } | null;
  try {
    user = await prisma.user.findUnique({ where: { id: userId }, select: { username: true, avatarUrl: true } });
  } catch (err) {
    console.error("[socket auth] database lookup failed", err);
    return next(new Error("Server busy"));
  }
  if (!user) return next(new Error("User not found"));

  socket.data.userId = userId;
  socket.data.username = user.username;
  socket.data.avatarUrl = user.avatarUrl;
  next();
}
