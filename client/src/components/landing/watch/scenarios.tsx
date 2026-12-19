import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Controls } from "@/components/landing/watch/controls";
import { StepViewer } from "@/components/landing/watch/step-viewer";
import { useStepper } from "@/hooks/use-stepper";
import { SCENARIOS, type Scenario } from "@/lib/watch-data";
import { cn } from "@/lib/utils";
import { useState } from "react";

const STATUSES = ["pending", "running", "done", "failed"] as const;

function StatusStrip({ current }: { current?: string }) {
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <span className="text-xs text-muted-foreground">Submission status</span>
      {STATUSES.map((st) => (
        <Badge
          key={st}
          variant={
            current === st
              ? st === "failed"
                ? "destructive"
                : st === "done"
                  ? "success"
                  : "default"
              : "outline"
          }
          className={cn(
            "transition-all duration-500",
            current === st ? "scale-110" : "opacity-50"
          )}
        >
          {st}
        </Badge>
      ))}
    </div>
  );
}

function Player({ scenario }: { scenario: Scenario }) {
  const s = useStepper(scenario.steps.length, 2300);
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          <span className="font-mono text-foreground">{scenario.tagline}</span>
        </p>
        <Controls
          playing={s.playing}
          index={s.index}
          total={scenario.steps.length}
          onToggle={s.toggle}
          onStep={s.step}
          onReset={s.reset}
        />
      </div>
      <StepViewer
        steps={scenario.steps}
        index={s.index}
        onSelect={s.select}
        header={<StatusStrip current={scenario.steps[s.index].status} />}
      />
    </div>
  );
}

export function Scenarios() {
  const [id, setId] = useState(SCENARIOS[0].id);
  const scenario = SCENARIOS.find((x) => x.id === id) ?? SCENARIOS[0];
  return (
    <div className="space-y-5">
      <Tabs value={id} onValueChange={setId}>
        <TabsList className="h-auto w-full flex-wrap justify-start gap-1">
          {SCENARIOS.map((sc) => (
            <TabsTrigger key={sc.id} value={sc.id}>
              {sc.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      <Player key={scenario.id} scenario={scenario} />
    </div>
  );
}
