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
  getSubmission,
  markFailed,
  updateSubmissionStatus,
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
      //console.log("1. Job received");
      const { submissionId, language, code, stdin = "" } = job.data;

      //console.log("2. Job data extracted");
      const submission = await getSubmission(submissionId);
      //console.log("3. Submission fetched");

      if (!submission) {
        throw new Error(`Submission ${submissionId} not found`);
      }

      cacheService.generateHash(language, code, stdin);
      //console.log("4. Cache key generated");

      const cached = await lookupExecutionResult(language, code, stdin);

      if (cached) {
        //console.log( `Cache hit (${cached.source}) for submission ${submissionId}`);

        await updateSubmissionStatus(
          submissionId,
          "done",
          cached.result.stdout,
          cached.result.stderr
        );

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

      //console.log("9. Marking running");
      await updateSubmissionStatus(submissionId, "running");
      //console.log("10. Calling evaluateSubmission");

      try {
        const evaluation = await evaluateSubmission({
          language: language as Language,
          code,
          stdin,
          testCases: submission.test_cases ?? [],
        });
        //console.log("11. Docker finished");

        const output = joinExecutionOutput(evaluation.results);
        const primaryResult = evaluation.results[0];

        if (evaluation.verdict !== Verdict.Accepted) {
          await markFailed(submissionId, output.stdout, output.stderr);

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

        //console.log("12. Updating submission");
        await updateSubmissionStatus(
          submissionId,
          "done",
          output.stdout,
          output.stderr
        );

        await publishSubmissionResult({
          submissionId,
          status: "done",
          stdout: output.stdout,
          stderr: output.stderr,
          verdict: evaluation.verdict,
        });

        //console.log("13. Worker finished");

        return evaluation;
      } catch (error: any) {
        await markFailed(submissionId, "", error.message);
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
  //console.error(
  //  `Job ${job?.id} completely failed execution:`,
  //  err.message
  //);

  if (job && job.attemptsMade >= (job.opts.attempts || 3)) {
    const submissionId = job.data.submissionId;

    await failedQueue.add("exhausted-submission", {
      jobId: job.id,
      data: job.data,
      failedReason: err.message,
    });

    await publishSubmissionResult({
      submissionId,
      status: "failed",
      stdout: "",
      stderr: err.message,
    });

    //console.log(`Job ${job.id} routed to Dead Letter Queue.`);
  }
});

console.log("Worker started");
