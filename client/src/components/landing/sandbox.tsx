import { Check } from "lucide-react";

import { Section } from "@/components/landing/section";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { SANDBOX_LIMITS, SANDBOX_TESTS } from "@/lib/showcase-data";

export function Sandbox() {
  return (
    <Section
      id="sandbox"
      title="Hostile code is the expected input."
      muted="Every run is a throwaway container. These are the limits, and what happened when they were attacked on the local stack."
    >
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[0.85fr_1.15fr]">
        <Card className="lift p-6">
          <h3 className="text-lg font-medium">Per-run limits</h3>
          <ul className="mt-4 space-y-2.5">
            {SANDBOX_LIMITS.map((limit) => (
              <li key={limit} className="flex items-center gap-2.5 text-sm">
                <Check className="h-4 w-4 shrink-0 text-emerald-600" />
                {limit}
              </li>
            ))}
          </ul>
        </Card>
        <Card className="lift p-6">
          <h3 className="text-lg font-medium">Attacks the project ran on itself</h3>
          <ul className="mt-4 divide-y divide-border">
            {SANDBOX_TESTS.map((t) => (
              <li key={t.name} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 py-3">
                <div className="min-w-0">
                  <p className="font-mono text-sm">{t.name}</p>
                  <p className="text-xs text-muted-foreground">{t.detail}</p>
                </div>
                <Badge variant="success">{t.result}</Badge>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </Section>
  );
}
