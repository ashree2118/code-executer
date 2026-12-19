import { Check, ShieldAlert } from "lucide-react";

import { Section } from "@/components/landing/section";
import { SANDBOX_LIMITS, SANDBOX_TESTS } from "@/lib/showcase-data";

export function Sandbox() {
  return (
    <Section
      id="sandbox"
      eyebrow="Isolation"
      title="Hostile code is the expected input"
      intro="Every run is a throwaway container. These are the limits, and what happened when the project actually attacked itself."
    >
      <div className="grid gap-6 lg:grid-cols-[0.8fr_1.2fr]">
        <ul className="space-y-2 rounded-xl border border-border bg-card p-5">
          {SANDBOX_LIMITS.map((limit) => (
            <li key={limit} className="flex items-center gap-2 text-sm">
              <Check className="h-4 w-4 shrink-0 text-emerald-600" />
              {limit}
            </li>
          ))}
        </ul>
        <div className="space-y-3">
          {SANDBOX_TESTS.map((t) => (
            <div
              key={t.name}
              className="flex items-start gap-3 rounded-xl border border-border bg-card p-4"
            >
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              <div className="min-w-0">
                <p className="font-mono text-sm">{t.name}</p>
                <p className="text-sm font-semibold">{t.result}</p>
                <p className="text-xs text-muted-foreground">{t.detail}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </Section>
  );
}
