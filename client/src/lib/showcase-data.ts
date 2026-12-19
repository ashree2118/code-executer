/** Figures on this page were recorded on a local Docker Compose stack. */

export const PIPELINE_STEPS = [
  {
    id: "submit",
    title: "Submit",
    tech: "Express · Postgres",
    source: "server/src/routes/route.ts",
    body: "POST /api/submit saves a row with status pending, enqueues a job and returns a submissionId without waiting for execution. Submit latency over 50 requests: p50 29 ms.",
  },
  {
    id: "queue",
    title: "Queue",
    tech: "BullMQ · Redis",
    source: "server/src/routes/route.ts, workers/submission.worker.ts",
    body: "Jobs are enqueued with 3 attempts and exponential backoff starting at 1 s. A job that exhausts its attempts moves to a failed-submissions queue and its submission is marked failed.",
  },
  {
    id: "worker",
    title: "Worker",
    tech: "3 worker containers",
    source: "server/src/workers/submission.worker.ts",
    body: "Three worker containers consume the queue, two jobs each at a time. Status updates take a row lock (SELECT … FOR UPDATE), the result cache is checked before running, and every job logs with the request's correlation ID, shown below.",
  },
  {
    id: "sandbox",
    title: "Sandbox",
    tech: "Docker per run",
    source: "server/src/services/docker-service.ts",
    body: "Every run is a throwaway container with the limits below. Fork bombs, a 4 GB allocation and an infinite loop were run against it; results are in the Sandbox section.",
  },
  {
    id: "push",
    title: "Push",
    tech: "Redis pub/sub · WebSocket",
    source: "server/src/ws, services/submission-result.subscriber.ts",
    body: "The worker publishes the result over Redis pub/sub and the API replica holding the client's socket pushes it. Servers ping every 30 s, and the client reconnects with exponential backoff (1 s, 2 s, 4 s … up to 30 s). A real capture is below.",
  },
];

export const LOAD_TEST = {
  setup: "k6 · 100 VUs · 3 min · 40% submit / 60% poll · 3 API + 3 workers (from ARCHITECTURE.md)",
  rows: [
    { label: "Peak parallel executions", before: 3, after: 6, unit: "", lowerIsBetter: false },
    { label: "Submit p95", before: 143, after: 75, unit: "ms", lowerIsBetter: true },
    { label: "Status p95", before: 107, after: 37, unit: "ms", lowerIsBetter: true },
  ],
  finding:
    "Worker throughput was the first bottleneck: pool waiting stayed at 0 and Redis stayed under 10 MB. Raising WORKER_CONCURRENCY from 1 to 2 doubled parallel executions. Peak queue depth barely moved (6,510 → 6,243), so the backlog was not cleared. The project's own notes call the p95 drop a side effect, not the goal.",
};

export const INDEX_BENCH = {
  query: "WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50 · 100,000 rows · EXPLAIN ANALYZE",
  before: { plan: "Seq Scan + top-N sort", ms: 12.058 },
  after: { plan: "Index Scan (user_id, created_at DESC)", ms: 0.123 },
};

export const CACHE_BENCH = {
  setup: "server benchmark script · 50 submit requests · concurrency 5 · Python",
  rows: [
    { label: "p50", uncached: 28.95, cached: 24.0 },
    { label: "p95", uncached: 774.03, cached: 65.16 },
    { label: "p99", uncached: 800.55, cached: 75.12 },
  ],
  note: "Latency of the submit request. The median barely changes; the benefit is in the tail, because a cache hit skips the queue and Docker.",
};

export const SANDBOX_LIMITS = [
  "128 MB memory, swap disabled",
  "0.5 CPU",
  "No network",
  "Non-root user",
  "128 process limit",
  "All capabilities dropped",
  "no-new-privileges",
  "5 s execution timeout",
];

export const SANDBOX_TESTS = [
  {
    name: "Python fork bomb",
    result: "Blocked after 127 forks",
    detail: "Errno 11: Resource temporarily unavailable",
  },
  {
    name: "Shell fork bomb  :(){ :|:& };:",
    result: "Contained",
    detail: "“can't fork” inside the container; the command finished",
  },
  {
    name: "Allocate 4 GB",
    result: "OOM-killed",
    detail: "Exit code 137 at the 128 MB limit",
  },
  {
    name: "Infinite loop",
    result: "Killed, marked failed",
    detail: "Submission status failed about 7 s after submit, including container startup",
  },
  {
    name: "Compile + run Java",
    result: "Works under limits",
    detail: "javac and the JVM run within 128 processes",
  },
];

export const WS_CAPTURE = `ws connect  /ws/dc1cf81d…
  64 ms  { "type": "connected", "status": "pending" }
 878 ms  { "type": "result", "status": "done",
           "stdout": "ws-1797703907305\\n", "verdict": "Accepted" }
 892 ms  server closes the socket`;

export const WORKER_LOG = `{"level":30,"service":"code-executer",
 "correlationId":"c8614ac3-0d9a-44ae-bcac-411818609ce7",
 "submissionId":"e669c4cf-1cd7-41ed-bf01-ce3326837262",
 "jobId":"16","status":"processing","msg":"worker job started"}`;

export const FEATURES: { text: string; source: string }[] = [
  { text: "Job queue with retries, backoff and a dead-letter queue", source: "routes/route.ts" },
  { text: "Docker sandbox per run", source: "docker-service.ts" },
  { text: "WebSocket result push over Redis pub/sub", source: "submission-result.subscriber.ts" },
  { text: "Heartbeats and client reconnect with backoff", source: "ws/websocket-heartbeat.ts" },
  { text: "Redis result cache", source: "execution-cache.service.ts" },
  { text: "Redis Lua sliding-window rate limiter", source: "lua/slidingWindow.lua" },
  { text: "Row locking on status updates", source: "submission-service.ts" },
  { text: "Composite index on submissions", source: "migrations/004" },
  { text: "Prometheus counters, histogram and gauges at /metrics", source: "metrics/prometheus.ts" },
  { text: "Correlation IDs in structured logs", source: "middleware/correlation.middleware.ts" },
  { text: "Graceful shutdown that drains in-flight jobs", source: "lib/shutdown.ts" },
  { text: "3 API replicas behind Nginx", source: "docker-compose.yml" },
];
