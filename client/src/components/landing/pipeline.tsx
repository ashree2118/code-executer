import type { ReactNode } from "react";
import { useEffect, useState } from "react";

import { Reveal } from "@/components/landing/reveal";
import { Section } from "@/components/landing/section";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { PIPELINE_STEPS, WORKER_LOG, WS_CAPTURE } from "@/lib/showcase-data";
import { cn } from "@/lib/utils";

function Mono({ children, caption }: { children: ReactNode; caption: string }) {
  return (
    <>
      <pre className="overflow-x-auto rounded-lg bg-muted p-3 font-mono text-xs leading-relaxed text-foreground/80">
        {children}
      </pre>
      <p className="mt-2 text-xs text-muted-foreground">{caption}</p>
    </>
  );
}

const MOCKS: Record<string, { grad: string; node: ReactNode }> = {
  submit: {
    grad: "grad-sky",
    node: (
      <Mono caption="Request and response shape, from the route handler.">{`POST /api/submit
{ "language": "python", "code": "print(6*7)" }

→ { "submissionId": "…", "correlationId": "…" }`}</Mono>
    ),
  },
  queue: {
    grad: "grad-peach",
    node: (
      <Mono caption="Job options as written in the code. Not yet exercised by a test.">{`submissionQueue.add(…, {
  attempts: 3,
  backoff: { type: "exponential", delay: 1000 },
  removeOnFail: 50,
})
// exhausted → failed-submissions queue`}</Mono>
    ),
  },
  worker: {
    grad: "grad-teal",
    node: (
      <Mono caption="A real worker log line from this stack, trimmed.">{WORKER_LOG}</Mono>
    ),
  },
  sandbox: {
    grad: "grad-sky",
    node: (
      <Mono caption="Container HostConfig as written in the code.">{`Memory:      128 MB   MemorySwap: 128 MB
NanoCpus:    0.5 CPU  PidsLimit:  128
NetworkMode: "none"   CapDrop:    ["ALL"]
User:        "runner" no-new-privileges
execution timeout: 5 s`}</Mono>
    ),
  },
  push: {
    grad: "grad-peach",
    node: (
      <Mono caption="Captured from a real run through the local stack.">{WS_CAPTURE}</Mono>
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
      muted="Each step says what is tested and what is only implemented so far."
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
              <Reveal key={s.id}>
              <article id={`step-${s.id}`} className="scroll-mt-24">
                <div className="flex flex-wrap items-center gap-3">
                  <h3 className="text-2xl font-normal tracking-tight">
                    {i + 1}. {s.title}
                  </h3>
                  <Badge variant="outline" className="bg-card">
                    {s.tech}
                  </Badge>
                  <Badge variant={s.evidence === "tested" ? "success" : "secondary"}>
                    {s.evidence === "tested" ? "Tested" : "In code, not tested"}
                  </Badge>
                </div>
                <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
                  {s.body}
                </p>
                <p className="mt-1 font-mono text-xs text-muted-foreground">{s.source}</p>
                <div className={cn("mt-5 rounded-2xl p-5 sm:p-8", mock.grad)}>
                  <Card className="lift mx-auto max-w-lg p-4 shadow-xl shadow-black/10">
                    {mock.node}
                  </Card>
                </div>
              </article>
              </Reveal>
            );
          })}
        </div>
      </div>
    </Section>
  );
}
