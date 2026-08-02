type BenchmarkMode = "cached" | "uncached";

type LatencyStats = {
  requestsPerSecond: number;
  averageLatencyMs: number;
  p50Ms: number;
  p95Ms: number;
  p99Ms: number;
};

type SubmitResponse = {
  submissionId?: string;
};

type SubmissionStatusResponse = {
  id?: string;
  status?: string;
  stdout?: string;
  stderr?: string;
  exitCode?: number;
  executionTime?: number;
};

const API_URL = process.env.BENCHMARK_URL ?? "http://localhost:3000/api/submit";
const REQUESTS = Number(process.env.BENCHMARK_REQUESTS ?? 8);
const CONCURRENCY = Number(process.env.BENCHMARK_CONCURRENCY ?? 3);
const REQUEST_TIMEOUT_MS = Number(process.env.BENCHMARK_REQUEST_TIMEOUT_MS ?? 30000);
const WARMUP_DELAY_MS = Number(process.env.BENCHMARK_WARMUP_DELAY_MS ?? 15000);

const modeArg = process.argv[2];

if (modeArg !== "cached" && modeArg !== "uncached") {
  throw new Error("Usage: tsx src/benchmarks/submit.benchmark.ts <cached|uncached>");
}

const mode: BenchmarkMode = modeArg;

function getPayload(mode: BenchmarkMode, index: number) {
  const code = mode === "cached" ? "print(1)" : `print(${index})`;

  return {
    language: "python",
    code,
    stdin: "",
  };
}

function percentile(sortedValues: number[], percentileValue: number): number {
  if (sortedValues.length === 0) {
    return 0;
  }

  const index = Math.ceil((percentileValue / 100) * sortedValues.length) - 1;
  return sortedValues[Math.max(0, Math.min(index, sortedValues.length - 1))] ?? 0;
}

function calculateStats(latencies: number[], totalDurationMs: number): LatencyStats {
  const sorted = [...latencies].sort((a, b) => a - b);
  const totalLatency = latencies.reduce((sum, latency) => sum + latency, 0);

  return {
    requestsPerSecond: latencies.length / (totalDurationMs / 1000),
    averageLatencyMs: totalLatency / latencies.length,
    p50Ms: percentile(sorted, 50),
    p95Ms: percentile(sorted, 95),
    p99Ms: percentile(sorted, 99),
  };
}

async function delay(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function postSubmit(payload: ReturnType<typeof getPayload>) {
  const startedAt = performance.now();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    const body = (await response.json()) as SubmitResponse;

    if (!response.ok) {
      throw new Error(`Request failed with HTTP ${response.status}: ${JSON.stringify(body)}`);
    }

    return {
      latencyMs: performance.now() - startedAt,
      body,
    };
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new Error(`Request timed out after ${REQUEST_TIMEOUT_MS} ms`);
    }

    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

function hasSubmissionId(body: SubmitResponse): boolean {
  return typeof body.submissionId === "string" && body.submissionId.length > 0;
}

async function getSubmissionStatus(submissionId: string): Promise<SubmissionStatusResponse> {
  const response = await fetch(`${API_URL.replace(/\/submit$/, "")}/submission/${submissionId}`);
  if (!response.ok) {
    throw new Error(`Failed to fetch submission ${submissionId}: ${response.status}`);
  }

  return (await response.json()) as SubmissionStatusResponse;
}

async function waitForCompletedSubmission(submissionId: string): Promise<SubmissionStatusResponse> {
  const deadline = Date.now() + REQUEST_TIMEOUT_MS;

  while (Date.now() < deadline) {
    const status = await getSubmissionStatus(submissionId);
    if (status.status === "done") {
      return status;
    }

    await delay(500);
  }

  throw new Error(`Timed out waiting for submission ${submissionId} to complete`);
}

async function warmCacheIfNeeded() {
  if (mode !== "cached") {
    return;
  }

  const payload = getPayload(mode, 0);
  const warmup = await postSubmit(payload);

  if (!hasSubmissionId(warmup.body)) {
    throw new Error("Warm-up submission did not return a submissionId");
  }

  console.log(`Warm-up queued. Waiting ${WARMUP_DELAY_MS} ms for the worker to populate Redis...`);
  await delay(WARMUP_DELAY_MS);

  const completedWarmup = await waitForCompletedSubmission(warmup.body.submissionId!);
  if (completedWarmup.status !== "done") {
    throw new Error(
      "Cache was not primed. Make sure npm run worker is running, Docker execution works, and the warm-up submission succeeds. You can also increase BENCHMARK_WARMUP_DELAY_MS."
    );
  }
}

async function runBenchmark() {
  await warmCacheIfNeeded();

  const latencies: number[] = [];
  let nextRequestIndex = 0;
  const startedAt = performance.now();

  async function worker() {
    while (nextRequestIndex < REQUESTS) {
      const requestIndex = nextRequestIndex;
      nextRequestIndex += 1;

      const result = await postSubmit(getPayload(mode, requestIndex));

      if (!hasSubmissionId(result.body)) {
        throw new Error("Expected /api/submit to return a submissionId");
      }

      const completed = await waitForCompletedSubmission(result.body.submissionId!);
      if (completed.status !== "done") {
        throw new Error(`Submission ${result.body.submissionId} did not complete successfully`);
      }

      latencies.push(result.latencyMs);
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(CONCURRENCY, REQUESTS) }, () => worker())
  );

  const totalDurationMs = performance.now() - startedAt;
  const stats = calculateStats(latencies, totalDurationMs);

  console.log(`Benchmark: ${mode}`);
  console.log(`Endpoint: ${API_URL}`);
  console.log(`Requests: ${REQUESTS}`);
  console.log(`Concurrency: ${CONCURRENCY}`);
  console.log(`Requests/sec: ${stats.requestsPerSecond.toFixed(2)}`);
  console.log(`Average latency: ${stats.averageLatencyMs.toFixed(2)} ms`);
  console.log(`p50: ${stats.p50Ms.toFixed(2)} ms`);
  console.log(`p95: ${stats.p95Ms.toFixed(2)} ms`);
  console.log(`p99: ${stats.p99Ms.toFixed(2)} ms`);
}

runBenchmark().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
