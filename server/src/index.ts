import { createServer } from "node:http";
import type { Duplex } from "node:stream";
import express from "express";
import { correlationMiddleware } from "./middleware/correlation.middleware.js";
import { corsMiddleware } from "./middleware/cors.middleware.js";
import { errorHandler, notFoundHandler } from "./middleware/error.middleware.js";
import { rateLimitMiddleware } from "./middleware/rateLimit.middleware.js";
import { shutdownMiddleware } from "./middleware/shutdown.middleware.js";
import route from "./routes/route.js";
import metricsRoute from "./routes/metrics.route.js";
import prometheusRoute from "./routes/prometheus.route.js";
import { submissionResultSubscriber } from "./services/submission-result.subscriber.js";
import { instanceId } from "./lib/instance.js";
import { logger } from "./lib/logger.js";
import { isShuttingDown, registerGracefulShutdown } from "./lib/shutdown.js";
import { shutdownApiResources } from "./shutdown/api-shutdown.js";
import {
  createSubmissionWebSocketServer,
  handleWebSocketUpgrade,
} from "./ws/submission.ws.js";

const app = express();
app.use(corsMiddleware);
app.use(express.json());
app.use(correlationMiddleware);
app.use(shutdownMiddleware);

app.use("/metrics", prometheusRoute);
app.use("/api/metrics", metricsRoute);
app.use(rateLimitMiddleware);
app.use("/api", route);
app.use(notFoundHandler);
app.use(errorHandler);

const server = createServer(app);
const submissionWss = createSubmissionWebSocketServer();

function rejectUpgrade(
  socket: Duplex,
  statusCode: number,
  statusText: string
): void {
  socket.write(`HTTP/1.1 ${statusCode} ${statusText}\r\n\r\n`);
  socket.destroy();
}

server.on("upgrade", (request, socket, head) => {
  const url = new URL(request.url ?? "", `http://${request.headers.host ?? "localhost"}`);

  if (isShuttingDown()) {
    rejectUpgrade(socket, 503, "Service Unavailable");
    return;
  }

  if (url.pathname.startsWith("/ws/")) {
    void handleWebSocketUpgrade(submissionWss, request, socket, head).catch(
      (error) => {
        logger.error(
          {
            err: error,
            path: url.pathname,
          },
          "websocket upgrade failed"
        );

        if (!socket.destroyed) {
          socket.destroy();
        }
      }
    );
    return;
  }

  socket.destroy();
});

const PORT = Number(process.env.PORT ?? 3000);
const HOST = process.env.HOST ?? "0.0.0.0";

async function start() {
  await submissionResultSubscriber.start();

  server.listen(PORT, HOST, () => {
    logger.info({ port: PORT, host: HOST, instanceId }, "server started");
  });

  registerGracefulShutdown("api", async () => {
    await shutdownApiResources(server, submissionWss);
  });
}

start().catch((error) => {
  logger.error({ err: error }, "failed to start server");
  process.exit(1);
});
