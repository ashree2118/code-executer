import { Section } from "@/components/landing/section";
import { INDEX_BENCH, LOAD_TEST } from "@/lib/showcase-data";

function BarPair({
  label,
  before,
  after,
  unit,
  lowerIsBetter,
}: {
  label: string;
  before: number;
  after: number;
  unit: string;
  lowerIsBetter: boolean;
}) {
  const max = Math.max(before, after);
  const improved = lowerIsBetter ? after < before : after > before;
  const delta = Math.round(((after - before) / before) * 100);
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between text-sm">
        <span className="font-medium">{label}</span>
        <span className={improved ? "text-emerald-600 dark:text-emerald-400" : ""}>
          {delta > 0 ? "+" : ""}
          {delta}%
        </span>
      </div>
      {[
        { name: "Before", value: before, tone: "bg-muted-foreground/40" },
        { name: "After", value: after, tone: "bg-primary" },
      ].map((bar) => (
        <div key={bar.name} className="flex items-center gap-3">
          <span className="w-11 text-xs text-muted-foreground">{bar.name}</span>
          <div className="h-3 flex-1 overflow-hidden rounded bg-muted">
            <div
              className={`h-full rounded ${bar.tone}`}
              style={{ width: `${(bar.value / max) * 100}%` }}
            />
          </div>
          <span className="w-16 text-right font-mono text-xs">
            {bar.value}
            {unit}
          </span>
        </div>
      ))}
    </div>
  );
}

export function Numbers() {
  const idxFactor = Math.round(INDEX_BENCH.before.ms / INDEX_BENCH.after.ms);
  return (
    <Section
      id="numbers"
      eyebrow="Measured results"
      title="Find the bottleneck, fix it, re-measure"
      intro="Recorded from this project's own load test and EXPLAIN ANALYZE runs on a local Docker Compose stack. Not synthetic marketing numbers."
    >
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-border bg-card p-5">
          <h3 className="font-semibold">Load test: worker concurrency 1 → 2</h3>
          <p className="mt-1 text-xs text-muted-foreground">{LOAD_TEST.setup}</p>
          <div className="mt-5 space-y-5">
            {LOAD_TEST.rows.map((row) => (
              <BarPair key={row.label} {...row} />
            ))}
          </div>
          <p className="mt-5 text-sm text-muted-foreground">{LOAD_TEST.finding}</p>
        </div>

        <div className="rounded-xl border border-border bg-card p-5">
          <h3 className="font-semibold">Database index: {idxFactor}× faster</h3>
          <p className="mt-1 text-xs text-muted-foreground">{INDEX_BENCH.query}</p>
          <div className="mt-5 space-y-4">
            {[
              { ...INDEX_BENCH.before, name: "No index" },
              { ...INDEX_BENCH.after, name: "Composite index" },
            ].map((row) => (
              <div key={row.name}>
                <div className="flex items-baseline justify-between">
                  <span className="text-sm font-medium">{row.name}</span>
                  <span className="font-mono text-2xl font-semibold">
                    {row.ms}
                    <span className="text-sm text-muted-foreground"> ms</span>
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">{row.plan}</p>
              </div>
            ))}
          </div>
          <p className="mt-5 text-sm text-muted-foreground">
            Read from Postgres query plans. A sequential scan plus sort became a
            single index scan with no sort step.
          </p>
        </div>
      </div>
    </Section>
  );
}
