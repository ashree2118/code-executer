type PoolMetrics = {
  total: number;
  idle: number;
  waiting: number;
  max: number;
};

const BASE_URL = process.env.POOL_LOAD_BASE_URL ?? "http://localhost:3000";
const REQUESTS = Number(process.env.POOL_LOAD_REQUESTS ?? 50);
const HOLD_MS = Number(process.env.POOL_LOAD_HOLD_MS ?? 3000);
const REQUEST_TIMEOUT_MS = Number(process.env.POOL_LOAD_TIMEOUT_MS ?? 15000);

function formatMetrics(metrics: PoolMetrics): string {
  return `total=${metrics.total} idle=${metrics.idle} waiting=${metrics.waiting} max=${metrics.max}`;
}

async function fetchPoolMetrics(): Promise<PoolMetrics> {
  const response = await fetch(`${BASE_URL}/api/metrics/pool`);
  if (!response.ok) {
    throw new Error(`Failed to fetch pool metrics: HTTP ${response.status}`);
  }

  return (await response.json()) as PoolMetrics;
}

async function holdConnection(requestIndex: number): Promise<number> {
  const startedAt = performance.now();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(
      `${BASE_URL}/api/metrics/pool/load-test?sleepMs=${HOLD_MS}`,
      { signal: controller.signal }
    );

    if (!response.ok) {
      const body = await response.text();
      throw new Error(`Request ${requestIndex} failed: HTTP ${response.status} ${body}`);
    }

    return performance.now() - startedAt;
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new Error(`Request ${requestIndex} timed out after ${REQUEST_TIMEOUT_MS} ms`);
    }

    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

async function runPoolExhaustionLoadTest() {
  console.log(`Base URL: ${BASE_URL}`);
  console.log(`Concurrent requests: ${REQUESTS}`);
  console.log(`Hold duration per request: ${HOLD_MS} ms\n`);

  const baseline = await fetchPoolMetrics();
  console.log(`Baseline pool metrics: ${formatMetrics(baseline)}`);

  let peakWaiting = baseline.waiting;
  let metricsPollError: string | null = null;

  const pollMetrics = async () => {
    while (!loadFinished) {
      try {
        const metrics = await fetchPoolMetrics();
        peakWaiting = Math.max(peakWaiting, metrics.waiting);
        console.log(`[metrics] ${formatMetrics(metrics)}`);
      } catch (error) {
        metricsPollError =
          error instanceof Error ? error.message : "Failed to poll pool metrics";
        break;
      }

      await new Promise((resolve) => setTimeout(resolve, 200));
    }
  };

  let loadFinished = false;
  const pollPromise = pollMetrics();
  const startedAt = performance.now();

  const results = await Promise.allSettled(
    Array.from({ length: REQUESTS }, (_, index) => holdConnection(index + 1))
  );

  loadFinished = true;
  await pollPromise;

  const fulfilled = results.filter((result) => result.status === "fulfilled").length;
  const rejected = results.filter((result) => result.status === "rejected").length;
  const latencies = results
    .filter((result): result is PromiseFulfilledResult<number> => result.status === "fulfilled")
    .map((result) => result.value);

  const finalMetrics = await fetchPoolMetrics();
  const totalDurationMs = performance.now() - startedAt;
  const averageLatencyMs =
    latencies.length === 0
      ? 0
      : latencies.reduce((sum, latency) => sum + latency, 0) / latencies.length;

  console.log("\nLoad test complete");
  console.log(`Duration: ${totalDurationMs.toFixed(0)} ms`);
  console.log(`Succeeded: ${fulfilled}`);
  console.log(`Failed: ${rejected}`);
  console.log(`Average latency: ${averageLatencyMs.toFixed(0)} ms`);
  console.log(`Peak waiting connections: ${peakWaiting}`);
  console.log(`Final pool metrics: ${formatMetrics(finalMetrics)}`);

  if (metricsPollError) {
    console.log(`Metrics polling stopped early: ${metricsPollError}`);
  }

  if (rejected > 0) {
    const firstFailure = results.find((result) => result.status === "rejected");
    if (firstFailure?.status === "rejected") {
      console.log(`First failure: ${firstFailure.reason}`);
    }
    process.exitCode = 1;
  }
}

runPoolExhaustionLoadTest().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
