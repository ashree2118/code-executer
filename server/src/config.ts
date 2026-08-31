import dotenv from "dotenv";

dotenv.config();

export const config = {
  cacheEnabled: process.env.CACHE_ENABLED === "true",
  databaseUrl: process.env.DATABASE_URL,
  poolMax: Number(process.env.POOL_MAX ?? 10),
  logLevel: process.env.LOG_LEVEL ?? "info",
  shutdownTimeoutMs: Number(process.env.SHUTDOWN_TIMEOUT_MS ?? 30_000),
  workerConcurrency: Number(process.env.WORKER_CONCURRENCY ?? 1),
};
