import { Pool } from "pg";

import { config } from "../config.js";

export const pool = new Pool({
  connectionString: config.databaseUrl,
  max: config.poolMax,
});

export type PoolMetrics = {
  total: number;
  idle: number;
  waiting: number;
  max: number;
};

export function getPoolMetrics(): PoolMetrics {
  return {
    total: pool.totalCount,
    idle: pool.idleCount,
    waiting: pool.waitingCount,
    max: config.poolMax,
  };
}

export async function closePool(): Promise<void> {
  await pool.end();
}
