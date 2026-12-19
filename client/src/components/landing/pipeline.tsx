import { useEffect, useState } from "react";

import { Section } from "@/components/landing/section";
import { PIPELINE_STEPS } from "@/lib/showcase-data";
import { cn } from "@/lib/utils";

export function Pipeline() {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    const id = setInterval(
      () => setActive((i) => (i + 1) % PIPELINE_STEPS.length),
      2600
    );
    return () => clearInterval(id);
  }, [paused]);

  const step = PIPELINE_STEPS[active];

  return (
    <Section
      id="how"
      eyebrow="How it works"
      title="One submission, five hops"
      intro="Click a step to pause on it. The request never waits on execution: the API answers immediately and the result arrives later by push."
    >
      <ol className="grid gap-2 sm:grid-cols-5">
        {PIPELINE_STEPS.map((s, i) => (
          <li key={s.id}>
            <button
              type="button"
              onClick={() => {
                setActive(i);
                setPaused(true);
              }}
              className={cn(
                "w-full rounded-lg border p-3 text-left transition-colors",
                i === active
                  ? "border-primary bg-accent"
                  : "border-border bg-card hover:bg-accent/50"
              )}
            >
              <span className="font-mono text-xs text-muted-foreground">
                0{i + 1}
              </span>
              <span className="mt-1 block text-sm font-semibold">{s.title}</span>
              <span className="mt-0.5 block text-xs text-muted-foreground">
                {s.tech}
              </span>
            </button>
          </li>
        ))}
      </ol>
      <div className="mt-3 h-1 overflow-hidden rounded-full bg-border">
        <div
          className="h-full rounded-full bg-primary transition-all duration-500"
          style={{ width: `${((active + 1) / PIPELINE_STEPS.length) * 100}%` }}
        />
      </div>
      <p className="mt-5 min-h-16 max-w-3xl text-sm leading-relaxed sm:text-base">
        <span className="font-semibold">{step.title}. </span>
        {step.body}
      </p>
    </Section>
  );
}
