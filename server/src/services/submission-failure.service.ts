import type { Logger } from "pino";

import { createLogger } from "../lib/logger.js";
import { markSubmissionFailed } from "./submission-service.js";
import { publishSubmissionResult } from "./submission-result.publisher.js";

export type NotifySubmissionFailureInput = {
  submissionId: string;
  correlationId?: string;
  userId?: string;
  stdout?: string;
  stderr: string;
  verdict?: string;
  log?: Logger;
};

export type FailSubmissionInput = NotifySubmissionFailureInput & {
  message: string;
};

function resolveLogger(input: NotifySubmissionFailureInput): Logger {
  return (
    input.log ??
    createLogger({
      correlationId: input.correlationId ?? "missing-correlation-id",
      userId: input.userId ?? "anonymous",
      submissionId: input.submissionId,
    })
  );
}

export async function notifySubmissionFailure(
  input: NotifySubmissionFailureInput
): Promise<void> {
  const log = resolveLogger(input);

  try {
    await publishSubmissionResult(
      {
        submissionId: input.submissionId,
        status: "failed",
        stdout: input.stdout ?? "",
        stderr: input.stderr,
        ...(input.verdict !== undefined ? { verdict: input.verdict } : {}),
      },
      log
    );
  } catch (error) {
    log.error(
      {
        err: error,
        status: "failed",
      },
      "failed to publish submission failure to client"
    );
    throw error;
  }
}

export async function failSubmissionAndNotify(
  input: FailSubmissionInput
): Promise<boolean> {
  const log = resolveLogger(input);
  let markedFailed = false;

  try {
    const updated = await markSubmissionFailed(
      input.submissionId,
      input.stdout ?? "",
      input.stderr,
      input.message
    );
    markedFailed = updated !== null;

    if (!markedFailed) {
      log.warn(
        { status: "failed", reason: "already_terminal" },
        "submission already in terminal state"
      );
    }
  } catch (error) {
    log.error(
      {
        err: error,
        status: "failed",
      },
      "database error marking submission failed"
    );
    throw error;
  }

  await notifySubmissionFailure(input);

  log.warn(
    {
      status: "failed",
      verdict: input.verdict,
      markedFailed,
    },
    "submission failed and client notified"
  );

  return markedFailed;
}
