import { CodeWorkspace } from "@/components/code-workspace";
import { Hero } from "@/components/landing/hero";
import { LiveStrip } from "@/components/landing/live-strip";
import { Nav } from "@/components/landing/nav";
import { Numbers } from "@/components/landing/numbers";
import { Pipeline } from "@/components/landing/pipeline";
import { Sandbox } from "@/components/landing/sandbox";
import { useLiveMetrics } from "@/lib/use-live-metrics";

function App() {
  const live = useLiveMetrics();

  return (
    <div id="top">
      <Nav />
      <Hero live={live} />
      <section id="playground" className="scroll-mt-4 border-b border-border/60">
        <CodeWorkspace />
      </section>
      <Pipeline />
      <Numbers />
      <Sandbox />
      <LiveStrip live={live} />
      <footer className="mx-auto max-w-5xl px-4 py-8 text-xs text-muted-foreground sm:px-6">
        Results labelled “recorded” come from this project's own benchmarks on a
        local Docker Compose stack. Live tiles read the running backend.
      </footer>
    </div>
  );
}

export default App;
