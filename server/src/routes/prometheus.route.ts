import Router from "express";

import { refreshQueueMetrics } from "../metrics/queue-metrics.js";
import { register } from "../metrics/prometheus.js";
import { syncWorkerMetrics } from "../metrics/worker-metrics-bridge.js";

const router = Router();

router.get("/", async (_req, res) => {
  try {
    await refreshQueueMetrics();
    await syncWorkerMetrics();

    res.set("Content-Type", register.contentType);
    res.end(await register.metrics());
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : "Failed to collect metrics",
    });
  }
});

export default router;
