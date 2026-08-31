import { randomUUID } from "node:crypto";
import type { IncomingMessage } from "node:http";
import type { Request } from "express";

type RequestWithUser = Request & {
  user?: {
    id?: string;
    userId?: string;
  };
};

export function getRequestUserId(req: RequestWithUser): string {
  return (
    req.user?.id ??
    req.user?.userId ??
    req.ip ??
    req.socket.remoteAddress ??
    "anonymous"
  );
}

export function getOrCreateCorrelationId(
  req: Pick<IncomingMessage, "headers">
): string {
  const header = req.headers["x-correlation-id"];
  if (typeof header === "string" && header.length > 0) {
    return header;
  }

  if (Array.isArray(header) && header[0] && header[0].length > 0) {
    return header[0];
  }

  return randomUUID();
}
