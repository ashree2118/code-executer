import type { Redis } from "ioredis";
import { Redis as IORedis } from "ioredis";
import { instanceId } from "../lib/instance.js";
import { redisConnection } from "../lib/redis.js";
import { websocketConnectionService } from "./websocket-connection.service.js";
import { buildSubmissionResultPayload } from "../ws/submission-result.payload.js";
import {
  SUBMISSION_RESULT_CHANNEL,
  type SubmissionResultMessage,
} from "../types/submission-result.js";

function parseMessage(raw: string): SubmissionResultMessage | null {
  try {
    const parsed = JSON.parse(raw) as SubmissionResultMessage;

    if (
      typeof parsed.submissionId !== "string" ||
      (parsed.status !== "done" && parsed.status !== "failed")
    ) {
      return null;
    }

    return {
      submissionId: parsed.submissionId,
      status: parsed.status,
      stdout: typeof parsed.stdout === "string" ? parsed.stdout : "",
      stderr: typeof parsed.stderr === "string" ? parsed.stderr : "",
      ...(parsed.verdict !== undefined ? { verdict: parsed.verdict } : {}),
      ...(parsed.cached !== undefined ? { cached: parsed.cached } : {}),
      ...(parsed.source !== undefined ? { source: parsed.source } : {}),
    };
  } catch {
    return null;
  }
}

/**
 * Attempt delivery on this API instance only.
 * Every instance receives the Pub/Sub message; non-owning instances no-op.
 */
function deliverToLocalWebSocket(message: SubmissionResultMessage): void {
  const delivered = websocketConnectionService.deliverIfOwned(
    message.submissionId,
    buildSubmissionResultPayload(message)
  );

  if (delivered) {
    console.log(
      `[${instanceId}] Delivered result to WebSocket for submission ${message.submissionId}`
    );
  }
}

/**
 * Subscribes to submission result events from Redis Pub/Sub.
 *
 * Multi-instance behaviour:
 * - All API processes subscribe to SUBMISSION_RESULT_CHANNEL.
 * - WebSocket connections live in-process only.
 * - On message, each instance checks local ownership before sending.
 */
export class SubmissionResultSubscriber {
  private subscriber: Redis | null = null;

  async start(): Promise<void> {
    if (this.subscriber) {
      return;
    }

    this.subscriber = new IORedis(redisConnection);

    this.subscriber.on("message", (channel, raw) => {
      if (channel !== SUBMISSION_RESULT_CHANNEL) {
        return;
      }

      const message = parseMessage(raw);
      if (!message) {
        console.error(`[${instanceId}] Invalid submission result message:`, raw);
        return;
      }

      deliverToLocalWebSocket(message);
    });

    await this.subscriber.subscribe(SUBMISSION_RESULT_CHANNEL);
    console.log(
      `[${instanceId}] Subscribed to Redis channel ${SUBMISSION_RESULT_CHANNEL}`
    );
  }

  async stop(): Promise<void> {
    if (!this.subscriber) {
      return;
    }

    await this.subscriber.unsubscribe(SUBMISSION_RESULT_CHANNEL);
    await this.subscriber.quit();
    this.subscriber = null;
  }
}

export const submissionResultSubscriber = new SubmissionResultSubscriber();
