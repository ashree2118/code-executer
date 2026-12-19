const STACK = ["Node.js", "TypeScript", "BullMQ", "Redis", "PostgreSQL", "Docker", "WebSockets", "Nginx", "k6", "Prometheus"];

export function StackStrip() {
  return (
    <div className="flex flex-col gap-4 border-t border-border px-5 py-7 sm:flex-row sm:items-center sm:gap-10 sm:px-10">
      <p className="shrink-0 text-sm text-muted-foreground">
        Built with, and
        <br className="hidden sm:block" /> load-tested on
      </p>
      <ul className="flex flex-wrap gap-x-8 gap-y-2">
        {STACK.map((s) => (
          <li key={s} className="text-lg font-medium tracking-tight text-foreground/80">
            {s}
          </li>
        ))}
      </ul>
    </div>
  );
}
