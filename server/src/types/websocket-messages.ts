export type WebSocketConnectedMessage = {
  type: "connected";
  submissionId: string;
  status: string;
};

export type WebSocketResultMessage = {
  type: "result";
  submissionId: string;
  status: "done" | "failed";
  stdout: string;
  stderr: string;
  verdict?: string;
  cached?: boolean;
  source?: "redis" | "database";
};

export type WebSocketClientMessage =
  | WebSocketConnectedMessage
  | WebSocketResultMessage;
