import type { ReactNode } from "react";

import { Card } from "@/components/ui/card";
import type { WatchStep } from "@/lib/watch-data";
import { cn } from "@/lib/utils";

/** Numbered step list on the left, detail for the selected step on the right. */
export function StepViewer({
  steps,
  index,
  onSelect,
  header,
}: {
  steps: WatchStep[];
  index: number;
  onSelect: (i: number) => void;
  header?: ReactNode;
}) {
  const step = steps[index];
  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[15rem_minmax(0,1fr)]">
      <ol className="flex flex-wrap gap-2 lg:flex-col lg:gap-1">
        {steps.map((s, i) => (
          <li key={s.title} className="lg:w-full">
            <button
              type="button"
              onClick={() => onSelect(i)}
              aria-current={i === index ? "step" : undefined}
              className={cn(
                "flex w-full items-center gap-2.5 rounded-lg border px-3 py-2 text-left text-sm transition-colors lg:rounded-none lg:border-0 lg:border-l-2 lg:py-1.5",
                i === index
                  ? "border-primary bg-accent font-medium text-foreground"
                  : i < index
                    ? "border-border bg-card text-foreground/80 hover:bg-accent/50 lg:bg-transparent"
                    : "border-border bg-card text-muted-foreground hover:text-foreground lg:bg-transparent"
              )}
            >
              <span className="font-mono text-xs tabular-nums text-muted-foreground">
                {i + 1}
              </span>
              <span className="truncate">{s.title}</span>
            </button>
          </li>
        ))}
      </ol>

      <Card className="min-w-0 p-5 sm:p-6">
        {header}
        <p className="font-mono text-xs text-muted-foreground">{step.file}</p>
        <h4 className="mt-1 text-xl font-normal tracking-tight">{step.title}</h4>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
          {step.body}
        </p>
        {step.code && (
          <pre className="mt-4 max-w-full overflow-x-auto whitespace-pre-wrap break-words rounded-lg bg-muted p-3 font-mono text-xs leading-relaxed text-foreground/80 sm:whitespace-pre sm:break-normal">
            {step.code}
          </pre>
        )}
      </Card>
    </div>
  );
}
