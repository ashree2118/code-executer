import type { Redis } from "ioredis";
import { Redis as IORedis } from "ioredis";
import { redisConnection } from "../lib/redis.js";
import { websocketConnectionService } from "./websocket-connection.service.js";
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

function deliverToWebSocket(message: SubmissionResultMessage): void {
  websocketConnectionService.sendAndClose(message.submissionId, {
    type: "result",
    submissionId: message.submissionId,
    status: message.status,
    stdout: message.stdout,
    stderr: message.stderr,
    ...(message.verdict !== undefined ? { verdict: message.verdict } : {}),
    ...(message.cached !== undefined ? { cached: message.cached } : {}),
    ...(message.source !== undefined ? { source: message.source } : {}),
  });
}

/**
 * Subscribes to submission result events and forwards them to WebSocket clients.
 * Must run in the API process (where WebSocket connections live).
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
        console.error("Invalid submission result Pub/Sub message:", raw);
        return;
      }

      deliverToWebSocket(message);
    });

    await this.subscriber.subscribe(SUBMISSION_RESULT_CHANNEL);
    console.log(`Subscribed to Redis channel ${SUBMISSION_RESULT_CHANNEL}`);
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
