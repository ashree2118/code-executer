import { Loader2, Play, RotateCcw, Terminal } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { runCode } from "@/lib/api";
import { DEFAULT_CODE, LANGUAGES } from "@/lib/languages";
import type { Language, RunResult, SubmissionStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

export type RunState = "idle" | "running" | "done" | "failed";

const STATUS_LABELS: Record<SubmissionStatus, string> = {
  pending: "Queued",
  running: "Executing",
  done: "Completed",
  failed: "Failed",
};

export function CodeWorkspace({
  embedded = false,
  onRunState,
}: {
  embedded?: boolean;
  onRunState?: (state: RunState, status: string | null) => void;
}) {
  const [language, setLanguage] = useState<Language>("javascript");
  const [code, setCode] = useState(DEFAULT_CODE.javascript);
  const [stdin, setStdin] = useState("");
  const [stdout, setStdout] = useState("");
  const [stderr, setStderr] = useState("");
  const [runState, setRunState] = useState<RunState>("idle");
  const [executionStatus, setExecutionStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cached, setCached] = useState(false);

  useEffect(() => {
    onRunState?.(runState, executionStatus);
  }, [runState, executionStatus, onRunState]);

  const statusBadge = useMemo(() => {
    switch (runState) {
      case "running":
        return <Badge variant="secondary">Running</Badge>;
      case "done":
        return <Badge variant="success">Success</Badge>;
      case "failed":
        return <Badge variant="destructive">Failed</Badge>;
      default:
        return <Badge variant="outline">Ready</Badge>;
    }
  }, [runState]);

  function handleLanguageChange(nextLanguage: Language) {
    setLanguage(nextLanguage);
    setCode(DEFAULT_CODE[nextLanguage]);
    setStdout("");
    setStderr("");
    setError(null);
    setRunState("idle");
    setCached(false);
    setExecutionStatus(null);
  }

  function handleReset() {
    setCode(DEFAULT_CODE[language]);
    setStdin("");
    setStdout("");
    setStderr("");
    setError(null);
    setRunState("idle");
    setCached(false);
    setExecutionStatus(null);
  }

  async function handleRun() {
    setRunState("running");
    setStdout("");
    setStderr("");
    setError(null);
    setCached(false);
    setExecutionStatus("Submitting...");

    try {
      const result: RunResult = await runCode(
        { language, code, stdin },
        {
          onStatus: (status) => {
            setExecutionStatus(STATUS_LABELS[status]);
          },
        }
      );
      setStdout(result.stdout);
      setStderr(result.stderr);
      setCached(Boolean(result.cached));
      setRunState(result.status === "done" ? "done" : "failed");
    } catch (err) {
      setRunState("failed");
      setError(err instanceof Error ? err.message : "Something went wrong");
    }
  }

  return (
    <div className={cn("mx-auto flex w-full max-w-7xl flex-col gap-4 sm:gap-6", !embedded && "p-4 sm:p-6")}>
      {!embedded && (
        <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Terminal className="h-6 w-6 text-primary" />
            <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
              Playground
            </h2>
          </div>
          <p className="text-sm text-muted-foreground sm:text-base">
            Write code, run it in an isolated container, and see the output in
            real time.
          </p>
        </div>
        <div className="flex items-center gap-2">{statusBadge}</div>
      </header>
      )}

      <div className="grid flex-1 gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)] lg:gap-6">
        <Card className="flex min-h-[28rem] flex-col">
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 space-y-0 pb-4">
            <div>
              <CardTitle>Editor</CardTitle>
              <CardDescription>
                Choose a language and write your solution.
              </CardDescription>
            </div>
            <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
              <div className="w-full sm:w-44">
                <Label htmlFor="language" className="sr-only">
                  Language
                </Label>
                <Select
                  value={language}
                  onValueChange={(value) => handleLanguageChange(value as Language)}
                >
                  <SelectTrigger id="language">
                    <SelectValue placeholder="Language" />
                  </SelectTrigger>
                  <SelectContent>
                    {LANGUAGES.map((item) => (
                      <SelectItem key={item.value} value={item.value}>
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  onClick={handleReset}
                  disabled={runState === "running"}
                >
                  <RotateCcw />
                  Reset
                </Button>
                <Button onClick={handleRun} disabled={runState === "running"}>
                  {runState === "running" ? <Loader2 className="animate-spin" /> : <Play />}
                  Run
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col gap-4">
            <div className="flex flex-1 flex-col gap-2">
              <Label htmlFor="code">Source code</Label>
              <Textarea
                id="code"
                value={code}
                onChange={(event) => setCode(event.target.value)}
                spellCheck={false}
                className="min-h-[18rem] flex-1 resize-y font-mono text-[13px] leading-6"
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="stdin">Standard input</Label>
              <Textarea
                id="stdin"
                value={stdin}
                onChange={(event) => setStdin(event.target.value)}
                placeholder="Optional input for your program"
                className="min-h-20 font-mono text-[13px]"
              />
            </div>
          </CardContent>
        </Card>

        <Card className="flex min-h-[28rem] flex-col">
          <CardHeader>
            <CardTitle>Output</CardTitle>
            <CardDescription>
              {executionStatus
                ? `Status: ${executionStatus}`
                : "Results stream back over WebSocket when execution finishes."}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col gap-3">
            {cached ? (
              <Badge variant="secondary" className="w-fit">
                Served from cache
              </Badge>
            ) : null}

            {error ? (
              <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {error}
              </div>
            ) : null}

            <Tabs defaultValue="stdout" className="flex flex-1 flex-col">
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="stdout">stdout</TabsTrigger>
                <TabsTrigger value="stderr">stderr</TabsTrigger>
              </TabsList>
              <TabsContent value="stdout" className="flex-1">
                <OutputPane
                  value={stdout}
                  placeholder={
                    runState === "running"
                      ? "Running your code..."
                      : "Program output will appear here."
                  }
                  running={runState === "running"}
                />
              </TabsContent>
              <TabsContent value="stderr" className="flex-1">
                <OutputPane
                  value={stderr}
                  placeholder="Errors and runtime messages appear here."
                  running={runState === "running"}
                  tone="error"
                />
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function OutputPane({
  value,
  placeholder,
  running,
  tone = "default",
}: {
  value: string;
  placeholder: string;
  running: boolean;
  tone?: "default" | "error";
}) {
  return (
    <div
      className={cn(
        "relative min-h-[18rem] rounded-lg border bg-muted/30 p-4 font-mono text-[13px] leading-6",
        tone === "error" && "border-destructive/20"
      )}
    >
      {running ? (
        <div className="absolute right-4 top-4 text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
        </div>
      ) : null}
      <pre className="whitespace-pre-wrap break-words">
        {value || (
          <span className="text-muted-foreground">{placeholder}</span>
        )}
      </pre>
    </div>
  );
}
