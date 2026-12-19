/**
 * Content for the "Watch it work" diagrams. Every step mirrors the code in
 * the named file; snippets are copied from it.
 */

export type NodeId = "browser" | "api" | "redis" | "worker" | "docker" | "postgres";

export const NODES: { id: NodeId; label: string }[] = [
  { id: "browser", label: "Browser" },
  { id: "api", label: "API" },
  { id: "redis", label: "Redis" },
  { id: "worker", label: "Worker" },
  { id: "docker", label: "Docker" },
  { id: "postgres", label: "Postgres" },
];

export type WatchStep = {
  title: string;
  file: string;
  body: string;
  code?: string;
  from?: NodeId;
  to?: NodeId;
  hop?: string;
  /** Submission status after this step (scenario diagrams). */
  status?: "pending" | "running" | "done" | "failed";
};

export const END_TO_END: WatchStep[] = [
  {
    title: "Submit",
    file: "server/src/routes/route.ts",
    from: "browser",
    to: "api",
    hop: "POST /api/submit",
    body: "The browser sends the language, code and optional stdin. Nginx picks one of the three API replicas (least_conn). Missing code or language is rejected with a 400 right here.",
    code: `const { language, code } = req.body;
if (!code || !language) {
  return res.status(400)
    .send("Code and language are required");
}`,
  },
  {
    title: "Rate limit",
    file: "server/src/lua/slidingWindow.lua",
    from: "api",
    to: "redis",
    hop: "EVAL slidingWindow.lua",
    body: "Before the handler runs, a Lua script drops entries older than the window from this user's sorted set, counts what is left, and either adds the request or refuses it. Running as one script keeps the check-and-add atomic. Over the limit returns 429.",
    code: `redis.call("ZREMRANGEBYSCORE", key, 0, now - window_ms)
local request_count = redis.call("ZCARD", key)
if request_count >= limit then
  return 0
end
redis.call("ZADD", key, now, member)`,
  },
  {
    title: "Save the row",
    file: "server/src/routes/route.ts",
    from: "api",
    to: "postgres",
    hop: "INSERT submission (pending)",
    body: "The submission is written first, with status pending, so there is a record to poll even if everything after this fails.",
    code: `submissionId = await createSubmission(language, code);`,
  },
  {
    title: "Enqueue and answer",
    file: "server/src/routes/route.ts",
    from: "api",
    to: "redis",
    hop: "BullMQ add → { submissionId }",
    body: "A job carrying the submission and correlation ID goes onto the queue. Requests from the UI jump ahead of everything else, and the API answers immediately without waiting for execution. The browser then opens a WebSocket to /ws/:submissionId.",
    code: `await submissionQueue.add("execute-submission", {
  submissionId, language, code, stdin,
  correlationId: req.correlationId,
}, {
  priority: req.headers["x-interactive"] === "true" ? 1 : 10,
});
return res.json({ submissionId, correlationId });`,
  },
  {
    title: "Worker picks it up",
    file: "server/src/workers/submission.worker.ts",
    from: "redis",
    to: "worker",
    hop: "job: execute-submission",
    body: "One of three worker containers takes the job (two jobs at a time each). It first checks the result cache. A hit finishes the submission right there without touching Docker.",
    code: `const cached = await lookupExecutionResult(language, code, stdin);
if (cached) {
  // pending -> done, publish with cached: true
}`,
  },
  {
    title: "Claim the row",
    file: "server/src/services/submission-service.ts",
    from: "worker",
    to: "postgres",
    hop: "SELECT … FOR UPDATE → running",
    body: "The worker locks the row inside a transaction and moves it from pending to running. If another worker already claimed it, the claim returns nothing and this worker skips the job.",
    code: `SELECT id, language, code, status …
FROM submissions
WHERE id = $1
FOR UPDATE`,
  },
  {
    title: "Run in the sandbox",
    file: "server/src/services/execution-service.ts",
    from: "worker",
    to: "docker",
    hop: "create → start → wait (5 s)",
    body: "A fresh container is created with the memory, CPU, process and network limits, the code is copied in, and the worker races the container against a 5 second timer. On timeout the container is killed. The container is removed either way.",
    code: `exitCode = await Promise.race([waitPromise, timeoutPromise]);
// timeoutPromise rejects with "TIMEOUT" after 5000 ms
// -> killContainer(container); verdict TimeLimitExceeded`,
  },
  {
    title: "Save and publish",
    file: "server/src/workers/submission.worker.ts",
    from: "worker",
    to: "postgres",
    hop: "status = done · PUBLISH result",
    body: "An accepted result is stored in the cache, the submission becomes done with its stdout and stderr, and the worker publishes the result on a Redis channel so whichever API replica holds the browser's socket can forward it.",
    code: `await persistExecutionResult({ language, code, stdin, … });
await completeSubmission(submissionId, "done", stdout, stderr, …);
await publishSubmissionResult({ submissionId, status: "done", … }, log);`,
  },
  {
    title: "Push to the browser",
    file: "server/src/services/submission-result.subscriber.ts",
    from: "redis",
    to: "browser",
    hop: "WebSocket: result",
    body: "Every API replica receives the published message. Only the one that owns this submission's socket sends it; the others do nothing. The browser gets the result and the server closes the socket. If the socket never connects, the client falls back to polling GET /api/submission/:id.",
    code: `websocketConnectionService.deliverIfOwned(
  message.submissionId,
  buildSubmissionResultPayload(message)
);`,
  },
];

export type Scenario = {
  id: string;
  label: string;
  tagline: string;
  steps: WatchStep[];
};

export const SCENARIOS: Scenario[] = [
  {
    id: "happy",
    label: "Happy path",
    tagline: "print(6*7) runs once and succeeds.",
    steps: [
      { title: "Queued", status: "pending", file: "routes/route.ts", body: "Row saved as pending, job enqueued, submissionId returned." },
      { title: "Claimed", status: "running", file: "submission-service.ts", body: "Cache miss. The worker locks the row and moves it to running." },
      { title: "Container runs", status: "running", file: "execution-service.ts", body: "The container exits with code 0 before the 5 second timer.", code: "determineVerdict(exitCode: 0, …) → Accepted" },
      { title: "Stored and published", status: "done", file: "submission.worker.ts", body: "Result cached, row set to done, result published. The browser receives stdout: 42." },
    ],
  },
  {
    id: "cache",
    label: "Cache hit",
    tagline: "The same program submitted again skips Docker.",
    steps: [
      { title: "Queued", status: "pending", file: "routes/route.ts", body: "Same as any submission: saved as pending and enqueued." },
      { title: "Cache lookup hits", status: "pending", file: "execution-cache.service.ts", body: "The worker hashes language, code and stdin and finds a stored result (the log records which store it came from).", code: "const cached = await lookupExecutionResult(language, code, stdin);" },
      { title: "Done without running", status: "done", file: "submission.worker.ts", body: "The row goes straight from pending to done with the cached stdout. The published message carries cached: true. No container is created.", code: `transitionSubmissionStatus({
  expectedStatus: "pending",
  nextStatus: "done",
  message: \`cache hit (\${cached.source})\`,
})` },
    ],
  },
  {
    id: "loop",
    label: "Infinite loop",
    tagline: "while True: pass",
    steps: [
      { title: "Queued", status: "pending", file: "routes/route.ts", body: "Accepted like any other submission." },
      { title: "Running", status: "running", file: "execution-service.ts", body: "The container starts and the CPU is capped at 0.5 of a core. The code never exits." },
      { title: "Timer fires at 5 s", status: "running", file: "execution-service.ts", body: "The race between the container and the timer is won by the timer. The worker kills the container.", code: `if (error.message === "TIMEOUT") {
  timedOut = true;
  await killContainer(container);
}` },
      { title: "Marked failed", status: "failed", file: "submission.worker.ts", body: "The verdict is TimeLimitExceeded, so the row is set to failed and the failure is published. Measured on this stack: failed about 7 seconds after submit, container startup included." },
    ],
  },
  {
    id: "memory",
    label: "Memory bomb",
    tagline: "Allocate 4 GB inside a 128 MB container.",
    steps: [
      { title: "Queued", status: "pending", file: "routes/route.ts", body: "Accepted like any other submission." },
      { title: "Running", status: "running", file: "docker-service.ts", body: "The container has Memory and MemorySwap both set to 128 MB, so there is no swap to hide in.", code: `Memory: 128 * 1024 * 1024,
MemorySwap: 128 * 1024 * 1024,` },
      { title: "Kernel kills it", status: "running", file: "docker-service.ts", body: "The allocation crosses the limit and the kernel OOM-kills the process. The container exits with code 137. Measured: exit 137." },
      { title: "Marked failed", status: "failed", file: "execution-service.ts", body: "Exit code 137 maps to MemoryLimitExceeded, so the submission is failed and published.", code: `if (exitCode === 137) {
  return Verdict.MemoryLimitExceeded;
}` },
    ],
  },
  {
    id: "fork",
    label: "Fork bomb",
    tagline: ":(){ :|:& };:",
    steps: [
      { title: "Queued", status: "pending", file: "routes/route.ts", body: "Accepted like any other submission." },
      { title: "Running", status: "running", file: "docker-service.ts", body: "The container is limited to 128 processes.", code: "PidsLimit: 128," },
      { title: "Forks start failing", status: "running", file: "docker-service.ts", body: "Once 128 processes exist, every further fork gets \"Resource temporarily unavailable\". Measured: a Python loop was blocked after 127 forks, and the shell bomb printed \"can't fork\" repeatedly." },
      { title: "Contained", status: "done", file: "execution-service.ts", body: "The host never runs out of processes. The run ends when the program exits or when the 5 second timer fires, and the container is removed either way." },
    ],
  },
  {
    id: "race",
    label: "Two workers, one job",
    tagline: "A duplicate delivery reaches a second worker.",
    steps: [
      { title: "Worker A claims", status: "running", file: "submission-service.ts", body: "Worker A locks the row with FOR UPDATE, sees status pending, and sets it to running." },
      { title: "Worker B arrives", status: "running", file: "submission.worker.ts", body: "Worker B gets the same job and asks to claim it. The row is no longer pending, so the claim returns nothing.", code: `const claimed = await claimSubmissionForProcessing(submissionId);
if (!claimed) {
  // "submission already claimed, skipping"
  return { submissionId, skipped: true };
}` },
      { title: "Only A runs it", status: "done", file: "submission.worker.ts", body: "Worker B returns without running anything. The code runs once, and the result is stored and published once." },
    ],
  },
];

export const REPLICA_STEPS: WatchStep[] = [
  {
    title: "Socket opens on one replica",
    file: "nginx/nginx.conf",
    body: "The browser connects to /ws/:submissionId. Nginx routes WebSocket traffic with ip_hash, so it lands on one replica, and that replica keeps the socket in memory.",
    code: `upstream api_ws {
  ip_hash;
  server api-1:3000; server api-2:3000; server api-3:3000;
}`,
  },
  {
    title: "Worker publishes",
    file: "server/src/services/submission-result.publisher.ts",
    body: "When the run finishes, the worker publishes the result on a Redis pub/sub channel. It does not know or care which replica holds the socket.",
  },
  {
    title: "Every replica receives it",
    file: "server/src/services/submission-result.subscriber.ts",
    body: "All three API replicas subscribe to the same channel, so Redis hands the message to each of them.",
    code: `// All API processes subscribe to SUBMISSION_RESULT_CHANNEL.
// WebSocket connections live in-process only.`,
  },
  {
    title: "Each checks ownership",
    file: "server/src/services/submission-result.subscriber.ts",
    body: "Each replica asks whether it holds a socket for this submissionId. Exactly one says yes.",
    code: `const delivered = websocketConnectionService.deliverIfOwned(
  message.submissionId, payload
);`,
  },
  {
    title: "Owner delivers",
    file: "server/src/services/submission-result.subscriber.ts",
    body: "The owning replica sends the result and closes the socket. The other two do nothing, so the client never gets duplicates.",
  },
];
