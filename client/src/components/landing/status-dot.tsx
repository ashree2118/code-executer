import type { LiveState } from "@/lib/use-live-metrics";
import { cn } from "@/lib/utils";

export function StatusDot({ state }: { state: LiveState }) {
  const live = state.status === "live";
  const label =
    state.status === "live"
      ? "Live backend"
      : state.status === "connecting"
        ? "Connecting…"
        : "Demo mode · backend offline";
  return (
    <span className="inline-flex items-center gap-2 text-xs font-medium text-muted-foreground">
      <span className="relative flex h-2 w-2">
        {live && (
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500/60" />
        )}
        <span
          className={cn(
            "relative inline-flex h-2 w-2 rounded-full",
            live ? "bg-emerald-500" : "bg-amber-500"
          )}
        />
      </span>
      {label}
    </span>
  );
}
