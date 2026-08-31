import Router from "express";

import { getPoolMetrics, pool } from "../db/pool.js";

const router = Router();

router.get("/pool", (_req, res) => {
  res.json(getPoolMetrics());
});

router.get("/pool/load-test", async (req, res) => {
  const sleepMs = Number(req.query.sleepMs ?? 2000);
  const sleepSeconds = Math.min(Math.max(sleepMs, 0), 30_000) / 1000;

  try {
    await pool.query("SELECT pg_sleep($1)", [sleepSeconds]);
    res.json({ heldMs: sleepSeconds * 1000 });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : "Failed to hold connection",
    });
  }
});

export default router;
