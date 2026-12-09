import { createServer } from "node:http";
import cors from "cors";
import express from "express";
import { Server as IOServer } from "socket.io";
import { env } from "./env.js";
import { socketAuthMiddleware } from "./socketAuth.js";
import { registerMediaSocket } from "./socketHandlers.js";
import { initWorkerPool } from "./workerPool.js";
import { startStreamStatsLogger } from "./streamStats.js";
import { bridgeFakeMove, bridgeFakeOut, initDiscordBridge } from "./discordBridge.js";

async function main() {
  await initWorkerPool();
  startStreamStatsLogger();

  const app = express();
  app.use(cors({ origin: env.CLIENT_ORIGIN }));
  app.get("/health", (_req, res) => res.json({ ok: true }));
  if (process.env.BRIDGE_FAKE === "1") app.get("/__bridge", (_req, res) => res.json(bridgeFakeOut()));
  // e2e: move the pretend Discord person to another Discord channel (?to=<id>)
  if (process.env.BRIDGE_FAKE === "1")
    app.get("/__bridge/move", (req, res) => {
      bridgeFakeMove(typeof req.query.to === "string" ? req.query.to : null);
      res.json({ ok: true });
    });

  const httpServer = createServer(app);
  const io = new IOServer(httpServer, {
    cors: { origin: env.CLIENT_ORIGIN },
  });

  initDiscordBridge(io);
  io.use(socketAuthMiddleware);
  io.on("connection", (socket) => {
    registerMediaSocket(io, socket);
  });

  httpServer.listen(env.PORT, () => {
    console.log(`media-server listening on http://localhost:${env.PORT}`);
  });
}

void main();
