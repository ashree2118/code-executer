import { ArrowRight, Menu, Terminal, X } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";

const LINKS = [
  ["playground", "Playground"],
  ["how", "How it works"],
  ["watch", "Watch it work"],
  ["numbers", "Results"],
  ["sandbox", "Sandbox"],
  ["live", "Live"],
] as const;

export function Nav() {
  const [open, setOpen] = useState(false);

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
      <header className="sticky top-0 z-30 border-b border-border bg-background/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-3 sm:px-10">
          <a href="#top" className="flex items-center gap-2 text-lg font-medium">
            <Terminal className="h-5 w-5 text-primary" />
            Code Executer
          </a>
          <nav className="hidden gap-5 text-sm lg:gap-7 text-foreground/80 md:flex">
            {LINKS.map(([id, label]) => (
              <a
                key={id}
                href={`#${id}`}
                className="relative py-1 after:absolute after:inset-x-0 after:-bottom-0.5 after:h-px after:origin-left after:scale-x-0 after:bg-primary after:transition-transform after:duration-300 hover:text-foreground hover:after:scale-x-100"
              >
                {label}
              </a>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <Button asChild size="sm">
              <a href="#playground">Try it</a>
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-9 w-9 md:hidden"
              aria-label={open ? "Close menu" : "Open menu"}
              aria-expanded={open}
              aria-controls="mobile-menu"
              onClick={() => setOpen((v) => !v)}
            >
              {open ? <X /> : <Menu />}
            </Button>
          </div>
        </div>
        <div
          id="mobile-menu"
          className={`grid overflow-hidden border-border transition-[grid-template-rows] duration-300 md:hidden ${
            open ? "grid-rows-[1fr] border-t" : "grid-rows-[0fr]"
          }`}
        >
          <ul className="min-h-0 overflow-hidden">
            {LINKS.map(([id, label]) => (
              <li key={id}>
                <a
                  href={`#${id}`}
                  onClick={() => setOpen(false)}
                  tabIndex={open ? 0 : -1}
                  className="block px-5 py-3 text-sm hover:bg-accent"
                >
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </div>
      </header>
    </>
  );
}
