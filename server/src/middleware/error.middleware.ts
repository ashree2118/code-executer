import type { ErrorRequestHandler, RequestHandler } from "express";

import { createLogger } from "../lib/logger.js";

export const notFoundHandler: RequestHandler = (req, res) => {
  const log = createLogger({
    correlationId: req.correlationId,
    userId: req.userId,
  });

  log.warn({ path: req.path, method: req.method }, "route not found");
  res.status(404).json({ error: "Not found" });
};

export const errorHandler: ErrorRequestHandler = (error, req, res, _next) => {
  const log = createLogger({
    correlationId: req.correlationId,
    userId: req.userId,
  });

  log.error(
    {
      err: error,
      path: req.path,
      method: req.method,
      status: "error",
    },
    "unhandled request error"
  );

  if (res.headersSent) {
    return;
  }

  res.status(500).json({
    error: error instanceof Error ? error.message : "Internal Server Error",
  });
};
