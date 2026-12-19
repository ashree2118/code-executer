import { Section } from "@/components/landing/section";
import { FEATURES } from "@/lib/showcase-data";
import type { LiveState } from "@/lib/use-live-metrics";

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 font-mono text-2xl font-semibold">{value}</p>
    </div>
  );
}

export function LiveStrip({ live }: { live: LiveState }) {
  const m = live.status === "live" ? live.metrics : null;
  const done = m?.worker.submissionsTotal.done ?? 0;
  return (
    <Section
      id="live"
      eyebrow="Live system"
      title={m ? "What the backend is doing right now" : "Live metrics appear here"}
      intro={
        m
          ? "Polled from /api/metrics/runtime every 3 seconds."
          : "The backend is offline, so there is nothing to poll. When it is up, these tiles show the real queue, workers and replica serving your request."
      }
    >
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Tile label="Queue depth" value={m ? String(m.queue.depth) : "—"} />
        <Tile label="Active jobs" value={m ? String(m.queue.active) : "—"} />
        <Tile label="Runs completed" value={m ? String(done) : "—"} />
        <Tile
          label="DB pool in use"
          value={m ? `${m.pool.total - m.pool.idle}/${m.pool.max}` : "—"}
        />
        <Tile
          label="Redis memory"
          value={m ? `${(m.redis.usedMemoryBytes / 1024 / 1024).toFixed(1)} MB` : "—"}
        />
        <Tile label="Served by" value={m?.instance ?? "—"} />
      </div>
      <ul className="mt-10 grid gap-x-8 gap-y-2 sm:grid-cols-2">
        {FEATURES.map((f) => (
          <li key={f} className="flex gap-2 text-sm text-muted-foreground">
            <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-primary" />
            {f}
          </li>
        ))}
      </ul>
    </Section>
  );
}
