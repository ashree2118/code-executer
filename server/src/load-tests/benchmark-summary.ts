export type BenchmarkSummary = {
  label: string;
  capturedAt: string;
  test: {
    vus: number;
    duration: string;
    submitRatio: number;
    workerConcurrency: number;
    workerReplicas: number;
  };
  runtime: {
    samples: number;
    peakQueueDepth: number;
    avgQueueDepth: number;
    peakPoolWaiting: number;
    peakPoolUtilization: number;
    peakRedisMb: number;
    peakActiveWorkers: number;
    workerCompletedDelta: number;
    workerThroughputJobsPerSec: number;
    bottleneck: string;
  };
  k6?: {
    totalRequests: number;
    throughputRps: number;
    httpP95Ms: number;
    submitP95Ms: number;
    statusP95Ms: number;
    failedRate: number;
  };
};

export type RuntimeSample = {
  timestamp: string;
  pool: {
    total: number;
    idle: number;
    waiting: number;
    max: number;
  };
  queue: {
    waiting: number;
    delayed: number;
    active: number;
    completed: number;
    failed: number;
    depth: number;
    activeWorkers: number;
  };
  redis: {
    usedMemoryBytes: number;
    peakMemoryBytes: number;
    connectedClients: number;
  };
  worker: {
    submissionsTotal: Record<string, number>;
    executionDurationMs: {
      count: number;
      sum: number;
      p50Ms: number;
      p95Ms: number;
    };
  };
};

export function summarizeRuntimeSamples(
  samples: RuntimeSample[],
  durationSeconds: number,
  label: string,
  testConfig: BenchmarkSummary["test"]
): BenchmarkSummary {
  const firstWorkerDone = samples[0]?.worker.submissionsTotal.done ?? 0;
  const lastWorkerDone =
    samples[samples.length - 1]?.worker.submissionsTotal.done ?? firstWorkerDone;
  const firstWorkerFailed = samples[0]?.worker.submissionsTotal.failed ?? 0;
  const lastWorkerFailed =
    samples[samples.length - 1]?.worker.submissionsTotal.failed ?? firstWorkerFailed;
  const firstExecutionCount = samples[0]?.worker.executionDurationMs.count ?? 0;
  const lastExecutionCount =
    samples[samples.length - 1]?.worker.executionDurationMs.count ?? firstExecutionCount;

  const workerCompletedDelta = Math.max(
    lastWorkerDone - firstWorkerDone,
    lastWorkerFailed - firstWorkerFailed,
    lastExecutionCount - firstExecutionCount
  );

  const peakQueueDepth = maxBy(samples, (sample) => sample.queue.depth);
  const avgQueueDepth = averageBy(samples, (sample) => sample.queue.depth);
  const peakPoolWaiting = maxBy(samples, (sample) => sample.pool.waiting);
  const peakPoolUtilization = maxBy(
    samples,
    (sample) =>
      (sample.pool.total - sample.pool.idle) / Math.max(sample.pool.max, 1)
  );
  const peakRedisMb = maxBy(
    samples,
    (sample) => sample.redis.usedMemoryBytes / (1024 * 1024)
  );
  const peakActiveWorkers = maxBy(
    samples,
    (sample) => sample.queue.activeWorkers
  );

  const bottleneck = identifyBottleneck({
    peakQueueDepth,
    peakPoolWaiting,
    peakPoolUtilization,
    peakRedisMb,
    peakActiveWorkers,
    workerCompletedDelta,
    durationSeconds,
  });

  return {
    label,
    capturedAt: new Date().toISOString(),
    test: testConfig,
    runtime: {
      samples: samples.length,
      peakQueueDepth,
      avgQueueDepth,
      peakPoolWaiting,
      peakPoolUtilization,
      peakRedisMb,
      peakActiveWorkers,
      workerCompletedDelta,
      workerThroughputJobsPerSec:
        workerCompletedDelta / Math.max(durationSeconds, 1),
      bottleneck,
    },
  };
}

function maxBy<T>(samples: T[], selector: (sample: T) => number): number {
  return samples.reduce((max, sample) => Math.max(max, selector(sample)), 0);
}

function averageBy<T>(samples: T[], selector: (sample: T) => number): number {
  if (samples.length === 0) {
    return 0;
  }

  const total = samples.reduce((sum, sample) => sum + selector(sample), 0);
  return total / samples.length;
}

function identifyBottleneck(input: {
  peakQueueDepth: number;
  peakPoolWaiting: number;
  peakPoolUtilization: number;
  peakRedisMb: number;
  peakActiveWorkers: number;
  workerCompletedDelta: number;
  durationSeconds: number;
}): string {
  const workerThroughput =
    input.workerCompletedDelta / Math.max(input.durationSeconds, 1);

  if (input.peakPoolWaiting >= 3) {
    return `database connection pool saturation (peak waiting=${input.peakPoolWaiting})`;
  }

  if (input.peakPoolUtilization >= 0.9 && input.peakPoolWaiting >= 2) {
    return `database pool utilization above 90% (peak=${(input.peakPoolUtilization * 100).toFixed(1)}%, waiting=${input.peakPoolWaiting})`;
  }

  if (input.peakQueueDepth >= 20 && input.peakActiveWorkers >= 2) {
    return `worker throughput lag (queue depth peaked at ${input.peakQueueDepth} with ${input.peakActiveWorkers} active jobs)`;
  }

  if (input.peakRedisMb >= 128) {
    return `redis memory pressure (peak=${input.peakRedisMb.toFixed(1)} MB)`;
  }

  if (workerThroughput < 1 && input.peakQueueDepth > 0) {
    return `worker throughput below demand (completed ${input.workerCompletedDelta} jobs in ${input.durationSeconds.toFixed(0)}s)`;
  }

  return "no dominant bottleneck detected in runtime metrics";
}

export function printComparison(
  before: BenchmarkSummary,
  after: BenchmarkSummary
): void {
  console.log("\nWeek 8.3 benchmark comparison");
  console.log("============================");
  console.log(`Before bottleneck: ${before.runtime.bottleneck}`);
  console.log(`After bottleneck:  ${after.runtime.bottleneck}`);
  console.log("");
  console.log(
    formatRow(
      "Peak queue depth",
      before.runtime.peakQueueDepth,
      after.runtime.peakQueueDepth,
      "lower"
    )
  );
  console.log(
    formatRow(
      "Avg queue depth",
      before.runtime.avgQueueDepth.toFixed(1),
      after.runtime.avgQueueDepth.toFixed(1),
      "lower"
    )
  );
  console.log(
    formatRow(
      "Peak pool waiting",
      before.runtime.peakPoolWaiting,
      after.runtime.peakPoolWaiting,
      "lower"
    )
  );
  console.log(
    formatRow(
      "Peak active workers",
      before.runtime.peakActiveWorkers,
      after.runtime.peakActiveWorkers,
      "higher"
    )
  );
  console.log(
    formatRow(
      "Worker throughput (jobs/s)",
      before.runtime.workerThroughputJobsPerSec.toFixed(2),
      after.runtime.workerThroughputJobsPerSec.toFixed(2),
      "higher"
    )
  );
  console.log(
    formatRow(
      "Jobs completed (delta)",
      before.runtime.workerCompletedDelta,
      after.runtime.workerCompletedDelta,
      "higher"
    )
  );
  console.log(
    formatRow(
      "Peak Redis (MB)",
      before.runtime.peakRedisMb.toFixed(1),
      after.runtime.peakRedisMb.toFixed(1),
      "neutral"
    )
  );

  if (before.k6 && after.k6) {
    console.log("");
    console.log(
      formatRow(
        "HTTP throughput (req/s)",
        before.k6.throughputRps.toFixed(1),
        after.k6.throughputRps.toFixed(1),
        "higher"
      )
    );
    console.log(
      formatRow(
        "Submit p95 (ms)",
        before.k6.submitP95Ms.toFixed(0),
        after.k6.submitP95Ms.toFixed(0),
        "lower"
      )
    );
    console.log(
      formatRow(
        "Status p95 (ms)",
        before.k6.statusP95Ms.toFixed(0),
        after.k6.statusP95Ms.toFixed(0),
        "lower"
      )
    );
  }
}

function formatRow(
  label: string,
  before: string | number,
  after: string | number,
  better: "lower" | "higher" | "neutral"
): string {
  const beforeNum = Number(before);
  const afterNum = Number(after);
  let marker = " ";

  if (better !== "neutral" && Number.isFinite(beforeNum) && Number.isFinite(afterNum)) {
    if (better === "lower" && afterNum < beforeNum) {
      marker = "✓";
    } else if (better === "higher" && afterNum > beforeNum) {
      marker = "✓";
    }
  }

  return `${marker} ${label.padEnd(28)} ${String(before).padStart(10)} -> ${String(after).padStart(10)}`;
}
