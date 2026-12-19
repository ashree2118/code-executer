import { ArrowRight, Code2 } from "lucide-react";

import { StatusDot } from "@/components/landing/status-dot";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { LiveState } from "@/lib/use-live-metrics";

export function Hero({ live }: { live: LiveState }) {
  return (
    <section className="px-5 py-16 text-center sm:px-10 sm:py-24">
      <div className="mx-auto flex max-w-3xl flex-col items-center">
        <Badge variant="outline" className="rise gap-2 bg-card py-1.5">
          <StatusDot state={live} />
        </Badge>
        <h1 style={{ animationDelay: "90ms" }} className="rise mt-6 text-balance text-4xl font-light leading-[1.08] tracking-tight sm:text-6xl">
          Run untrusted code.
          <br />
          Safely, at scale.
        </h1>
        <p style={{ animationDelay: "200ms" }} className="rise mt-6 max-w-xl text-base text-muted-foreground sm:text-lg">
          A code-execution service built on a job queue, Docker sandboxes and WebSocket push. This page separates what has been tested, with the numbers, from what is only implemented so far.
        </p>
        <div style={{ animationDelay: "310ms" }} className="rise mt-8 flex flex-wrap items-center justify-center gap-3">
          <Button asChild size="lg">
            <a href="#playground">
              Try the playground <ArrowRight />
            </a>
          </Button>
          <Button asChild size="lg" variant="outline" className="bg-card">
            <a href="https://github.com/ashree2118/code-executer">
              <Code2 /> View code
            </a>
          </Button>
        </div>
        <p style={{ animationDelay: "420ms" }} className="rise mt-8 text-sm text-muted-foreground">
          Load test, 100 virtual users: 0% failed HTTP requests. Indexed query: 12.06 ms to 0.12 ms.
        </p>
      </div>
    </section>
  );
}
