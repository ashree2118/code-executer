import type { Logger } from "pino";

import { createLogger } from "../lib/logger.js";
import { redisService } from "../lib/redis.js";
import {
  SUBMISSION_RESULT_CHANNEL,
  type SubmissionResultMessage,
} from "../types/submission-result.js";

/**
 * Publishes submission completion events over Redis Pub/Sub.
 * Used by the worker — no WebSocket dependency.
 */
export async function publishSubmissionResult(
  message: SubmissionResultMessage,
  log: Logger = createLogger({ submissionId: message.submissionId })
): Promise<void> {
  try {
    await redisService
      .getClient()
      .publish(SUBMISSION_RESULT_CHANNEL, JSON.stringify(message));
  } catch (error) {
    log.error(
      {
        err: error,
        submissionId: message.submissionId,
        status: message.status,
      },
      "redis publish failed for submission result"
    );
    throw error;
  }
}
