/**
 * Recorded results from the project's own benchmarks. Sources:
 * ARCHITECTURE.md (k6 load test), server/load-tests/results/*.json, and the
 * sandbox / index tests run against the local Docker stack.
 * Shown whenever the live API is unreachable, and always labelled "recorded".
 */

export const PIPELINE_STEPS = [
  {
    id: "submit",
    title: "Submit",
    tech: "Express · Postgres",
    body: "POST /api/submit validates the request, rate-limits it with a Redis Lua sliding window, saves a row with status=pending, and returns a submissionId in tens of milliseconds.",
  },
  {
    id: "queue",
    title: "Queue",
    tech: "BullMQ · Redis",
    body: "The job is enqueued with 3 attempts and exponential backoff. Jobs that exhaust retries land in a dead-letter queue and the submission is marked failed.",
  },
  {
    id: "worker",
    title: "Worker",
    tech: "Separate processes ×3",
    body: "Workers claim the row with SELECT … FOR UPDATE so two workers can never run the same submission, and check the SHA-256 result cache before doing any work.",
  },
  {
    id: "sandbox",
    title: "Sandbox",
    tech: "Docker per run",
    body: "Each run gets a throwaway container: 128 MB RAM, 0.5 CPU, no network, non-root, capped process count, and a 5 s kill timeout.",
  },
  {
    id: "push",
    title: "Push",
    tech: "Redis pub/sub · WebSocket",
    body: "The worker publishes the result. Every API replica receives it; only the one holding that client's socket forwards it. Heartbeats and client back-off reconnect handle dead connections.",
  },
] as const;

export const LOAD_TEST = {
  setup: "k6 · 100 VUs · 3 min · 40% submit / 60% poll · 3 API + 3 workers",
  rows: [
    { label: "Parallel executions", before: 3, after: 6, unit: "", lowerIsBetter: false },
    { label: "Submit p95", before: 143, after: 75, unit: "ms", lowerIsBetter: true },
    { label: "Status p95", before: 107, after: 37, unit: "ms", lowerIsBetter: true },
  ],
  finding:
    "The first bottleneck was worker throughput, not the API, Postgres or Redis (pool waiting stayed at 0, Redis under 10 MB). Raising WORKER_CONCURRENCY from 1 to 2 doubled parallel executions.",
};

export const INDEX_BENCH = {
  query: "WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50 · 100,000 rows",
  before: { plan: "Seq Scan + top-N sort", ms: 12.058 },
  after: { plan: "Index Scan (user_id, created_at DESC)", ms: 0.123 },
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
    detail: "“can't fork” inside the container; host unaffected",
  },
  {
    name: "Allocate 4 GB",
    result: "OOM-killed",
    detail: "Exit code 137 at the 128 MB limit",
  },
  {
    name: "Compile + run Java",
    result: "Works under limits",
    detail: "javac and the JVM run within 128 processes",
  },
];

export const FEATURES = [
  "Async job queue with retries + dead-letter queue",
  "Redis sliding-window rate limiter (Lua, atomic)",
  "SHA-256 result cache with 1 h TTL",
  "WebSocket push over Redis pub/sub across replicas",
  "Heartbeats + exponential-backoff reconnect",
  "Row-level locking for exactly-once processing",
  "Pino logs with correlation IDs end to end",
  "Prometheus metrics: counters, histogram, gauges",
  "Graceful shutdown that drains in-flight jobs",
  "3 API replicas behind Nginx (least_conn + ip_hash)",
];
