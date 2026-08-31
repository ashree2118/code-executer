import { createServer } from "node:http";
import express from "express";
import { rateLimitMiddleware } from "./middleware/rateLimit.middleware.js";
import route from "./routes/route.js";
import metricsRoute from "./routes/metrics.route.js";
import { submissionResultSubscriber } from "./services/submission-result.subscriber.js";
import { instanceId } from "./lib/instance.js";
import {
  createSubmissionWebSocketServer,
  handleWebSocketUpgrade,
} from "./ws/submission.ws.js";

const app = express();
app.use(express.json());

app.use("/api/metrics", metricsRoute);
app.use(rateLimitMiddleware);
app.use("/api", route);

const server = createServer(app);
const submissionWss = createSubmissionWebSocketServer();

server.on("upgrade", (request, socket, head) => {
  const url = new URL(request.url ?? "", `http://${request.headers.host ?? "localhost"}`);

  if (url.pathname.startsWith("/ws/")) {
    void handleWebSocketUpgrade(submissionWss, request, socket, head);
    return;
  }

  socket.destroy();
});

const PORT = 3000;

async function start() {
  await submissionResultSubscriber.start();

  server.listen(PORT, () => {
    console.log(`server running on port ${PORT} (instance ${instanceId})`);
  });
}

start().catch((error) => {
  console.error("Failed to start server:", error);
  process.exit(1);
});
