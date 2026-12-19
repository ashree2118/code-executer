import { ArrowRight, Terminal } from "lucide-react";

import { Button } from "@/components/ui/button";

const LINKS = [
  ["playground", "Playground"],
  ["how", "How it works"],
  ["numbers", "Results"],
  ["sandbox", "Sandbox"],
  ["live", "Live"],
] as const;

export function Nav() {
  return (
    <>
      <div className="bg-foreground px-4 py-2.5 text-center text-xs font-medium text-background sm:text-sm">
        Job queue · Docker sandbox · WebSocket push
        <a
          href="https://github.com/ashree2118/code-executer"
          className="ml-2 inline-flex items-center gap-1 underline-offset-4 hover:underline"
        >
          Read the source <ArrowRight className="h-3 w-3" />
        </a>
      </div>
      <header className="sticky top-0 z-20 border-b border-border bg-background/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-3.5 sm:px-10">
          <a href="#top" className="flex items-center gap-2 text-lg font-medium">
            <Terminal className="h-5 w-5 text-primary" />
            Code Executer
          </a>
          <nav className="hidden gap-7 text-sm text-foreground/80 md:flex">
            {LINKS.map(([id, label]) => (
              <a key={id} href={`#${id}`} className="hover:text-foreground">
                {label}
              </a>
            ))}
          </nav>
          <Button asChild size="sm">
            <a href="#playground">Try it</a>
          </Button>
        </div>
      </header>
    </>
  );
}
