import { useCallback, useState } from "react";

import { CodeWorkspace, type RunState } from "@/components/code-workspace";
import { Footer } from "@/components/landing/footer";
import { Reveal } from "@/components/landing/reveal";
import { cn } from "@/lib/utils";
import { Hero } from "@/components/landing/hero";
import { LiveStrip } from "@/components/landing/live-strip";
import { Nav } from "@/components/landing/nav";
import { Numbers } from "@/components/landing/numbers";
import { Pipeline } from "@/components/landing/pipeline";
import { Sandbox } from "@/components/landing/sandbox";
import { WatchSection } from "@/components/landing/watch/watch-section";
import { StackStrip } from "@/components/landing/stack-strip";
import { useLiveMetrics } from "@/lib/use-live-metrics";

function App() {
  const live = useLiveMetrics();
  const [stage, setStage] = useState(-1);

  const handleRunState = useCallback((state: RunState, status: string | null) => {
    if (state === "idle") setStage(-1);
    else if (state === "done" || state === "failed") setStage(2);
    else setStage(status === "Executing" ? 1 : 0);
  }, []);

  return (
    <div id="top" className="min-h-svh overflow-x-clip bg-background">
      <Nav />
      <div className="mx-auto max-w-6xl border-x border-border">
        <Hero live={live} />

        <section id="playground" className="scroll-mt-16 px-3 pb-3 sm:px-6 sm:pb-6">
          <Reveal>
          <div className="grad-hero rounded-2xl px-3 py-8 sm:px-8 sm:py-12">
            <p className="mb-6 text-center text-base font-medium text-foreground sm:text-lg">
              Write code. The pipeline does the rest.
            </p>
            <CodeWorkspace embedded onRunState={handleRunState} />
            <ol className="mt-6 flex flex-wrap justify-center gap-2 text-xs">
              {["You submit code", "Workers run it in a sandbox", "Result is pushed back"].map(
                (t, i) => (
                  <li
                    key={t}
                    className={cn(
                      "rounded-full px-3 py-1.5 transition-all duration-500",
                      i <= stage
                        ? "scale-105 bg-primary text-primary-foreground shadow-md"
                        : "bg-background/70 text-foreground"
                    )}
                  >
                    {t}
                  </li>
                )
              )}
            </ol>
          </div>
          </Reveal>
        </section>

        <StackStrip />
        <Pipeline />
        <WatchSection />
        <Numbers />
        <Sandbox />
        <LiveStrip live={live} />
      </div>
      <Footer />
    </div>
  );
}

export default App;
