import type { Server } from "node:http";
import type { WebSocketServer } from "ws";

import { closePool } from "../db/pool.js";
import { closeRedis } from "../lib/redis.js";
import { submissionQueue } from "../queue/submission.queue.js";
import { submissionResultSubscriber } from "../services/submission-result.subscriber.js";
import { websocketConnectionService } from "../services/websocket-connection.service.js";

export async function shutdownApiResources(
  server: Server,
  submissionWss: WebSocketServer
): Promise<void> {
  if (typeof server.closeAllConnections === "function") {
    server.closeAllConnections();
  }

  await closeHttpServer(server);

  await new Promise<void>((resolve, reject) => {
    submissionWss.close((error) => (error ? reject(error) : resolve()));
  });

  websocketConnectionService.closeAll();
  await submissionResultSubscriber.stop();
  await submissionQueue.close();
  await closeRedis();
  await closePool();
}

async function closeHttpServer(server: Server): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
}
