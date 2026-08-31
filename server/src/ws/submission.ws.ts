import type { IncomingMessage } from "node:http";
import type { Duplex } from "node:stream";
import { WebSocketServer } from "ws";
import type { WebSocket } from "ws";
import { instanceId } from "../lib/instance.js";
import { createLogger } from "../lib/logger.js";
import { isShuttingDown } from "../lib/shutdown.js";
import { getOrCreateCorrelationId } from "../lib/request-context.js";
import { getSubmission } from "../services/submission-service.js";
import { websocketConnectionService } from "../services/websocket-connection.service.js";
import { attachWebSocketHeartbeat } from "./websocket-heartbeat.js";

const WS_PATH_PREFIX = "/ws/";

export function createSubmissionWebSocketServer(): WebSocketServer {
  return new WebSocketServer({ noServer: true });
}

function parseSubmissionId(pathname: string): string | null {
  if (!pathname.startsWith(WS_PATH_PREFIX)) {
    return null;
  }

  const submissionId = decodeURIComponent(pathname.slice(WS_PATH_PREFIX.length));
  return submissionId.length > 0 ? submissionId : null;
}

function rejectUpgrade(socket: Duplex, statusCode: number, statusText: string): void {
  socket.write(`HTTP/1.1 ${statusCode} ${statusText}\r\n\r\n`);
  socket.destroy();
}

function registerConnection(
  ws: WebSocket,
  submissionId: string,
  status: string,
  correlationId: string
): void {
  const log = createLogger({
    correlationId,
    submissionId,
    status,
    instanceId,
  });

  websocketConnectionService.add(submissionId, ws);

  ws.send(
    JSON.stringify({
      type: "connected",
      submissionId,
      status,
    })
  );

  const removeConnection = () => {
    websocketConnectionService.remove(submissionId, ws);
  };

  const stopHeartbeat = attachWebSocketHeartbeat(ws, {
    onStale: () => {
      log.warn("stale websocket connection terminated");
      removeConnection();
    },
  });

  const cleanup = () => {
    stopHeartbeat();
    removeConnection();
  };

  ws.on("close", cleanup);
  ws.on("error", (error) => {
    log.error({ err: error, status }, "websocket connection error");
    cleanup();
  });
}

export async function handleWebSocketUpgrade(
  wss: WebSocketServer,
  request: IncomingMessage,
  socket: Duplex,
  head: Buffer
): Promise<void> {
  const url = new URL(request.url ?? "", `http://${request.headers.host ?? "localhost"}`);
  const submissionId = parseSubmissionId(url.pathname);
  const correlationId = getOrCreateCorrelationId(request);
  const log = createLogger({
    correlationId,
    submissionId: submissionId ?? undefined,
    instanceId,
  });

  if (isShuttingDown()) {
    log.warn({ status: "rejected" }, "websocket upgrade rejected during shutdown");
    rejectUpgrade(socket, 503, "Service Unavailable");
    return;
  }

  if (!submissionId) {
    log.warn({ status: "rejected" }, "websocket upgrade rejected: invalid path");
    rejectUpgrade(socket, 400, "Bad Request");
    return;
  }

  let submission;

  try {
    submission = await getSubmission(submissionId);
  } catch (error) {
    log.error(
      {
        err: error instanceof Error ? error : undefined,
        status: "error",
      },
      "websocket upgrade failed during submission lookup"
    );
    rejectUpgrade(socket, 500, "Internal Server Error");
    return;
  }

  if (!submission) {
    log.info({ status: "not_found" }, "websocket upgrade rejected: submission not found");
    rejectUpgrade(socket, 404, "Not Found");
    return;
  }

  if (submission.status === "failed") {
    wss.handleUpgrade(request, socket, head, (ws) => {
      registerConnection(ws, submissionId, submission.status, correlationId);
      websocketConnectionService.deliverIfOwned(submissionId, {
        type: "result",
        submissionId,
        status: "failed",
        stdout: submission.stdout ?? "",
        stderr: submission.stderr ?? "Submission failed",
      });
    });
    return;
  }

  if (submission.status === "done") {
    wss.handleUpgrade(request, socket, head, (ws) => {
      registerConnection(ws, submissionId, submission.status, correlationId);
      websocketConnectionService.deliverIfOwned(submissionId, {
        type: "result",
        submissionId,
        status: "done",
        stdout: submission.stdout ?? "",
        stderr: submission.stderr ?? "",
      });
    });
    return;
  }

  wss.handleUpgrade(request, socket, head, (ws) => {
    registerConnection(ws, submissionId, submission.status, correlationId);
  });
}
