import { submissionQueue } from "../queue/submission.queue.js";
import { activeWorkers, queueDepth } from "./prometheus.js";

export async function refreshQueueMetrics(): Promise<void> {
  const counts = await submissionQueue.getJobCounts("wait", "delayed", "active");

  queueDepth.set((counts.wait ?? 0) + (counts.delayed ?? 0));
  activeWorkers.set(counts.active ?? 0);
}
