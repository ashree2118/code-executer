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
    body: "The browser sends the language and code. A missing field gets a 400.",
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
    body: "A Redis Lua script counts recent requests. Over the limit: 429.",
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
    body: "Saved as pending first, so there is always a row to poll.",
    code: `submissionId = await createSubmission(language, code);`,
  },
  {
    title: "Enqueue and answer",
    file: "server/src/routes/route.ts",
    from: "api",
    to: "redis",
    hop: "BullMQ add → { submissionId }",
    body: "The job joins the queue and the API replies at once. The browser opens a WebSocket.",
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
    body: "One of three workers takes the job and checks the cache. A hit skips Docker.",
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
    body: "The worker locks the row and sets it to running. If it is taken, skip.",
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
    body: "A fresh container, raced against a 5 s timer. Killed on timeout, removed either way.",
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
    body: "Result cached, row marked done, result published on Redis.",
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
    body: "Every replica hears it. Only the socket's owner sends it.",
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
      { title: "Queued", status: "pending", file: "routes/route.ts", body: "Saved as pending, queued, id returned." },
      { title: "Claimed", status: "running", file: "submission-service.ts", body: "Cache miss. The worker locks the row: running." },
      { title: "Container runs", status: "running", file: "execution-service.ts", body: "The container exits with code 0 within 5 s.", code: "determineVerdict(exitCode: 0, …) → Accepted" },
      { title: "Stored and published", status: "done", file: "submission.worker.ts", body: "Cached, marked done, published. The browser gets 42." },
    ],
  },
  {
    id: "cache",
    label: "Cache hit",
    tagline: "The same program submitted again skips Docker.",
    steps: [
      { title: "Queued", status: "pending", file: "routes/route.ts", body: "Saved as pending and queued as usual." },
      { title: "Cache lookup hits", status: "pending", file: "execution-cache.service.ts", body: "The worker hashes the program and finds a stored result.", code: "const cached = await lookupExecutionResult(language, code, stdin);" },
      { title: "Done without running", status: "done", file: "submission.worker.ts", body: "Pending straight to done, with cached: true. No container.", code: `transitionSubmissionStatus({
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
      { title: "Queued", status: "pending", file: "routes/route.ts", body: "Accepted as usual." },
      { title: "Running", status: "running", file: "execution-service.ts", body: "Capped at half a core. The code never exits." },
      { title: "Timer fires at 5 s", status: "running", file: "execution-service.ts", body: "The timer wins the race. The worker kills the container.", code: `if (error.message === "TIMEOUT") {
  timedOut = true;
  await killContainer(container);
}` },
      { title: "Marked failed", status: "failed", file: "submission.worker.ts", body: "Verdict TimeLimitExceeded. Measured: failed about 7 s after submit." },
    ],
  },
  {
    id: "memory",
    label: "Memory bomb",
    tagline: "Allocate 4 GB inside a 128 MB container.",
    steps: [
      { title: "Queued", status: "pending", file: "routes/route.ts", body: "Accepted as usual." },
      { title: "Running", status: "running", file: "docker-service.ts", body: "128 MB limit with swap off, so nowhere to hide.", code: `Memory: 128 * 1024 * 1024,
MemorySwap: 128 * 1024 * 1024,` },
      { title: "Kernel kills it", status: "running", file: "docker-service.ts", body: "The kernel OOM-kills it. Measured: exit code 137." },
      { title: "Marked failed", status: "failed", file: "execution-service.ts", body: "Exit 137 maps to MemoryLimitExceeded: failed.", code: `if (exitCode === 137) {
  return Verdict.MemoryLimitExceeded;
}` },
    ],
  },
  {
    id: "fork",
    label: "Fork bomb",
    tagline: ":(){ :|:& };:",
    steps: [
      { title: "Queued", status: "pending", file: "routes/route.ts", body: "Accepted as usual." },
      { title: "Running", status: "running", file: "docker-service.ts", body: "The container is capped at 128 processes.", code: "PidsLimit: 128," },
      { title: "Forks start failing", status: "running", file: "docker-service.ts", body: "Past 128 processes every fork fails. Measured: blocked after 127 forks." },
      { title: "Contained", status: "done", file: "execution-service.ts", body: "The host is untouched. The run ends on exit or the 5 s timer." },
    ],
  },
  {
    id: "race",
    label: "Two workers, one job",
    tagline: "A duplicate delivery reaches a second worker.",
    steps: [
      { title: "Worker A claims", status: "running", file: "submission-service.ts", body: "Worker A locks the row and sets it to running." },
      { title: "Worker B arrives", status: "running", file: "submission.worker.ts", body: "Worker B gets the same job. The row is no longer pending, so the claim fails.", code: `const claimed = await claimSubmissionForProcessing(submissionId);
if (!claimed) {
  // "submission already claimed, skipping"
  return { submissionId, skipped: true };
}` },
      { title: "Only A runs it", status: "done", file: "submission.worker.ts", body: "B skips it. The code runs once." },
    ],
  },
];

export const REPLICA_STEPS: WatchStep[] = [
  {
    title: "Socket opens on one replica",
    file: "nginx/nginx.conf",
    body: "Nginx (ip_hash) sends the socket to one replica, which keeps it in memory.",
    code: `upstream api_ws {
  ip_hash;
  server api-1:3000; server api-2:3000; server api-3:3000;
}`,
  },
  {
    title: "Worker publishes",
    file: "server/src/services/submission-result.publisher.ts",
    body: "The worker publishes on Redis, without knowing who holds the socket.",
  },
  {
    title: "Every replica receives it",
    file: "server/src/services/submission-result.subscriber.ts",
    body: "All three replicas subscribe, so all three get the message.",
    code: `// All API processes subscribe to SUBMISSION_RESULT_CHANNEL.
// WebSocket connections live in-process only.`,
  },
  {
    title: "Each checks ownership",
    file: "server/src/services/submission-result.subscriber.ts",
    body: "Each asks: do I hold this socket? Exactly one says yes.",
    code: `const delivered = websocketConnectionService.deliverIfOwned(
  message.submissionId, payload
);`,
  },
  {
    title: "Owner delivers",
    file: "server/src/services/submission-result.subscriber.ts",
    body: "The owner sends the result and closes the socket. The others do nothing.",
  },
];
