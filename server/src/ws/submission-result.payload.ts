import type { SubmissionResultMessage } from "../types/submission-result.js";

export function buildSubmissionResultPayload(message: SubmissionResultMessage) {
  return {
    type: "result" as const,
    submissionId: message.submissionId,
    status: message.status,
    stdout: message.stdout,
    stderr: message.stderr,
    ...(message.verdict !== undefined ? { verdict: message.verdict } : {}),
    ...(message.cached !== undefined ? { cached: message.cached } : {}),
    ...(message.source !== undefined ? { source: message.source } : {}),
  };
}
