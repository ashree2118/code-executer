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
  message: SubmissionResultMessage
): Promise<void> {
  await redisService
    .getClient()
    .publish(SUBMISSION_RESULT_CHANNEL, JSON.stringify(message));
}
