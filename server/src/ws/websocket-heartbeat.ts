import type { WebSocket } from "ws";
import { WS_HEARTBEAT_INTERVAL_MS } from "./websocket.config.js";

type HeartbeatOptions = {
  intervalMs?: number;
  onStale?: () => void;
};

/**
 * Starts protocol-level ping/pong heartbeats on a server WebSocket.
 * If the client does not respond before the next interval, the socket is
 * terminated and onStale is invoked so the connection registry can clean up.
 *
 * Returns a stop function to clear the heartbeat timer.
 */
export function attachWebSocketHeartbeat(
  ws: WebSocket,
  options: HeartbeatOptions = {}
): () => void {
  const intervalMs = options.intervalMs ?? WS_HEARTBEAT_INTERVAL_MS;
  let isAlive = true;

  const onPong = () => {
    isAlive = true;
  };

  ws.on("pong", onPong);

  const timer = setInterval(() => {
    if (!isAlive) {
      options.onStale?.();
      ws.terminate();
      return;
    }

    isAlive = false;

    if (ws.readyState === ws.OPEN) {
      ws.ping();
    }
  }, intervalMs);

  const stop = () => {
    clearInterval(timer);
    ws.off("pong", onPong);
  };

  ws.once("close", stop);
  ws.once("error", stop);

  return stop;
}
