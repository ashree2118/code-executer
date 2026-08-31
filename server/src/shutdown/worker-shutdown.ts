import type { Worker } from "bullmq";

import { closePool } from "../db/pool.js";
import { closeRedis } from "../lib/redis.js";
import { failedQueue } from "../queue/failed.queue.js";
import type { SubmissionJobData } from "../types/submission-job.js";

export async function shutdownWorkerResources(
  worker: Worker<SubmissionJobData>
): Promise<void> {
  await worker.close();
  await failedQueue.close();
  await closeRedis();
  await closePool();
}
