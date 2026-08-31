import type { NextFunction, Request, Response } from "express";

import { getRequestUserId } from "../lib/request-context.js";
import { rateLimiterService } from "../services/rateLimiter.service.js";

export async function rateLimitMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const userId = req.userId ?? getRequestUserId(req);
    const allowed = await rateLimiterService.allowRequest(userId);

    if (!allowed) {
      return res.status(429).json({ error: "Too many requests" });
    }

    return next();
  } catch (error) {
    return next(error);
  }
}
