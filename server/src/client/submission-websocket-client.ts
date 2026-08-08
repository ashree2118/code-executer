import {
  WS_RECONNECT_BACKOFF_MULTIPLIER,
  WS_RECONNECT_INITIAL_DELAY_MS,
  WS_RECONNECT_MAX_ATTEMPTS,
  WS_RECONNECT_MAX_DELAY_MS,
} from "../ws/websocket.config.js";
import type { WebSocketClientMessage } from "../types/websocket-messages.js";

type WebSocketConstructor = new (url: string) => WebSocketLike;

type WebSocketLike = {
  close: () => void;
  onopen: (() => void) | null;
  onmessage: ((event: { data: string | Buffer | ArrayBuffer }) => void) | null;
  onclose: (() => void) | null;
  onerror: ((error: unknown) => void) | null;
};

export type SubmissionWebSocketClientOptions = {
  baseUrl: string;
  submissionId: string;
  WebSocketImpl?: WebSocketConstructor;
  initialDelayMs?: number;
  maxDelayMs?: number;
  maxAttempts?: number;
  backoffMultiplier?: number;
  onOpen?: () => void;
  onMessage?: (message: WebSocketClientMessage) => void;
  onResult?: (message: Extract<WebSocketClientMessage, { type: "result" }>) => void;
  onReconnecting?: (attempt: number, delayMs: number) => void;
  onClose?: (event: { intentional: boolean }) => void;
  onError?: (error: unknown) => void;
};

function getWebSocketImpl(
  WebSocketImpl?: WebSocketConstructor
): WebSocketConstructor {
  if (WebSocketImpl) {
    return WebSocketImpl;
  }

  if (typeof globalThis.WebSocket !== "undefined") {
    return globalThis.WebSocket as unknown as WebSocketConstructor;
  }

  throw new Error(
    "WebSocket is not available. Pass WebSocketImpl when running outside a browser."
  );
}

function parseMessage(raw: string): WebSocketClientMessage | null {
  try {
    return JSON.parse(raw) as WebSocketClientMessage;
  } catch {
    return null;
  }
}

function toMessageString(
  data: string | Buffer | ArrayBuffer
): string | null {
  if (typeof data === "string") {
    return data;
  }

  if (data instanceof ArrayBuffer) {
    return new TextDecoder().decode(data);
  }

  if (Buffer.isBuffer(data)) {
    return data.toString("utf8");
  }

  return null;
}

function calculateBackoffDelay(
  attempt: number,
  initialDelayMs: number,
  maxDelayMs: number,
  multiplier: number
): number {
  return Math.min(initialDelayMs * multiplier ** attempt, maxDelayMs);
}

/**
 * WebSocket client for submission results with automatic reconnection.
 *
 * Protocol-level ping/pong is handled by the runtime (browser or ws package).
 * Reconnection uses exponential backoff and stops after a result is received
 * or when disconnect() is called.
 */
export class SubmissionWebSocketClient {
  private readonly options: Required<
    Pick<
      SubmissionWebSocketClientOptions,
      | "initialDelayMs"
      | "maxDelayMs"
      | "maxAttempts"
      | "backoffMultiplier"
    >
  > &
    SubmissionWebSocketClientOptions;

  private readonly WebSocketImpl: WebSocketConstructor;
  private socket: WebSocketLike | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectAttempt = 0;
  private intentionalClose = false;
  private started = false;

  constructor(options: SubmissionWebSocketClientOptions) {
    this.options = {
      initialDelayMs: options.initialDelayMs ?? WS_RECONNECT_INITIAL_DELAY_MS,
      maxDelayMs: options.maxDelayMs ?? WS_RECONNECT_MAX_DELAY_MS,
      maxAttempts: options.maxAttempts ?? WS_RECONNECT_MAX_ATTEMPTS,
      backoffMultiplier:
        options.backoffMultiplier ?? WS_RECONNECT_BACKOFF_MULTIPLIER,
      ...options,
    };

    this.WebSocketImpl = getWebSocketImpl(options.WebSocketImpl);
  }

  connect(): void {
    this.started = true;
    this.intentionalClose = false;
    this.clearReconnectTimer();
    this.openSocket();
  }

  disconnect(): void {
    this.intentionalClose = true;
    this.started = false;
    this.clearReconnectTimer();
    this.socket?.close();
    this.socket = null;
  }

  private openSocket(): void {
    const url = `${this.options.baseUrl.replace(/\/$/, "")}/ws/${encodeURIComponent(this.options.submissionId)}`;
    const socket = new this.WebSocketImpl(url);
    this.socket = socket;

    socket.onopen = () => {
      this.reconnectAttempt = 0;
      this.options.onOpen?.();
    };

    socket.onmessage = (event) => {
      const raw = toMessageString(event.data);
      if (!raw) {
        return;
      }

      const message = parseMessage(raw);
      if (!message) {
        return;
      }

      this.options.onMessage?.(message);

      if (message.type === "result") {
        this.intentionalClose = true;
        this.options.onResult?.(message);
      }
    };

    socket.onclose = () => {
      const intentional = this.intentionalClose;
      this.options.onClose?.({ intentional });

      if (!intentional && this.started) {
        this.scheduleReconnect();
      }
    };

    socket.onerror = (error) => {
      this.options.onError?.(error);
    };
  }

  private scheduleReconnect(): void {
    if (this.reconnectAttempt >= this.options.maxAttempts) {
      this.started = false;
      return;
    }

    const delayMs = calculateBackoffDelay(
      this.reconnectAttempt,
      this.options.initialDelayMs,
      this.options.maxDelayMs,
      this.options.backoffMultiplier
    );

    this.options.onReconnecting?.(this.reconnectAttempt + 1, delayMs);

    this.reconnectAttempt += 1;
    this.clearReconnectTimer();

    this.reconnectTimer = setTimeout(() => {
      this.openSocket();
    }, delayMs);
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }
}
