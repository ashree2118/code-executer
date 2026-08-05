import { WebSocket } from "ws";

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

  has(submissionId: string): boolean {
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
   * Deliver a final payload to all sockets for a submission, close them,
   * and remove the submission from the in-memory connection map.
   */
  sendAndClose(submissionId: string, payload: string | object): void {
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
}

export const websocketConnectionService = new WebSocketConnectionService();
