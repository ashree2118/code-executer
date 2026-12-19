import Router from "express";

import { getPoolMetrics, pool } from "../db/pool.js";
import { redisClient } from "../lib/redis.js";
import { refreshQueueMetrics } from "../metrics/queue-metrics.js";
import { syncWorkerMetrics } from "../metrics/worker-metrics-bridge.js";
import {
  activeWorkers,
  executionDurationMs,
  queueDepth,
  submissionsTotal,
} from "../metrics/prometheus.js";
import { instanceId } from "../lib/instance.js";
import { submissionQueue } from "../queue/submission.queue.js";

const router = Router();

router.get("/pool", (_req, res) => {
  res.json(getPoolMetrics());
});

router.get("/runtime", async (_req, res) => {
  try {
    await refreshQueueMetrics();
    await syncWorkerMetrics();

    const counts = await submissionQueue.getJobCounts(
      "wait",
      "delayed",
      "active",
      "completed",
      "failed"
    );
    const [memoryInfo, clientsInfo] = await Promise.all([
      redisClient.info("memory"),
      redisClient.info("clients"),
    ]);

    const submissionCounters = await submissionsTotal.get();
    const executionHistogram = await executionDurationMs.get();
    const queueDepthMetric = await queueDepth.get();
    const activeWorkersMetric = await activeWorkers.get();

    res.json({
      timestamp: new Date().toISOString(),
      instance: instanceId,
      workerConcurrency: Number(process.env.WORKER_CONCURRENCY ?? 1),
      pool: getPoolMetrics(),
      queue: {
        waiting: counts.wait ?? 0,
        delayed: counts.delayed ?? 0,
        active: counts.active ?? 0,
        completed: counts.completed ?? 0,
        failed: counts.failed ?? 0,
        depth:
          queueDepthMetric.values[0]?.value ??
          (counts.wait ?? 0) + (counts.delayed ?? 0),
        activeWorkers: activeWorkersMetric.values[0]?.value ?? counts.active ?? 0,
      },
      redis: {
        usedMemoryBytes: parseInfoValue(memoryInfo, "used_memory"),
        peakMemoryBytes: parseInfoValue(memoryInfo, "used_memory_peak"),
        connectedClients: parseInfoValue(clientsInfo, "connected_clients"),
      },
      worker: {
        submissionsTotal: Object.fromEntries(
          submissionCounters.values.map((entry) => [
            entry.labels.status ?? "unknown",
            entry.value,
          ])
        ),
        executionDurationMs: summarizeHistogram(executionHistogram.values),
      },
    });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : "Failed to collect runtime metrics",
    });
  }
});

router.get("/pool/load-test", async (req, res) => {
  const sleepMs = Number(req.query.sleepMs ?? 2000);
  const sleepSeconds = Math.min(Math.max(sleepMs, 0), 30_000) / 1000;

  try {
    await pool.query("SELECT pg_sleep($1)", [sleepSeconds]);
    res.json({ heldMs: sleepSeconds * 1000 });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : "Failed to hold connection",
    });
  }
});

function parseInfoValue(info: string, key: string): number {
  const line = info
    .split("\n")
    .find((entry) => entry.startsWith(`${key}:`));

  if (!line) {
    return 0;
  }

  return Number(line.split(":")[1]?.trim() ?? 0);
}

function summarizeHistogram(
  values: Array<{
    metricName?: string;
    value: number;
    labels?: Partial<Record<string, string | number>>;
  }>
) {
  const summary = {
    count: 0,
    sum: 0,
    p50Ms: 0,
    p95Ms: 0,
  };

  const buckets: Array<{ le: number; value: number }> = [];

  for (const entry of values) {
    if (entry.metricName?.endsWith("_count")) {
      summary.count = entry.value;
    } else if (entry.metricName?.endsWith("_sum")) {
      summary.sum = entry.value;
    } else if (entry.metricName?.endsWith("_bucket")) {
      const le = Number(entry.labels?.le ?? 0);
      buckets.push({ le, value: entry.value });
    }
  }

  buckets.sort((a, b) => a.le - b.le);
  summary.p50Ms = percentileFromBuckets(buckets, summary.count, 0.5);
  summary.p95Ms = percentileFromBuckets(buckets, summary.count, 0.95);

  return summary;
}

function percentileFromBuckets(
  buckets: Array<{ le: number; value: number }>,
  totalCount: number,
  percentile: number
): number {
  if (totalCount === 0 || buckets.length === 0) {
    return 0;
  }

  const target = totalCount * percentile;

  for (const bucket of buckets) {
    if (bucket.value >= target) {
      return bucket.le;
    }
  }

  return buckets[buckets.length - 1]?.le ?? 0;
}

export default router;
