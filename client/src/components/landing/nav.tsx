import { Terminal } from "lucide-react";

const LINKS = [
  ["playground", "Playground"],
  ["how", "How it works"],
  ["numbers", "Results"],
  ["sandbox", "Sandbox"],
  ["live", "Live"],
] as const;

export function Nav() {
  return (
    <header className="sticky top-0 z-20 border-b border-border/60 bg-background/80 backdrop-blur">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3 sm:px-6">
        <a href="#top" className="flex items-center gap-2 font-semibold">
          <Terminal className="h-5 w-5 text-primary" />
          Code Executer
        </a>
        <nav className="hidden gap-5 text-sm text-muted-foreground sm:flex">
          {LINKS.map(([id, label]) => (
            <a key={id} href={`#${id}`} className="hover:text-foreground">
              {label}
            </a>
          ))}
        </nav>
      </div>
    </header>
  );
}
