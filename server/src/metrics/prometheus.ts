import { Counter, Gauge, Histogram, Registry } from "prom-client";

export const register = new Registry();

export const submissionsTotal = new Counter({
  name: "submissions_total",
  help: "Total number of submissions by status",
  labelNames: ["status"],
  registers: [register],
});

export const executionDurationMs = new Histogram({
  name: "execution_duration_ms",
  help: "Submission worker execution duration in milliseconds",
  buckets: [50, 100, 250, 500, 1000, 2500, 5000, 10000, 30000],
  registers: [register],
});

export const queueDepth = new Gauge({
  name: "queue_depth",
  help: "Number of submissions waiting in the queue",
  registers: [register],
});

export const activeWorkers = new Gauge({
  name: "active_workers",
  help: "Number of submissions currently being processed",
  registers: [register],
});
