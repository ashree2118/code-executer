import { Section } from "@/components/landing/section";
import { EndToEnd } from "@/components/landing/watch/end-to-end";
import { Replicas } from "@/components/landing/watch/replicas";
import { Scenarios } from "@/components/landing/watch/scenarios";
import type { ReactNode } from "react";

function Diagram({
  n,
  title,
  intro,
  children,
}: {
  n: number;
  title: string;
  intro: string;
  children: ReactNode;
}) {
  return (
    <div className="border-t border-border pt-10 first:border-t-0 first:pt-0">
      <h3 className="text-2xl font-normal tracking-tight">
        <span className="mr-2 text-muted-foreground">{n} ·</span>
        {title}
      </h3>
      <p className="mb-6 mt-2 max-w-2xl text-sm text-muted-foreground">{intro}</p>
      {children}
    </div>
  );
}

export function WatchSection() {
  return (
    <Section
      id="watch"
      title="Watch it work."
      muted="Three diagrams of how a submission really executes. Click any step, press play, or break things on purpose. Each one mirrors the code and names the file."
    >
      <div className="space-y-14">
        <Diagram
          n={1}
          title="From click to result"
          intro="One submission, nine steps, across the browser, API, Redis, a worker, Docker and Postgres."
        >
          <EndToEnd />
        </Diagram>
        <Diagram
          n={2}
          title="Break it on purpose"
          intro="The same pipeline under six conditions. The status strip shows what the database row says at each step."
        >
          <Scenarios />
        </Diagram>
        <Diagram
          n={3}
          title="Which replica pushes the result?"
          intro="Three API replicas, one WebSocket. Pick where the socket lands, then play."
        >
          <Replicas />
        </Diagram>
      </div>
    </Section>
  );
}
