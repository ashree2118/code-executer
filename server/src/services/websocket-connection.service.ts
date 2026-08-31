import { WebSocket } from "ws";

/**
 * In-memory WebSocket registry scoped to this API process.
 *
 * In a multi-instance deployment every API server subscribes to the same
 * Redis Pub/Sub channel. Each instance only holds connections for clients
 * that connected to it, so delivery methods no-op unless this process owns
 * the submission's socket(s).
 */
export class WebSocketConnectionService {
  private readonly connections = new Map<string, Set<WebSocket>>();

  add(submissionId: string, socket: WebSocket): void {
    let sockets = this.connections.get(submissionId);

    if (!sockets) {
      sockets = new Set();
      this.connections.set(submissionId, sockets);
    }

    sockets.add(socket);
  }

  remove(submissionId: string, socket: WebSocket): void {
    const sockets = this.connections.get(submissionId);

    if (!sockets) {
      return;
    }

    sockets.delete(socket);

    if (sockets.size === 0) {
      this.connections.delete(submissionId);
    }
  }

  /**
   * Whether this process currently holds at least one WebSocket for the
   * submission. Other API instances may return false for the same id.
   */
  hasLocalConnection(submissionId: string): boolean {
    const sockets = this.connections.get(submissionId);
    return sockets !== undefined && sockets.size > 0;
  }

  send(submissionId: string, payload: string | object): void {
    const sockets = this.connections.get(submissionId);

    if (!sockets) {
      return;
    }

    const message = typeof payload === "string" ? payload : JSON.stringify(payload);

    for (const socket of sockets) {
      if (socket.readyState === WebSocket.OPEN) {
        socket.send(message);
      }
    }
  }

  /**
   * Deliver a final payload only when this process owns the connection.
   * Returns true if a local WebSocket was found and closed; false on other
   * instances that received the same Pub/Sub message.
   */
  deliverIfOwned(submissionId: string, payload: string | object): boolean {
    if (!this.hasLocalConnection(submissionId)) {
      return false;
    }

    this.sendAndClose(submissionId, payload);
    return true;
  }

  /**
   * Send a final payload to all local sockets for a submission, close them,
   * and remove the submission from this process's connection map.
   */
  private sendAndClose(submissionId: string, payload: string | object): void {
    const sockets = this.connections.get(submissionId);

    if (!sockets) {
      return;
    }

    const message = typeof payload === "string" ? payload : JSON.stringify(payload);
    const toClose = [...sockets];

    this.connections.delete(submissionId);

    for (const socket of toClose) {
      if (socket.readyState === WebSocket.OPEN) {
        socket.send(message);
      }

      if (
        socket.readyState === WebSocket.OPEN ||
        socket.readyState === WebSocket.CONNECTING
      ) {
        socket.close();
      }
    }
  }

  closeAll(): void {
    for (const sockets of this.connections.values()) {
      for (const socket of sockets) {
        if (
          socket.readyState === WebSocket.OPEN ||
          socket.readyState === WebSocket.CONNECTING
        ) {
          socket.close(1001, "Server shutting down");
        }
      }
    }

    this.connections.clear();
  }
}

export const websocketConnectionService = new WebSocketConnectionService();
