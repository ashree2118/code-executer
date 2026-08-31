import type {
  RunResult,
  SubmitResponse,
  Submission,
  SubmissionStatus,
  WebSocketMessage,
} from "@/lib/types";

function createCorrelationId(): string {
  return crypto.randomUUID();
}

function getWsUrl(submissionId: string): string {
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${protocol}//${window.location.host}/ws/${submissionId}`;
}

export async function submitCode(input: {
  language: string;
  code: string;
  stdin: string;
}): Promise<SubmitResponse> {
  const correlationId = createCorrelationId();

  const response = await fetch("/api/submit", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Correlation-Id": correlationId,
      "X-Interactive": "true",
    },
    body: JSON.stringify(input),
  });

  if (!response.ok) {
    const message = await response.text();
    throw new Error(message || `Submit failed (${response.status})`);
  }

  return (await response.json()) as SubmitResponse;
}

export async function getSubmission(id: string): Promise<Submission> {
  const response = await fetch(`/api/submission/${id}`, {
    headers: {
      "X-Correlation-Id": createCorrelationId(),
    },
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch submission (${response.status})`);
  }

  return (await response.json()) as Submission;
}

function waitForWebSocketResult(
  submissionId: string,
  timeoutMs = 60_000
): Promise<RunResult> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(getWsUrl(submissionId));
    let settled = false;

    const finish = (handler: () => void) => {
      if (settled) {
        return;
      }
      settled = true;
      clearTimeout(timer);
      if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
        ws.close();
      }
      handler();
    };

    const timer = window.setTimeout(() => {
      finish(() => reject(new Error("WebSocket timed out")));
    }, timeoutMs);

    ws.onmessage = (event) => {
      try {
        const message = JSON.parse(String(event.data)) as WebSocketMessage;

        if (message.type === "result") {
          finish(() =>
            resolve({
              status: message.status,
              stdout: message.stdout,
              stderr: message.stderr,
              cached: message.cached,
            })
          );
        }
      } catch {
        finish(() => reject(new Error("Invalid WebSocket message")));
      }
    };

    ws.onerror = () => {
      finish(() => reject(new Error("WebSocket connection failed")));
    };
  });
}

async function pollForResult(
  submissionId: string,
  onStatus?: (status: SubmissionStatus) => void,
  timeoutMs = 60_000
): Promise<RunResult> {
  const startedAt = Date.now();

  while (Date.now() - startedAt < timeoutMs) {
    const submission = await getSubmission(submissionId);
    onStatus?.(submission.status);

    if (submission.status === "done" || submission.status === "failed") {
      return {
        status: submission.status,
        stdout: submission.stdout ?? "",
        stderr: submission.stderr ?? "",
      };
    }

    await new Promise((resolve) => setTimeout(resolve, 500));
  }

  throw new Error("Execution timed out waiting for the worker");
}

export async function runCode(
  input: {
    language: string;
    code: string;
    stdin: string;
  },
  options?: {
    onStatus?: (status: SubmissionStatus) => void;
  }
): Promise<RunResult> {
  const { submissionId } = await submitCode(input);
  options?.onStatus?.("pending");

  const pollPromise = pollForResult(submissionId, options?.onStatus);
  const wsPromise = waitForWebSocketResult(submissionId).catch(() => pollPromise);

  return Promise.race([pollPromise, wsPromise]);
}
