import { ArrowDown } from "lucide-react";

import { StatusDot } from "@/components/landing/status-dot";
import type { LiveState } from "@/lib/use-live-metrics";

const STACK = ["Node.js", "TypeScript", "BullMQ", "Redis", "PostgreSQL", "Docker", "WebSockets", "Nginx", "k6"];

export function Hero({ live }: { live: LiveState }) {
  return (
    <section className="border-b border-border/60">
      <div className="mx-auto max-w-5xl px-4 py-16 sm:px-6 sm:py-24">
        <StatusDot state={live} />
        <h1 className="mt-4 max-w-3xl text-4xl font-semibold tracking-tight sm:text-5xl">
          A distributed code-execution engine, built from scratch.
        </h1>
        <p className="mt-5 max-w-2xl text-base text-muted-foreground sm:text-lg">
          Submit code in JavaScript, Python or Java. It goes through a queue,
          runs in a locked-down Docker sandbox on one of several workers, and
          the result is pushed back over a WebSocket. Everything below is
          measured, not claimed.
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-3">
          <a
            href="#playground"
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground hover:opacity-90"
          >
            Try the playground <ArrowDown className="h-4 w-4" />
          </a>
          <a
            href="#numbers"
            className="rounded-lg border border-border px-4 py-2.5 text-sm font-medium hover:bg-accent"
          >
            See the numbers
          </a>
        </div>
        <ul className="mt-10 flex flex-wrap gap-2">
          {STACK.map((item) => (
            <li
              key={item}
              className="rounded-md border border-border bg-card px-2.5 py-1 font-mono text-xs text-muted-foreground"
            >
              {item}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
