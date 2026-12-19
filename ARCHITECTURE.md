# Architecture

Online code-execution service: clients submit code, poll or subscribe for results, and workers run each submission in an isolated Docker container.

## System flow

```
Client
  │
  ▼
Nginx (:8080)
  ├─ HTTP  → least_conn → api-1/2/3
  └─ WS    → ip_hash    → api-1/2/3  (sticky per client IP)
       │
       ▼
POST /api/submit
  1. Persist submission (Postgres, status=queued)
  2. Enqueue job (BullMQ / Redis)
  3. Return submissionId immediately
       │
       ▼
Worker (BullMQ consumer)
  1. Claim submission (SELECT FOR UPDATE → running)
  2. Check execution cache (Redis + Postgres)
  3. Run code in Docker (python/node/java runner image)
  4. Persist result, update status (done/failed)
  5. Publish result on Redis Pub/Sub
       │
       ▼
API instance (Redis subscriber)
  └─ Push to local WebSocket if client is connected on that instance
```

**Status polling:** `GET /api/submission/:id` reads Postgres directly — no queue involvement.

**Observability:** `/metrics` (Prometheus), `/api/metrics/runtime` (load-test snapshots), structured JSON logs with `correlationId` from request through job to worker.

## Components

| Layer | Role |
|-------|------|
| **Nginx** | L7 load balancer; `least_conn` for HTTP, `ip_hash` for WebSocket stickiness |
| **API (×3)** | Stateless HTTP + WS; rate limiting, enqueue, result fan-in |
| **Worker (×3)** | BullMQ consumers; Docker execution via host socket |
| **Redis** | BullMQ queue, rate-limit sliding window, execution cache, Pub/Sub |
| **Postgres** | Submissions, execution results, audit logs |
| **Runner images** | Pre-built `python-runner`, `node-runner`, `java-runner` |

## Design decisions

**Async execution via queue.** Submit returns fast (~50–150 ms p95). Execution is decoupled so API replicas can scale independently of worker capacity.

**Stateless API + sticky WebSockets.** HTTP requests can hit any API instance. WebSocket connections are in-process, so Nginx uses `ip_hash` and results are delivered via Redis Pub/Sub to the instance holding the connection.

**Docker-per-submission isolation.** Each run gets its own container: 128 MB RAM (no swap), 0.5 CPU, 128 pids, no network, non-root, all capabilities dropped. Trade isolation for startup overhead (~2 s/job).

**Transactional status transitions.** `SELECT FOR UPDATE` prevents double-processing when workers retry or scale out.

**Execution cache.** Identical `(language, code, stdin)` skips Docker and returns a cached verdict.

**Graceful shutdown.** SIGTERM/SIGINT triggers a 30 s drain: stop accepting requests, finish in-flight jobs, close WebSockets, then exit.

## Tradeoffs

| Choice | Benefit | Cost |
|--------|---------|------|
| BullMQ over inline execution | API stays responsive under burst | Queue backlog when workers lag |
| Redis Pub/Sub for results | Cross-instance delivery without shared WS state | Fire-and-forget; late-connect clients must poll |
| Docker via host socket | Simple local/dev setup | Workers tied to Docker daemon; harder to run on Kubernetes without DinD |
| `removeOnComplete: 100` on jobs | Bounded Redis memory | BullMQ `completed` count is not a reliable throughput metric |
| 3 API + 3 worker replicas | Demonstrates horizontal scaling | Fixed sizing; not auto-scaled |

## Scaling behavior

**API tier** — scales horizontally. Stateless except in-memory WebSocket map. Adding replicas increases HTTP throughput linearly until Postgres pool or Redis becomes the limit.

**Worker tier** — scales by replica count **and** `WORKER_CONCURRENCY` (parallel jobs per worker). Throughput is bounded by Docker execution time, not CPU on the API.

**Postgres** — connection pool (`POOL_MAX=10` per API instance). Under load test, pool waiting stayed at 0; not the first bottleneck.

**Redis** — handles queue, cache, rate limits, and Pub/Sub. Peak memory ~9 MB at 100 VUs; not saturated.

**First capacity ceiling:** worker execution throughput. Each job spawns a container; max parallel runs = `worker_replicas × WORKER_CONCURRENCY`.

## Load test results (Week 8.2–8.3)

**Setup:** k6, 100 VUs, 3 min, 40% `POST /api/submit` + 60% `GET /api/submission/:id`, full Docker Compose stack.

### Before fix (`WORKER_CONCURRENCY=1`, 3 workers → 3 parallel runs)

| Metric | Value |
|--------|-------|
| Peak queue depth | 6,510 |
| Avg queue depth | 3,729 |
| Peak active workers | 3 |
| Worker throughput | 2.74 jobs/s |
| DB pool waiting | 0 |
| Redis peak | 8.8 MB |
| Submit p95 | 143 ms |
| Status p95 | 107 ms |
| HTTP failed rate | 0% |

### After fix (`WORKER_CONCURRENCY=2`, 3 workers → 6 parallel runs)

| Metric | Value | Change |
|--------|-------|--------|
| Peak queue depth | 6,243 | −4% |
| Avg queue depth | 3,530 | −5% |
| Peak active workers | 6 | 2× |
| DB pool waiting | 0 | — |
| Redis peak | 8.7 MB | — |
| Submit p95 | 75 ms | −48% |
| Status p95 | 37 ms | −65% |
| HTTP failed rate | 0% | — |

Submit/status latency improved because the API path was never the bottleneck — but lower queue pressure reduces Redis/BullMQ contention on the hot path.

## Bottleneck found

**Worker throughput lag** — the first subsystem to saturate.

Evidence:
- Queue depth grew monotonically while `activeWorkers` pinned at 3 (before fix).
- ~39 submissions/s enqueued vs ~2.7 jobs/s processed.
- DB pool waiting = 0, Redis < 10 MB, pool utilization < 20%.

Root cause: each submission runs in Docker (~2 s). With 3 workers at concurrency 1, the system caps at 3 parallel executions — far below enqueue rate.

## Fix applied

Raised BullMQ worker concurrency via `WORKER_CONCURRENCY` (default `1` → `2` in `docker-compose.yml`):

```typescript
// server/src/workers/submission.worker.ts
concurrency: config.workerConcurrency,
```

This doubles parallel Docker runs to 6 without changing API, Redis, or DB settings — the smallest change targeting the actual bottleneck.

**Not chosen (and why):**
- Bigger DB pool — pool was not waiting.
- More API replicas — submit path was already fast.
- Redis tuning — memory and latency were healthy.
- Caching — k6 sends unique code per request, so cache hit rate is ~0%.

## Next scaling steps (if asked in interview)

1. **Add worker replicas** — linear throughput gain until Docker daemon or host CPU is saturated.
2. **Tune `WORKER_CONCURRENCY`** — balance parallelism vs Docker overhead on the host.
3. **Warm container pool** — reduce per-job startup latency (bigger change, higher complexity).
4. **Separate executor service** — move Docker calls off BullMQ workers for independent scaling.
5. **Back-pressure** — return `503` or queue-position when depth exceeds a threshold instead of unbounded growth.

## Running the stack

```bash
docker compose up -d --build          # UI + API at http://localhost:8080
cd client && npm run dev              # dev UI at http://localhost:5173 (proxies to :8080)
cd server && npm run load:k6:full     # load test + metrics
cd server && npm run load:k6:compare  # before/after summary
```

Raw results: `server/load-tests/results/baseline-summary.json`, `after-summary.json`.
