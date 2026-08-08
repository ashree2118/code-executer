import type { IncomingMessage } from "node:http";
import type { Duplex } from "node:stream";
import { WebSocketServer } from "ws";
import type { WebSocket } from "ws";
import { instanceId } from "../lib/instance.js";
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
  status: string
): void {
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
      console.log(
        `[${instanceId}] Stale WebSocket for submission ${submissionId}, terminating`
      );
      removeConnection();
    },
  });

  const cleanup = () => {
    stopHeartbeat();
    removeConnection();
  };

  ws.on("close", cleanup);
  ws.on("error", cleanup);
}

export async function handleWebSocketUpgrade(
  wss: WebSocketServer,
  request: IncomingMessage,
  socket: Duplex,
  head: Buffer
): Promise<void> {
  const url = new URL(request.url ?? "", `http://${request.headers.host ?? "localhost"}`);
  const submissionId = parseSubmissionId(url.pathname);

  if (!submissionId) {
    rejectUpgrade(socket, 400, "Bad Request");
    return;
  }

  let submission;

  try {
    submission = await getSubmission(submissionId);
  } catch {
    rejectUpgrade(socket, 500, "Internal Server Error");
    return;
  }

  if (!submission) {
    rejectUpgrade(socket, 404, "Not Found");
    return;
  }

  wss.handleUpgrade(request, socket, head, (ws) => {
    registerConnection(ws, submissionId, submission.status);
  });
}
