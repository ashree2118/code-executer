import { Section } from "@/components/landing/section";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { FEATURES } from "@/lib/showcase-data";
import type { LiveState } from "@/lib/use-live-metrics";

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <Card className="lift p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 font-mono text-2xl font-light">{value}</p>
    </Card>
  );
}

export function LiveStrip({ live }: { live: LiveState }) {
  const m = live.status === "live" ? live.metrics : null;
  const done = m?.worker.submissionsTotal.done ?? 0;
  return (
    <Section
      id="live"
      title={m ? "What the backend is doing right now." : "Live metrics appear here."}
      muted={
        m
          ? "Polled from /api/metrics/runtime every 3 seconds."
          : "The backend is offline, so there is nothing to poll. When it's up, these tiles show the real queue, workers and the replica serving you."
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
      <h3 className="mt-14 text-lg font-medium">What is implemented, and how much of it is verified</h3>
      <ul className="mt-4 grid gap-x-10 sm:grid-cols-2">
        {FEATURES.map((f) => (
          <li key={f.text} className="group flex items-start justify-between gap-3 border-t border-border py-3 text-sm">
            <div className="min-w-0">
              <p>{f.text}</p>
              <p className="font-mono text-xs text-muted-foreground">{f.source}</p>
            </div>
            <Badge variant={f.evidence === "tested" ? "success" : "secondary"} className="shrink-0">
              {f.evidence === "tested" ? "Tested" : "In code"}
            </Badge>
          </li>
        ))}
      </ul>
    </Section>
  );
}
