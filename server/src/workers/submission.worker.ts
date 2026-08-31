import { performance } from "node:perf_hooks";
import { Worker } from "bullmq";
import { redisConnection } from "../lib/redis.js";
import { config } from "../config.js";
import { createLogger, logger } from "../lib/logger.js";
import { evaluateSubmission } from "../services/execution-service.js";
import {
  lookupExecutionResult,
  persistExecutionResult,
} from "../services/execution-cache.service.js";
import { cacheService } from "../services/cache.service.js";
import { publishSubmissionResult } from "../services/submission-result.publisher.js";
import { failedQueue } from "../queue/failed.queue.js";
import {
  failSubmissionAndNotify,
  notifySubmissionFailure,
} from "../services/submission-failure.service.js";
import {
  claimSubmissionForProcessing,
  completeSubmission,
  getSubmission,
  transitionSubmissionStatus,
} from "../services/submission-service.js";
import type { Language } from "../language-config.js";
import type { SubmissionJobData } from "../types/submission-job.js";
import { Verdict } from "../types/execution.js";
import { recordWorkerMetrics } from "../metrics/worker-metrics-bridge.js";
import { registerGracefulShutdown } from "../lib/shutdown.js";
import { shutdownWorkerResources } from "../shutdown/worker-shutdown.js";

function joinExecutionOutput(results: Array<{ stdout: string; stderr: string }>): {
  stdout: string;
  stderr: string;
} {
  return {
    stdout: results.map((result) => result.stdout).join("\n"),
    stderr: results.map((result) => result.stderr).join("\n"),
  };
}

function createJobLogger(job: { id?: string; data: SubmissionJobData }) {
  return createLogger({
    correlationId: job.data.correlationId ?? "missing-correlation-id",
    userId: job.data.userId ?? "anonymous",
    submissionId: job.data.submissionId,
    jobId: job.id,
  });
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

const submissionWorker = new Worker<SubmissionJobData>(
  "submission-queue",
  async (job) => {
    const startedAt = performance.now();
    const log = createJobLogger(job);
    let status = "processing";

    log.info({ status }, "worker job started");

    try {
      const { submissionId, language, code, stdin = "" } = job.data;

      const submission = await getSubmission(submissionId);
      if (!submission) {
        status = "not_found";
        const errorMessage = `Submission ${submissionId} not found`;

        log.error({ status }, "submission not found for worker job");

        await notifySubmissionFailure({
          submissionId,
          correlationId: job.data.correlationId,
          userId: job.data.userId,
          stderr: errorMessage,
          log,
        }).catch((notifyError) => {
          log.error(
            { err: notifyError, status: "failed" },
            "failed to notify client about missing submission"
          );
        });

        return { submissionId, failed: true, error: errorMessage };
      }

      cacheService.generateHash(language, code, stdin);

      const cached = await lookupExecutionResult(language, code, stdin);

      if (cached) {
        const updated = await transitionSubmissionStatus({
          submissionId,
          expectedStatus: "pending",
          nextStatus: "done",
          stdout: cached.result.stdout,
          stderr: cached.result.stderr,
          message: `cache hit (${cached.source})`,
        });

        if (!updated) {
          status = "skipped";
          log.info(
            { status, reason: "already_processed", cached: true },
            "submission already processed, skipping cache hit"
          );
          return { submissionId, skipped: true };
        }

        status = "done";
        await publishSubmissionResult(
          {
            submissionId,
            status: "done",
            stdout: cached.result.stdout,
            stderr: cached.result.stderr,
            cached: true,
            source: cached.source,
          },
          log
        );

        log.info(
          {
            status,
            cached: true,
            source: cached.source,
          },
          "submission completed from cache"
        );

        return {
          submissionId,
          cached: true,
          source: cached.source,
        };
      }

      const claimed = await claimSubmissionForProcessing(submissionId);
      if (!claimed) {
        status = "skipped";
        log.info(
          { status, reason: "already_claimed" },
          "submission already claimed, skipping"
        );
        return { submissionId, skipped: true };
      }

      status = "running";
      log.info({ status }, "submission claimed for execution");

      const evaluation = await evaluateSubmission({
        language: language as Language,
        code,
        stdin,
        testCases: submission.test_cases ?? [],
      });

      const output = joinExecutionOutput(evaluation.results);
      const primaryResult = evaluation.results[0];

      if (evaluation.verdict !== Verdict.Accepted) {
        const failed = await completeSubmission(
          submissionId,
          "failed",
          output.stdout,
          output.stderr,
          `execution failed with verdict ${evaluation.verdict}`
        );

        if (!failed) {
          status = "skipped";
          log.info(
            { status, reason: "no_longer_running_after_failure" },
            "submission no longer running after failure"
          );
          return { submissionId, skipped: true };
        }

        status = "failed";
        await publishSubmissionResult(
          {
            submissionId,
            status: "failed",
            stdout: output.stdout,
            stderr: output.stderr,
            verdict: evaluation.verdict,
          },
          log
        );

        log.warn(
          {
            status,
            verdict: evaluation.verdict,
          },
          "submission execution failed"
        );

        return evaluation;
      }

      if (primaryResult) {
        await persistExecutionResult({
          language,
          code,
          stdin,
          stdout: primaryResult.stdout,
          stderr: primaryResult.stderr,
          verdict: evaluation.verdict,
          executionTime: primaryResult.executionTime,
          exitCode: primaryResult.exitCode,
        });
      }

      const completed = await completeSubmission(
        submissionId,
        "done",
        output.stdout,
        output.stderr,
        "execution completed"
      );

      if (!completed) {
        status = "skipped";
        log.info(
          { status, reason: "no_longer_running_after_success" },
          "submission no longer running after success"
        );
        return { submissionId, skipped: true };
      }

      status = "done";
      await publishSubmissionResult(
        {
          submissionId,
          status: "done",
          stdout: output.stdout,
          stderr: output.stderr,
          verdict: evaluation.verdict,
        },
        log
      );

      log.info({ status }, "submission execution completed");

      return evaluation;
    } catch (error: unknown) {
      status = "failed";
      const errorMessage = getErrorMessage(error);

      log.error(
        {
          err: error instanceof Error ? error : undefined,
          status,
          errorMessage,
        },
        "worker job failed"
      );

      await failSubmissionAndNotify({
        submissionId: job.data.submissionId,
        correlationId: job.data.correlationId,
        userId: job.data.userId,
        stderr: errorMessage,
        message: "execution error",
        log,
      }).catch((notifyError) => {
        log.error(
          {
            err: notifyError,
            status: "failed",
          },
          "failed to persist and notify submission failure"
        );
      });

      return {
        submissionId: job.data.submissionId,
        failed: true,
        error: errorMessage,
      };
    } finally {
      const durationMs = Number((performance.now() - startedAt).toFixed(2));
      log.info({ status, durationMs }, "worker job finished");

      const metricStatus =
        status === "done" || status === "failed" || status === "skipped"
          ? status
          : status === "not_found"
            ? "failed"
            : null;

      if (metricStatus) {
        try {
          await recordWorkerMetrics(metricStatus, durationMs);
        } catch (metricsError) {
          log.error(
            { err: metricsError, status },
            "failed to record worker metrics"
          );
        }
      }
    }
  },
  {
    connection: redisConnection,
    concurrency: config.workerConcurrency,
  }
);

submissionWorker.on("failed", async (job, err) => {
  if (!job || job.attemptsMade < (job.opts.attempts || 3)) {
    return;
  }

  const log = createJobLogger(job);

  try {
    await failedQueue.add("exhausted-submission", {
      jobId: job.id,
      data: job.data,
      failedReason: err.message,
    });

    await failSubmissionAndNotify({
      submissionId: job.data.submissionId,
      correlationId: job.data.correlationId,
      userId: job.data.userId,
      stderr: err.message,
      message: "job exhausted retries",
      log,
    });
  } catch (error) {
    log.error(
      {
        err: error,
        status: "failed",
        errorMessage: err.message,
        attemptsMade: job.attemptsMade,
      },
      "failed while handling exhausted submission job"
    );
  }
});

submissionWorker.on("error", (error) => {
  logger.error({ err: error }, "submission worker error");
});

registerGracefulShutdown("worker", async () => {
  await shutdownWorkerResources(submissionWorker);
});

logger.info("worker started");
