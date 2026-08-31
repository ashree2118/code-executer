# Code Executer Server

## Submit Benchmarks

The benchmark scripts send repeated `POST` requests to the existing `/api/submit` endpoint. They do not change application business logic.

Start the API, worker, Redis, Postgres, and Docker runtime first:

```bash
npm run dev
npm run worker
```

Run the cached benchmark:

```bash
npm run benchmark:cached
```

This submits the same Python program repeatedly. If the result is not already cached, the script sends one warm-up submit request, waits for the worker to populate Redis, then verifies the cache with another submit request before measuring.

Run the uncached benchmark:

```bash
npm run benchmark:uncached
```

This submits a unique Python program for each request, so every request should miss the result cache and follow the normal queue path.

Optional environment variables:

```bash
BENCHMARK_URL=http://localhost:3000/api/submit
BENCHMARK_REQUESTS=8
BENCHMARK_CONCURRENCY=3
BENCHMARK_REQUEST_TIMEOUT_MS=30000
BENCHMARK_WARMUP_DELAY_MS=15000
```

The default request count is kept below the app's default 10 requests/minute rate limit. Cached mode may use two extra submit requests for warm-up and verification. For larger benchmark runs, raise `RATE_LIMIT_REQUESTS` on the API process, then set a larger `BENCHMARK_REQUESTS` value.

Each benchmark prints:

- Requests/sec: higher is better.
- Average latency: mean response time across all requests.
- p50: half of requests completed at or below this latency.
- p95: 95% of requests completed at or below this latency.
- p99: 99% of requests completed at or below this latency.

Cached results should show lower latency and higher throughput than uncached results because cache hits return immediately from Redis instead of enqueueing execution work.

## Docker Compose (Week 8.1)

Run the full stack with 3 stateless API instances behind Nginx, 3 BullMQ workers, Redis, and PostgreSQL:

```bash
docker compose up --build -d
```

Or from `server/`:

```bash
npm run compose:up
```

Services:

- **nginx** (`:8080`) — load balances HTTP across 3 API instances; WebSocket routes use `ip_hash` stickiness
- **api-1 / api-2 / api-3** — stateless Express API (shared Redis + Postgres)
- **worker-1 / worker-2 / worker-3** — BullMQ consumers (queue backed by Redis)
- **redis** — cache, rate limiting, Pub/Sub, and BullMQ
- **postgres** — submissions and execution results (migrations run on first boot)
- **python-runner / node-runner / java-runner** — execution images built for workers via Docker socket

Submit through the load balancer:

```bash
curl -X POST http://localhost:8080/api/submit \
  -H "Content-Type: application/json" \
  -d '{"language":"python","code":"print(1)"}'
```

WebSocket results:

```bash
ws://localhost:8080/ws/<submissionId>
```

Stop the stack:

```bash
docker compose down
```

## k6 Load Test (Week 8.2)

100 virtual users for 5 minutes, mixing submission (`40%`) and status (`60%`) requests.

Prerequisites:

- [k6](https://k6.io/docs/get-started/installation/) installed locally, or Docker Compose profile
- Stack running (`docker compose up -d`)

Run k6 only:

```bash
K6_BASE_URL=http://localhost:8080 npm run load:k6
```

Collect runtime metrics (queue depth, DB pool, Redis, worker throughput) in parallel:

```bash
npm run load:k6:full
```

Metrics-only collector:

```bash
LOAD_TEST_BASE_URL=http://localhost:8080 npm run load:k6:metrics
```

Runtime metrics endpoint used during the test:

```bash
curl http://localhost:8080/api/metrics/runtime
```

Docker Compose k6 profile:

```bash
docker compose --profile load-test up k6
```

Captured signals:

- **Throughput / latency** — k6 summary (`submit_duration_ms`, `status_duration_ms`, `http_req_duration`)
- **Queue depth** — BullMQ waiting + delayed jobs
- **DB connections** — pool `total`, `idle`, `waiting`, `max`
- **Redis usage** — memory + connected clients
- **Worker throughput** — `submissions_total{status="done"}` delta and active jobs

The metrics collector writes `load-tests/results/runtime-metrics.json` and prints the likely first bottleneck (pool saturation, worker backlog, or Redis pressure).

## Bottleneck Fix (Week 8.3)

Week 8.2 load test (100 VUs, 40% submit / 60% status) showed **worker throughput lag** as the first bottleneck:

| Signal | Before (`WORKER_CONCURRENCY=1`) | After (`WORKER_CONCURRENCY=2`) |
|--------|----------------------------------|--------------------------------|
| Peak queue depth | 6,510 | 6,243 |
| Avg queue depth | 3,729 | 3,530 |
| Peak active workers | 3 | 6 |
| Worker throughput | 2.74 jobs/s | 2.14 jobs/s* |
| DB pool waiting | 0 | 0 |
| Redis peak | 8.8 MB | 8.7 MB |
| Submit p95 | 143 ms | 75 ms |

\*Worker counter delta was skewed because API Prometheus counters were not reset between runs; queue depth is the reliable comparison signal.

### Why workers were the bottleneck

Each submission runs in an isolated Docker container (~2s per job). With 3 worker replicas at concurrency 1, the system caps at **3 parallel executions** (~2.7 jobs/s). The k6 mix enqueues ~39 submissions/s, so the BullMQ queue grows while `activeWorkers` stays pinned at 3. DB pool waiting stayed at 0 and Redis stayed under 10 MB — neither was saturated.

### Fix applied

Increased BullMQ worker concurrency via `WORKER_CONCURRENCY` (default `1`, set to `2` in `docker-compose.yml` for worker services). This doubles parallel Docker executions to **6** without touching API, Redis, or DB pool settings.

```yaml
# docker-compose.yml (worker-1/2/3)
WORKER_CONCURRENCY: 2
```

```typescript
// src/workers/submission.worker.ts
concurrency: config.workerConcurrency,
```

### Re-run and compare

```bash
# Baseline (concurrency=1) — set WORKER_CONCURRENCY: 1 in docker-compose, then:
docker compose up -d --build
npm run load:k6:full
cp load-tests/results/runtime-metrics.json load-tests/results/baseline-runtime-metrics.json
npm run load:k6:summarize -- load-tests/results/baseline-runtime-metrics.json load-tests/results/baseline-summary.json before

# After fix (concurrency=2) — set WORKER_CONCURRENCY: 2, recreate workers, flush Redis:
docker compose up -d worker-1 worker-2 worker-3 --force-recreate
docker compose exec redis redis-cli FLUSHALL
docker compose restart api-1 api-2 api-3
npm run load:k6:full
npm run load:k6:compare
```

Results are stored in `load-tests/results/baseline-summary.json` and `load-tests/results/after-summary.json`.
