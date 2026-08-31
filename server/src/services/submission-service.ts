import type { PoolClient } from "pg";

import { pool } from "../db/pool.js";

export type SubmissionStatus = "pending" | "running" | "done" | "failed";

export type SubmissionRow = {
  id: string;
  language: string;
  code: string;
  status: SubmissionStatus;
  stdout: string | null;
  stderr: string | null;
  test_cases: unknown;
  user_id: number | null;
  created_at: Date;
};

type TransitionSubmissionInput = {
  submissionId: string;
  expectedStatus: SubmissionStatus;
  nextStatus: SubmissionStatus;
  stdout?: string | null;
  stderr?: string | null;
  message?: string | null;
};

export class SubmissionNotFoundError extends Error {
  constructor(submissionId: string) {
    super(`Submission ${submissionId} not found`);
    this.name = "SubmissionNotFoundError";
  }
}

export async function getSubmission(id: string) {
  const result = await pool.query(
    `
    SELECT *
    FROM submissions
    WHERE id = $1
    `,
    [id]
  );

  return result.rows[0];
}

export async function createSubmission(language: string, code: string) {
  const result = await pool.query(
    `
    INSERT INTO submissions
    (language, code, status)
    VALUES ($1, $2, 'pending')
    RETURNING id
    `,
    [language, code]
  );
  return result.rows[0].id;
}

/**
 * Atomically lock a submission row, verify its status, update it, and log the transition.
 * Returns null when another worker already moved the submission out of expectedStatus.
 */
export async function transitionSubmissionStatus(
  input: TransitionSubmissionInput
): Promise<SubmissionRow | null> {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const locked = await client.query<SubmissionRow>(
      `
      SELECT
        id,
        language,
        code,
        status,
        stdout,
        stderr,
        test_cases,
        user_id,
        created_at
      FROM submissions
      WHERE id = $1
      FOR UPDATE
      `,
      [input.submissionId]
    );

    const submission = locked.rows[0];
    if (!submission) {
      await client.query("ROLLBACK");
      throw new SubmissionNotFoundError(input.submissionId);
    }

    if (submission.status !== input.expectedStatus) {
      await client.query("ROLLBACK");
      return null;
    }

    const updated = await client.query<SubmissionRow>(
      `
      UPDATE submissions
      SET
        status = $1,
        stdout = COALESCE($2, stdout),
        stderr = COALESCE($3, stderr)
      WHERE id = $4
      RETURNING
        id,
        language,
        code,
        status,
        stdout,
        stderr,
        test_cases,
        user_id,
        created_at
      `,
      [
        input.nextStatus,
        input.stdout ?? null,
        input.stderr ?? null,
        input.submissionId,
      ]
    );

    await insertExecutionLog(client, {
      submissionId: input.submissionId,
      fromStatus: input.expectedStatus,
      toStatus: input.nextStatus,
      message: input.message ?? null,
    });

    await client.query("COMMIT");

    return updated.rows[0] ?? null;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function claimSubmissionForProcessing(
  submissionId: string
): Promise<SubmissionRow | null> {
  return transitionSubmissionStatus({
    submissionId,
    expectedStatus: "pending",
    nextStatus: "running",
    message: "worker claimed submission",
  });
}

export async function completeSubmission(
  submissionId: string,
  status: Extract<SubmissionStatus, "done" | "failed">,
  stdout?: string | null,
  stderr?: string | null,
  message?: string | null
): Promise<SubmissionRow | null> {
  return transitionSubmissionStatus({
    submissionId,
    expectedStatus: "running",
    nextStatus: status,
    ...(stdout !== undefined ? { stdout } : {}),
    ...(stderr !== undefined ? { stderr } : {}),
    ...(message !== undefined ? { message } : {}),
  });
}

export async function markSubmissionFailed(
  submissionId: string,
  stdout: string,
  stderr: string,
  message: string
): Promise<SubmissionRow | null> {
  for (const expectedStatus of ["running", "pending"] as const) {
    const updated = await transitionSubmissionStatus({
      submissionId,
      expectedStatus,
      nextStatus: "failed",
      stdout,
      stderr,
      message,
    });

    if (updated) {
      return updated;
    }
  }

  return null;
}

async function insertExecutionLog(
  client: PoolClient,
  input: {
    submissionId: string;
    fromStatus: SubmissionStatus;
    toStatus: SubmissionStatus;
    message: string | null;
  }
) {
  await client.query(
    `
    INSERT INTO execution_logs (
      submission_id,
      from_status,
      to_status,
      message
    )
    VALUES ($1, $2, $3, $4)
    `,
    [input.submissionId, input.fromStatus, input.toStatus, input.message]
  );
}
