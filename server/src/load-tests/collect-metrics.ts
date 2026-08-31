import {
  printComparison,
  summarizeRuntimeSamples,
  type BenchmarkSummary,
  type RuntimeSample,
} from "./benchmark-summary.js";

const BASE_URL = process.env.LOAD_TEST_BASE_URL ?? "http://localhost:8080";
const DURATION_MS = Number(process.env.LOAD_TEST_DURATION_MS ?? 5 * 60 * 1000);
const INTERVAL_MS = Number(process.env.LOAD_TEST_METRICS_INTERVAL_MS ?? 5000);
const OUTPUT_FILE =
  process.env.LOAD_TEST_METRICS_OUTPUT ?? "load-tests/results/runtime-metrics.json";
const SUMMARY_FILE =
  process.env.LOAD_TEST_SUMMARY_OUTPUT ?? "load-tests/results/after-summary.json";

async function fetchRuntimeMetrics(): Promise<RuntimeSample> {
  const response = await fetch(`${BASE_URL}/api/metrics/runtime`);
  if (!response.ok) {
    throw new Error(`Failed to fetch runtime metrics: HTTP ${response.status}`);
  }

  return (await response.json()) as RuntimeSample;
}

async function writeResults(samples: RuntimeSample[], summary: BenchmarkSummary) {
  const { mkdir, writeFile } = await import("node:fs/promises");
  const path = await import("node:path");

  await mkdir(path.dirname(OUTPUT_FILE), { recursive: true });
  await writeFile(OUTPUT_FILE, JSON.stringify(samples, null, 2), "utf8");
  await writeFile(SUMMARY_FILE, JSON.stringify(summary, null, 2), "utf8");
}

async function collectMetrics() {
  const samples: RuntimeSample[] = [];
  const startedAt = Date.now();
  const deadline = startedAt + DURATION_MS;

  console.log(`Collecting runtime metrics from ${BASE_URL}`);
  console.log(`Duration: ${DURATION_MS} ms, interval: ${INTERVAL_MS} ms`);

  while (Date.now() < deadline) {
    try {
      const sample = await fetchRuntimeMetrics();
      samples.push(sample);
      console.log(
        `[metrics] queue=${sample.queue.depth} activeWorkers=${sample.queue.activeWorkers} poolWaiting=${sample.pool.waiting} redisMb=${(sample.redis.usedMemoryBytes / (1024 * 1024)).toFixed(1)}`
      );
    } catch (error) {
      console.error(
        error instanceof Error ? error.message : "Failed to collect metrics sample"
      );
    }

    const remaining = deadline - Date.now();
    if (remaining <= 0) {
      break;
    }

    await new Promise((resolve) =>
      setTimeout(resolve, Math.min(INTERVAL_MS, remaining))
    );
  }

  const durationSeconds = (Date.now() - startedAt) / 1000;
  const summary = summarizeRuntimeSamples(samples, durationSeconds, "after", {
    vus: Number(process.env.K6_VUS ?? 100),
    duration: process.env.K6_DURATION ?? "5m",
    submitRatio: Number(process.env.K6_SUBMIT_RATIO ?? 0.4),
    workerConcurrency: Number(process.env.WORKER_CONCURRENCY ?? 2),
    workerReplicas: Number(process.env.WORKER_REPLICAS ?? 3),
  });

  await writeResults(samples, summary);

  console.log("\nRuntime metrics summary");
  console.log("=======================");
  console.log(`Samples: ${summary.runtime.samples}`);
  console.log(`Avg queue depth: ${summary.runtime.avgQueueDepth.toFixed(1)}`);
  console.log(`Peak queue depth: ${summary.runtime.peakQueueDepth}`);
  console.log(`Peak pool waiting: ${summary.runtime.peakPoolWaiting}`);
  console.log(`Peak redis memory: ${summary.runtime.peakRedisMb.toFixed(1)} MB`);
  console.log(
    `Worker throughput: ${summary.runtime.workerThroughputJobsPerSec.toFixed(2)} jobs/s (${summary.runtime.workerCompletedDelta} completed)`
  );
  console.log(`Results written to ${OUTPUT_FILE}`);
  console.log(`Summary written to ${SUMMARY_FILE}`);
  console.log("\nLikely first bottleneck");
  console.log("---------------------");
  console.log(summary.runtime.bottleneck);
}

collectMetrics().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
