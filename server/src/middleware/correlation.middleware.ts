import type { NextFunction, Request, Response } from "express";

import {
  getOrCreateCorrelationId,
  getRequestUserId,
} from "../lib/request-context.js";

export function correlationMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
) {
  req.correlationId = getOrCreateCorrelationId(req);
  req.userId = getRequestUserId(req);
  res.setHeader("x-correlation-id", req.correlationId);
  next();
}
