import { performance } from "node:perf_hooks";
import { Worker } from "bullmq";
import { redisConnection } from "../lib/redis.js";
import { evaluateSubmission } from "../services/execution-service.js";
import {
  lookupExecutionResult,
  persistExecutionResult,
} from "../services/execution-cache.service.js";
import { cacheService } from "../services/cache.service.js";
import { publishSubmissionResult } from "../services/submission-result.publisher.js";
import { failedQueue } from "../queue/failed.queue.js";
import {
  claimSubmissionForProcessing,
  completeSubmission,
  getSubmission,
  markSubmissionFailed,
  transitionSubmissionStatus,
} from "../services/submission-service.js";
import type { Language } from "../language-config.js";
import { Verdict } from "../types/execution.js";

type SubmissionJobData = {
  submissionId: string;
  language: string;
  code: string;
  stdin?: string;
};

function joinExecutionOutput(results: Array<{ stdout: string; stderr: string }>): {
  stdout: string;
  stderr: string;
} {
  return {
    stdout: results.map((result) => result.stdout).join("\n"),
    stderr: results.map((result) => result.stderr).join("\n"),
  };
}

const worker = new Worker<SubmissionJobData>(
  "submission-queue",
  async (job) => {
    const startedAt = performance.now();

    try {
      const { submissionId, language, code, stdin = "" } = job.data;

      const submission = await getSubmission(submissionId);
      if (!submission) {
        throw new Error(`Submission ${submissionId} not found`);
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
          console.log(`Submission ${submissionId} already processed, skipping cache hit`);
          return { submissionId, skipped: true };
        }

        await publishSubmissionResult({
          submissionId,
          status: "done",
          stdout: cached.result.stdout,
          stderr: cached.result.stderr,
          cached: true,
          source: cached.source,
        });

        return {
          submissionId,
          cached: true,
          source: cached.source,
        };
      }

      const claimed = await claimSubmissionForProcessing(submissionId);
      if (!claimed) {
        console.log(`Submission ${submissionId} already claimed, skipping`);
        return { submissionId, skipped: true };
      }

      try {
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
            console.log(`Submission ${submissionId} no longer running after failure`);
            return { submissionId, skipped: true };
          }

          await publishSubmissionResult({
            submissionId,
            status: "failed",
            stdout: output.stdout,
            stderr: output.stderr,
            verdict: evaluation.verdict,
          });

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
          console.log(`Submission ${submissionId} no longer running after success`);
          return { submissionId, skipped: true };
        }

        await publishSubmissionResult({
          submissionId,
          status: "done",
          stdout: output.stdout,
          stderr: output.stderr,
          verdict: evaluation.verdict,
        });

        return evaluation;
      } catch (error: any) {
        await markSubmissionFailed(
          submissionId,
          "",
          error.message,
          "execution error"
        );
        throw error;
      }
    } finally {
      const duration = performance.now() - startedAt;
      console.log(`Worker job took ${duration.toFixed(2)} ms`);
    }
  },
  {
    connection: redisConnection,
  }
);

worker.on("failed", async (job, err) => {
  if (job && job.attemptsMade >= (job.opts.attempts || 3)) {
    const submissionId = job.data.submissionId;

    await failedQueue.add("exhausted-submission", {
      jobId: job.id,
      data: job.data,
      failedReason: err.message,
    });

    await markSubmissionFailed(
      submissionId,
      "",
      err.message,
      "job exhausted retries"
    );

    await publishSubmissionResult({
      submissionId,
      status: "failed",
      stdout: "",
      stderr: err.message,
    });
  }
});

console.log("Worker started");
