import { CodeWorkspace } from "@/components/code-workspace";
import { Hero } from "@/components/landing/hero";
import { LiveStrip } from "@/components/landing/live-strip";
import { Nav } from "@/components/landing/nav";
import { Numbers } from "@/components/landing/numbers";
import { Pipeline } from "@/components/landing/pipeline";
import { Sandbox } from "@/components/landing/sandbox";
import { StackStrip } from "@/components/landing/stack-strip";
import { useLiveMetrics } from "@/lib/use-live-metrics";

function App() {
  const live = useLiveMetrics();

  return (
    <div id="top" className="page-bg min-h-svh sm:p-3.5">
      <div className="mx-auto max-w-6xl overflow-hidden bg-background sm:rounded-2xl">
        <Nav />
        <Hero live={live} />

        <section id="playground" className="scroll-mt-16 px-3 pb-3 sm:px-6 sm:pb-6">
          <div className="grad-hero rounded-2xl px-3 py-8 sm:px-8 sm:py-12">
            <p className="mb-6 text-center text-base font-medium text-foreground sm:text-lg">
              Write code. The pipeline does the rest.
            </p>
            <CodeWorkspace embedded />
            <ol className="mt-6 flex flex-wrap justify-center gap-2 text-xs text-foreground">
              {["You submit code", "Workers run it in a sandbox", "Result is pushed back"].map(
                (t) => (
                  <li key={t} className="rounded-full bg-background/70 px-3 py-1.5">
                    {t}
                  </li>
                )
              )}
            </ol>
          </div>
        </section>

        <StackStrip />
        <Pipeline />
        <Numbers />
        <Sandbox />
        <LiveStrip live={live} />
        <footer className="border-t border-border px-5 py-6 text-xs text-muted-foreground sm:px-10">
          Results marked “recorded” come from this project's own benchmarks on a
          local Docker Compose stack. Live tiles read the running backend.
        </footer>
      </div>
    </div>
  );
}

export default App;
