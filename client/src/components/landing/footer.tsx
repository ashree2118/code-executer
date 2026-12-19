import { ArrowUp, Terminal } from "lucide-react";

import { Button } from "@/components/ui/button";

const REPO = "https://github.com/ashree2118/code-executer";

const COLUMNS = [
  {
    title: "Explore",
    links: [
      ["#playground", "Playground"],
      ["#how", "How it works"],
      ["#watch", "Watch it work"],
      ["#numbers", "Results"],
      ["#sandbox", "Sandbox"],
      ["#live", "Live system"],
    ],
  },
  {
    title: "Project",
    links: [
      [REPO, "Source code"],
      [`${REPO}/blob/master/ARCHITECTURE.md`, "Architecture notes"],
      [`${REPO}/tree/master/server/load-tests`, "Load-test scripts"],
    ],
  },
  {
    title: "Built with",
    links: [
      ["https://bullmq.io", "BullMQ"],
      ["https://redis.io", "Redis"],
      ["https://www.postgresql.org", "PostgreSQL"],
      ["https://www.docker.com", "Docker"],
    ],
  },
] as const;

export function Footer() {
  return (
    <footer className="border-t border-border bg-card/60">
      <div className="mx-auto grid max-w-6xl grid-cols-2 gap-x-6 gap-y-10 px-5 py-12 sm:px-10 md:grid-cols-[1.4fr_repeat(3,1fr)]">
        <div className="col-span-2 max-w-xs md:col-span-1">
          <a href="#top" className="flex items-center gap-2 text-lg font-medium">
            <Terminal className="h-5 w-5 text-primary" />
            Code Executer
          </a>
          <p className="mt-3 text-sm text-muted-foreground">
            Run code in Docker sandboxes behind a job queue.
          </p>
          <Button
            asChild
            variant="outline"
            size="sm"
            className="mt-5 bg-card"
          >
            <a href="#top">
              <ArrowUp /> Back to top
            </a>
          </Button>
        </div>

        {COLUMNS.map((col) => (
          <nav key={col.title} aria-label={col.title}>
            <h3 className="text-sm font-medium">{col.title}</h3>
            <ul className="mt-3 space-y-2">
              {col.links.map(([href, label]) => {
                const external = href.startsWith("http");
                return (
                  <li key={label}>
                    <a
                      href={href}
                      {...(external
                        ? { target: "_blank", rel: "noreferrer noopener" }
                        : {})}
                      className="text-sm text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline"
                    >
                      {label}
                    </a>
                  </li>
                );
              })}
            </ul>
          </nav>
        ))}
      </div>

      <div className="border-t border-border">
        <p className="mx-auto max-w-6xl px-5 py-5 text-xs leading-relaxed text-muted-foreground sm:px-10">
          Benchmarks were recorded on a local Docker Compose stack.
        </p>
      </div>
    </footer>
  );
}
