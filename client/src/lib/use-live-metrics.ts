import { useEffect, useState } from "react";

import { apiUrl } from "@/lib/config";

export type RuntimeMetrics = {
  instance?: string;
  workerConcurrency: number;
  queue: {
    waiting: number;
    active: number;
    completed: number;
    failed: number;
    depth: number;
    activeWorkers: number;
  };
  redis: { usedMemoryBytes: number; connectedClients: number };
  pool: { total: number; idle: number; waiting: number; max: number };
  worker: {
    submissionsTotal: Record<string, number>;
    executionDurationMs?: { count?: number; avg?: number; p95?: number };
  };
};

export type LiveState =
  | { status: "connecting" }
  | { status: "offline" }
  | { status: "live"; metrics: RuntimeMetrics; updatedAt: number };

export function useLiveMetrics(intervalMs = 3000): LiveState {
  const [state, setState] = useState<LiveState>({ status: "connecting" });

  useEffect(() => {
    let cancelled = false;

    async function poll() {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 4000);
        const response = await fetch(apiUrl("/api/metrics/runtime"), {
          signal: controller.signal,
        });
        clearTimeout(timer);
        if (!response.ok) throw new Error(String(response.status));
        const metrics = (await response.json()) as RuntimeMetrics;
        if (!cancelled) {
          setState({ status: "live", metrics, updatedAt: Date.now() });
        }
      } catch {
        if (!cancelled) setState({ status: "offline" });
      }
    }

    void poll();
    const id = setInterval(poll, intervalMs);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [intervalMs]);

  return state;
}
