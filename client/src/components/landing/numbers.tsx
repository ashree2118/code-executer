import { CountUp } from "@/components/landing/count-up";
import { Section } from "@/components/landing/section";
import { useInView } from "@/hooks/use-in-view";
import { Card } from "@/components/ui/card";
import { CACHE_BENCH, INDEX_BENCH, LOAD_TEST } from "@/lib/showcase-data";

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
  const { ref, inView } = useInView<HTMLDivElement>(0.3);
  const max = Math.max(before, after);
  const improved = lowerIsBetter ? after < before : after > before;
  const delta = Math.round(((after - before) / before) * 100);
  return (
    <div ref={ref} className="space-y-1.5">
      <div className="flex items-baseline justify-between text-sm">
        <span className="font-medium">{label}</span>
        <span className={improved ? "font-medium text-emerald-700" : ""}>
          {delta > 0 ? "+" : ""}
          {delta}%
        </span>
      </div>
      {[
        { name: "Before", value: before, tone: "bg-foreground/25" },
        { name: "After", value: after, tone: "bg-primary" },
      ].map((bar) => (
        <div key={bar.name} className="flex items-center gap-3">
          <span className="w-11 text-xs text-muted-foreground">{bar.name}</span>
          <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-muted">
            <div
              className={`bar-fill h-full rounded-full ${bar.tone}`}
              style={{
                width: `${(bar.value / max) * 100}%`,
                transform: inView ? "scaleX(1)" : "scaleX(0)",
                transitionDelay: bar.name === "After" ? "250ms" : "0ms",
              }}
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
      title="Find the bottleneck, fix it, re-measure."
      muted="Recorded from this project's own runs on a local Docker Compose stack. Not a hosted environment."
    >
      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="lift p-6">
          <h3 className="text-lg font-medium">Worker concurrency 1 → 2</h3>
          <p className="mt-1 text-xs text-muted-foreground">{LOAD_TEST.setup}</p>
          <div className="mt-6 space-y-5">
            {LOAD_TEST.rows.map((row) => (
              <BarPair key={row.label} {...row} />
            ))}
          </div>
          <p className="mt-6 text-sm text-muted-foreground">{LOAD_TEST.finding}</p>
        </Card>

        <Card className="lift p-6">
          <h3 className="text-lg font-medium">Composite index: {idxFactor}× faster</h3>
          <p className="mt-1 text-xs text-muted-foreground">{INDEX_BENCH.query}</p>
          <div className="mt-6 space-y-5">
            {[
              { ...INDEX_BENCH.before, name: "No index" },
              { ...INDEX_BENCH.after, name: "(user_id, created_at DESC)" },
            ].map((row) => (
              <div key={row.name}>
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-sm font-medium">{row.name}</span>
                  <span className="font-mono text-3xl font-light">
                    <CountUp value={row.ms} decimals={row.ms < 1 ? 3 : 2} />
                    <span className="text-sm text-muted-foreground"> ms</span>
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">{row.plan}</p>
              </div>
            ))}
          </div>
          <p className="mt-6 text-sm text-muted-foreground">
            Read from Postgres query plans: a sequential scan plus sort became a
            single index scan.
          </p>
        </Card>
      </div>

      <Card className="lift mt-5 p-6">
        <h3 className="text-lg font-medium">Result cache: submit latency, uncached vs cached</h3>
        <p className="mt-1 text-xs text-muted-foreground">{CACHE_BENCH.setup}</p>
        <div className="mt-6 grid gap-5 sm:grid-cols-3">
          {CACHE_BENCH.rows.map((r) => (
            <div key={r.label}>
              <p className="text-sm font-medium">{r.label}</p>
              <p className="mt-2 font-mono text-sm text-muted-foreground">
                {r.uncached.toFixed(1)} ms <span className="text-xs">uncached</span>
              </p>
              <p className="font-mono text-2xl font-light">
                <CountUp value={r.cached} decimals={1} /> ms <span className="text-xs text-muted-foreground">cached</span>
              </p>
            </div>
          ))}
        </div>
        <p className="mt-6 text-sm text-muted-foreground">{CACHE_BENCH.note}</p>
      </Card>
    </Section>
  );
}
