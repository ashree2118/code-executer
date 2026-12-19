import { ArrowRight } from "lucide-react";

import { Controls } from "@/components/landing/watch/controls";
import { StepViewer } from "@/components/landing/watch/step-viewer";
import { useStepper } from "@/hooks/use-stepper";
import { END_TO_END, NODES } from "@/lib/watch-data";
import { cn } from "@/lib/utils";

export function EndToEnd() {
  const s = useStepper(END_TO_END.length);
  const step = END_TO_END[s.index];

  return (
    <div className="space-y-5">
      <Controls
        playing={s.playing}
        index={s.index}
        total={END_TO_END.length}
        onToggle={s.toggle}
        onStep={s.step}
        onReset={s.reset}
      />

      <div className="rounded-2xl border border-border bg-card p-4 sm:p-5">
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {NODES.map((n) => {
            const active = n.id === step.from || n.id === step.to;
            return (
              <li
                key={n.id}
                className={cn(
                  "rounded-lg border px-2 py-2.5 text-center text-xs font-medium transition-all duration-500 sm:text-sm",
                  active
                    ? "scale-[1.04] border-primary bg-primary text-primary-foreground shadow-md"
                    : "border-border bg-muted/60 text-muted-foreground"
                )}
              >
                {n.label}
              </li>
            );
          })}
        </ul>
        <div
          key={s.index}
          className="rise mt-4 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-center font-mono text-xs sm:text-sm"
          style={{ animationDuration: "0.5s" }}
        >
          <span className="font-semibold">
            {NODES.find((n) => n.id === step.from)?.label}
          </span>
          <ArrowRight className="h-4 w-4 text-primary" />
          <span className="font-semibold">
            {NODES.find((n) => n.id === step.to)?.label}
          </span>
          <span className="text-muted-foreground">· {step.hop}</span>
        </div>
      </div>

      <StepViewer steps={END_TO_END} index={s.index} onSelect={s.select} />
    </div>
  );
}
