import { Controls } from "@/components/landing/watch/controls";
import { StepViewer } from "@/components/landing/watch/step-viewer";
import { Button } from "@/components/ui/button";
import { useStepper } from "@/hooks/use-stepper";
import { REPLICA_STEPS } from "@/lib/watch-data";
import { cn } from "@/lib/utils";
import { useState } from "react";

const REPLICAS = ["api-1", "api-2", "api-3"];

function replicaState(step: number, isOwner: boolean): { text: string; tone: string } {
  if (step === 0) return isOwner ? { text: "holds the socket", tone: "primary" } : { text: "idle", tone: "idle" };
  if (step === 1) return isOwner ? { text: "holds the socket", tone: "primary" } : { text: "idle", tone: "idle" };
  if (step === 2) return { text: "received message", tone: "active" };
  if (step === 3) return isOwner ? { text: "owns it: true", tone: "primary" } : { text: "owns it: false", tone: "idle" };
  return isOwner ? { text: "sent result, closed socket", tone: "done" } : { text: "ignored (no-op)", tone: "idle" };
}

export function Replicas() {
  const [owner, setOwner] = useState(1);
  const s = useStepper(REPLICA_STEPS.length, 2300);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-muted-foreground">Socket lands on</span>
          {REPLICAS.map((r, i) => (
            <Button
              key={r}
              size="sm"
              variant={owner === i ? "default" : "outline"}
              className={owner === i ? "" : "bg-card"}
              onClick={() => {
                setOwner(i);
                s.reset();
              }}
            >
              {r}
            </Button>
          ))}
        </div>
        <Controls
          playing={s.playing}
          index={s.index}
          total={REPLICA_STEPS.length}
          onToggle={s.toggle}
          onStep={s.step}
          onReset={s.reset}
        />
      </div>

      <div className="rounded-2xl border border-border bg-card p-4 sm:p-5">
        <div
          className={cn(
            "mx-auto mb-4 w-fit rounded-lg border px-4 py-2 text-center text-xs font-medium transition-all duration-500 sm:text-sm",
            s.index === 1
              ? "scale-105 border-primary bg-primary text-primary-foreground shadow-md"
              : "border-border bg-muted/60 text-muted-foreground"
          )}
        >
          Redis channel · {s.index >= 1 ? "message published" : "waiting for a result"}
        </div>
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {REPLICAS.map((r, i) => {
            const st = replicaState(s.index, i === owner);
            return (
              <li
                key={r}
                className={cn(
                  "rounded-lg border p-3 text-center transition-all duration-500",
                  st.tone === "primary" && "border-primary bg-accent",
                  st.tone === "active" && "border-primary/60 bg-card",
                  st.tone === "done" && "border-emerald-600 bg-emerald-500/10",
                  st.tone === "idle" && "border-border bg-muted/50 text-muted-foreground"
                )}
              >
                <p className="font-mono text-sm font-medium">{r}</p>
                <p className="mt-1 text-xs">{st.text}</p>
              </li>
            );
          })}
        </ul>
      </div>

      <StepViewer steps={REPLICA_STEPS} index={s.index} onSelect={s.select} />
    </div>
  );
}
