import type { NextFunction, Request, Response } from "express";

import { isShuttingDown } from "../lib/shutdown.js";

export function shutdownMiddleware(
  _req: Request,
  res: Response,
  next: NextFunction
) {
  if (isShuttingDown()) {
    return res.status(503).json({ error: "Server is shutting down" });
  }

  return next();
}
