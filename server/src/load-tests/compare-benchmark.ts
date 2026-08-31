import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  printComparison,
  summarizeRuntimeSamples,
  type BenchmarkSummary,
} from "./benchmark-summary.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const resultsDir = path.resolve(__dirname, "../../load-tests/results");
const BASELINE_FILE = path.join(resultsDir, "baseline-summary.json");
const AFTER_FILE = path.join(resultsDir, "after-summary.json");
const RUNTIME_FILE = path.join(resultsDir, "runtime-metrics.json");
const K6_SUMMARY_FILE = path.join(resultsDir, "k6-summary.json");

async function loadSummary(filePath: string): Promise<BenchmarkSummary> {
  const raw = await readFile(filePath, "utf8");
  return JSON.parse(raw) as BenchmarkSummary;
}

async function loadK6Summary(): Promise<BenchmarkSummary["k6"] | undefined> {
  try {
    const raw = await readFile(K6_SUMMARY_FILE, "utf8");
    return JSON.parse(raw) as BenchmarkSummary["k6"];
  } catch {
    try {
      const raw = await readFile(AFTER_FILE, "utf8");
      const existing = JSON.parse(raw) as BenchmarkSummary;
      return existing.k6;
    } catch {
      return undefined;
    }
  }
}

async function buildAfterSummaryFromRuntime(): Promise<BenchmarkSummary> {
  const raw = await readFile(RUNTIME_FILE, "utf8");
  const samples = JSON.parse(raw) as Parameters<typeof summarizeRuntimeSamples>[0];
  const durationSeconds = Number(process.env.LOAD_TEST_DURATION_MS ?? 5 * 60 * 1000) / 1000;

  const summary = summarizeRuntimeSamples(samples, durationSeconds, "after", {
    vus: Number(process.env.K6_VUS ?? 100),
    duration: process.env.K6_DURATION ?? "5m",
    submitRatio: Number(process.env.K6_SUBMIT_RATIO ?? 0.4),
    workerConcurrency: Number(process.env.WORKER_CONCURRENCY ?? 2),
    workerReplicas: Number(process.env.WORKER_REPLICAS ?? 3),
  });

  const k6 = await loadK6Summary();
  if (k6) {
    summary.k6 = k6;
  }

  return summary;
}

async function main() {
  const before = await loadSummary(BASELINE_FILE);
  let after: BenchmarkSummary;

  try {
    after = await loadSummary(AFTER_FILE);
  } catch {
    after = await buildAfterSummaryFromRuntime();
    await writeFile(AFTER_FILE, JSON.stringify(after, null, 2), "utf8");
  }

  printComparison(before, after);

  console.log("\nFix applied");
  console.log("============");
  console.log(
    "Increased BullMQ worker concurrency from 1 to 2 per worker (WORKER_CONCURRENCY=2)."
  );
  console.log(
    "This raises parallel Docker executions from 3 to 6 without changing API, Redis, or DB pool settings."
  );
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
