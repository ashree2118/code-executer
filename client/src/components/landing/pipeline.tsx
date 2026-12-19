import { Check, Circle } from "lucide-react";
import type { ReactNode } from "react";
import { useEffect, useState } from "react";

import { Section } from "@/components/landing/section";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { PIPELINE_STEPS } from "@/lib/showcase-data";
import { cn } from "@/lib/utils";

function Mono({ children }: { children: ReactNode }) {
  return (
    <pre className="overflow-x-auto rounded-lg bg-muted p-3 font-mono text-xs leading-relaxed text-foreground/80">
      {children}
    </pre>
  );
}

const MOCKS: Record<string, { grad: string; node: ReactNode }> = {
  submit: {
    grad: "grad-sky",
    node: (
      <Mono>{`POST /api/submit
{ "language": "python", "code": "print(6*7)" }

→ 200  { "submissionId": "982d8aa9…" }   // ~50 ms
  rate limit: Redis Lua sliding window
  row saved: status = pending`}</Mono>
    ),
  },
  queue: {
    grad: "grad-peach",
    node: (
      <div className="space-y-2">
        {[
          ["Attempt 1", "failed", "retry in 1 s"],
          ["Attempt 2", "failed", "retry in 2 s"],
          ["Attempt 3", "failed", "→ dead-letter queue"],
        ].map(([a, s, n]) => (
          <div key={a} className="flex items-center justify-between rounded-lg bg-muted px-3 py-2 text-xs">
            <span className="font-medium">{a}</span>
            <Badge variant="destructive">{s}</Badge>
            <span className="text-muted-foreground">{n}</span>
          </div>
        ))}
        <p className="text-xs text-muted-foreground">
          Exponential backoff, then the submission is marked failed and the
          client is notified.
        </p>
      </div>
    ),
  },
  worker: {
    grad: "grad-teal",
    node: (
      <ul className="space-y-2.5 text-sm">
        {[
          [true, "Claim row (SELECT … FOR UPDATE)"],
          [true, "Cache lookup (SHA-256 of language + code)"],
          [true, "Run in container"],
          [false, "Persist result, publish to Redis"],
        ].map(([done, label]) => (
          <li key={String(label)} className="flex items-center gap-2.5">
            {done ? (
              <Check className="h-4 w-4 text-emerald-600" />
            ) : (
              <Circle className="h-4 w-4 text-muted-foreground" />
            )}
            <span className={done ? "" : "text-muted-foreground"}>{label}</span>
          </li>
        ))}
      </ul>
    ),
  },
  sandbox: {
    grad: "grad-sky",
    node: (
      <Mono>{`HostConfig {
  Memory:      128 MB   MemorySwap: 128 MB
  NanoCpus:    0.5 CPU  PidsLimit:  128
  NetworkMode: "none"   CapDrop:    ["ALL"]
  User:        "runner" no-new-privileges
}
timeout: 5 s → container killed`}</Mono>
    ),
  },
  push: {
    grad: "grad-peach",
    node: (
      <Mono>{`worker  → PUBLISH result:982d8aa9
api-1   ← message  (no socket here, ignore)
api-2   ← message  (owns socket → send, close)
api-3   ← message  (no socket here, ignore)

ws: { "type": "result", "stdout": "42\\n" }`}</Mono>
    ),
  },
};

export function Pipeline() {
  const [active, setActive] = useState(0);

  useEffect(() => {
    const els = PIPELINE_STEPS.map((s) => document.getElementById(`step-${s.id}`));
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            const idx = PIPELINE_STEPS.findIndex((s) => `step-${s.id}` === e.target.id);
            if (idx >= 0) setActive(idx);
          }
        }
      },
      { rootMargin: "-35% 0px -55% 0px" }
    );
    els.forEach((el) => el && io.observe(el));
    return () => io.disconnect();
  }, []);

  return (
    <Section
      id="how"
      title="One submission, five hops."
      muted="The API answers immediately and the result arrives by push, so a slow run never blocks a request."
    >
      <div className="grid gap-8 lg:grid-cols-[13rem_minmax(0,1fr)]">
        <ol className="top-24 hidden h-fit space-y-1 lg:sticky lg:block">
          {PIPELINE_STEPS.map((s, i) => (
            <li key={s.id}>
              <a
                href={`#step-${s.id}`}
                className={cn(
                  "block border-l-2 px-3 py-1.5 text-sm transition-colors",
                  i === active
                    ? "border-primary bg-accent font-medium text-foreground"
                    : "border-border text-muted-foreground hover:text-foreground"
                )}
              >
                0{i + 1} &nbsp;{s.title}
              </a>
            </li>
          ))}
        </ol>

        <div className="space-y-10">
          {PIPELINE_STEPS.map((s, i) => {
            const mock = MOCKS[s.id];
            return (
              <article key={s.id} id={`step-${s.id}`} className="scroll-mt-24">
                <div className="flex flex-wrap items-center gap-3">
                  <h3 className="text-2xl font-normal tracking-tight">
                    {i + 1}. {s.title}
                  </h3>
                  <Badge variant="outline" className="bg-card">
                    {s.tech}
                  </Badge>
                </div>
                <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
                  {s.body}
                </p>
                <div className={cn("mt-5 rounded-2xl p-5 sm:p-8", mock.grad)}>
                  <Card className="mx-auto max-w-lg p-4 shadow-xl shadow-black/10">
                    {mock.node}
                  </Card>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </Section>
  );
}
