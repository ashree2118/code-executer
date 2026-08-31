import Router from "express";

import { createLogger } from "../lib/logger.js";
import { submissionsTotal } from "../metrics/prometheus.js";
import { submissionQueue } from "../queue/submission.queue.js";
import { failSubmissionAndNotify } from "../services/submission-failure.service.js";
import { createSubmission, getSubmission } from "../services/submission-service.js";

const router = Router();

router.post("/submit", async (req, res) => {
  const log = createLogger({
    correlationId: req.correlationId,
    userId: req.userId,
  });
  const { language, code } = req.body;
  const stdin = typeof req.body.stdin === "string" ? req.body.stdin : "";

  if (!code || !language) {
    log.warn({ status: "rejected" }, "submit request missing code or language");
    return res.status(400).send("Code and language are required");
  }

  let submissionId: string | undefined;

  try {
    submissionId = await createSubmission(language, code);

    try {
      await submissionQueue.add(
        "execute-submission",
        {
          submissionId,
          language,
          code,
          stdin,
          correlationId: req.correlationId,
          userId: req.userId,
        },
        {
          priority: req.headers["x-interactive"] === "true" ? 1 : 10,
          attempts: 3,
          backoff: {
            type: "exponential",
            delay: 1000,
          },
          removeOnComplete: 100,
          removeOnFail: 50,
        }
      );
    } catch (enqueueError) {
      const errorMessage =
        enqueueError instanceof Error
          ? enqueueError.message
          : "Failed to enqueue submission";

      if (submissionId) {
        await failSubmissionAndNotify({
          submissionId,
          correlationId: req.correlationId,
          userId: req.userId,
          stderr: errorMessage,
          message: "enqueue failed",
          log,
        }).catch((notifyError) => {
          log.error(
            {
              err: notifyError,
              submissionId,
              status: "failed",
            },
            "failed to mark submission failed after enqueue error"
          );
        });
      }

      throw enqueueError;
    }

    submissionsTotal.inc({ status: "queued" });

    log.info(
      {
        submissionId,
        status: "queued",
        language,
      },
      "submission enqueued"
    );

    return res.json({ submissionId, correlationId: req.correlationId });
  } catch (err: unknown) {
    log.error(
      {
        status: "failed",
        submissionId,
        err: err instanceof Error ? err : undefined,
        errorMessage:
          err instanceof Error ? err.message : "Internal Server Error",
      },
      "failed to submit submission"
    );
    return res.status(500).json({
      error: err instanceof Error ? err.message : "Internal Server Error",
    });
  }
});

router.get("/submission/:id", async (req, res) => {
  const log = createLogger({
    correlationId: req.correlationId,
    userId: req.userId,
    submissionId: req.params.id,
  });

  try {
    const submission = await getSubmission(req.params.id);
    if (!submission) {
      log.info({ status: "not_found" }, "submission lookup missed");
      return res.status(404).send("Submission not found");
    }

    log.info({ status: submission.status }, "submission fetched");
    return res.json(submission);
  } catch (error) {
    log.error(
      {
        status: "error",
        err: error instanceof Error ? error : undefined,
      },
      "submission lookup failed"
    );
    return res.status(500).send("Server Error");
  }
});

export default router;
