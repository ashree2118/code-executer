import { Pause, Play, RotateCcw, StepForward } from "lucide-react";

import { Button } from "@/components/ui/button";

export function Controls({
  playing,
  index,
  total,
  onToggle,
  onStep,
  onReset,
}: {
  playing: boolean;
  index: number;
  total: number;
  onToggle: () => void;
  onStep: () => void;
  onReset: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button size="sm" onClick={onToggle}>
        {playing ? <Pause /> : <Play />}
        {playing ? "Pause" : "Play"}
      </Button>
      <Button
        size="sm"
        variant="outline"
        className="bg-card"
        onClick={onStep}
        disabled={index >= total - 1}
      >
        <StepForward /> Step
      </Button>
      <Button size="sm" variant="outline" className="bg-card" onClick={onReset}>
        <RotateCcw /> Reset
      </Button>
      <span className="ml-1 text-xs text-muted-foreground" aria-live="polite">
        Step {index + 1} of {total}
      </span>
    </div>
  );
}
