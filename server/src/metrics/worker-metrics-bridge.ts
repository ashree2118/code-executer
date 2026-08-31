import { redisClient } from "../lib/redis.js";
import { executionDurationMs, submissionsTotal } from "./prometheus.js";

const SUBMISSIONS_KEY = "metrics:submissions_total";
const DURATIONS_KEY = "metrics:execution_duration_ms";
const lastSyncedSubmissionCounts: Record<string, number> = {};

export async function recordWorkerMetrics(
  status: string,
  durationMs: number
): Promise<void> {
  await redisClient.hincrby(SUBMISSIONS_KEY, status, 1);
  await redisClient.rpush(DURATIONS_KEY, durationMs.toString());
}

export async function syncWorkerMetrics(): Promise<void> {
  const counts = await redisClient.hgetall(SUBMISSIONS_KEY);

  for (const [status, rawValue] of Object.entries(counts)) {
    const value = Number(rawValue);
    const previous = lastSyncedSubmissionCounts[status] ?? 0;
    const delta = value - previous;

    if (delta > 0) {
      submissionsTotal.inc({ status }, delta);
      lastSyncedSubmissionCounts[status] = value;
    }
  }

  const durations = await redisClient.lrange(DURATIONS_KEY, 0, -1);
  if (durations.length === 0) {
    return;
  }

  for (const duration of durations) {
    executionDurationMs.observe(Number(duration));
  }

  await redisClient.del(DURATIONS_KEY);
}
