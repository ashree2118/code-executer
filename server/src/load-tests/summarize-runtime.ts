import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  summarizeRuntimeSamples,
  type RuntimeSample,
} from "./benchmark-summary.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const resultsDir = path.resolve(__dirname, "../../load-tests/results");

async function main() {
  const runtimeFile = process.argv[2] ?? path.join(resultsDir, "runtime-metrics.json");
  const outputFile = process.argv[3] ?? path.join(resultsDir, "after-summary.json");
  const label = process.argv[4] ?? "after";

  const raw = await readFile(runtimeFile, "utf8");
  const samples = JSON.parse(raw) as RuntimeSample[];
  const durationSeconds = Number(process.env.LOAD_TEST_DURATION_MS ?? 5 * 60 * 1000) / 1000;

  const summary = summarizeRuntimeSamples(samples, durationSeconds, label, {
    vus: Number(process.env.K6_VUS ?? 100),
    duration: process.env.K6_DURATION ?? "5m",
    submitRatio: Number(process.env.K6_SUBMIT_RATIO ?? 0.4),
    workerConcurrency: Number(process.env.WORKER_CONCURRENCY ?? 2),
    workerReplicas: Number(process.env.WORKER_REPLICAS ?? 3),
  });

  try {
    const k6Raw = await readFile(path.join(resultsDir, "k6-summary.json"), "utf8");
    summary.k6 = JSON.parse(k6Raw);
  } catch {
    // k6 summary is optional when re-summarizing runtime metrics only
  }

  await writeFile(outputFile, JSON.stringify(summary, null, 2), "utf8");
  console.log(`Wrote ${outputFile}`);
  console.log(`Bottleneck: ${summary.runtime.bottleneck}`);
  console.log(
    `Worker throughput: ${summary.runtime.workerThroughputJobsPerSec.toFixed(2)} jobs/s`
  );
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
