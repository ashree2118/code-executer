import { pool } from "../db/pool.js";
import type {
  CreateExecutionResultInput,
  ExecutionResultRecord,
} from "../types/execution-result.js";

type ExecutionResultRow = {
  id: string;
  hash: string;
  language: string;
  code: string;
  stdout: string | null;
  stderr: string | null;
  verdict: string | null;
  execution_time: number | null;
  created_at: Date;
};

function mapExecutionResultRow(row: ExecutionResultRow): ExecutionResultRecord {
  return {
    id: row.id,
    hash: row.hash,
    language: row.language,
    code: row.code,
    stdout: row.stdout,
    stderr: row.stderr,
    verdict: row.verdict,
    executionTime: row.execution_time,
    createdAt: row.created_at,
  };
}

export async function findExecutionResultByHash(
  hash: string
): Promise<ExecutionResultRecord | null> {
  const result = await pool.query<ExecutionResultRow>(
    `
    SELECT
      id,
      hash,
      language,
      code,
      stdout,
      stderr,
      verdict,
      execution_time,
      created_at
    FROM execution_results
    WHERE hash = $1
    `,
    [hash]
  );

  const row = result.rows[0];
  return row ? mapExecutionResultRow(row) : null;
}

export async function createExecutionResult(
  input: CreateExecutionResultInput
): Promise<ExecutionResultRecord> {
  const result = await pool.query<ExecutionResultRow>(
    `
    INSERT INTO execution_results (
      hash,
      language,
      code,
      stdout,
      stderr,
      verdict,
      execution_time
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7)
    RETURNING
      id,
      hash,
      language,
      code,
      stdout,
      stderr,
      verdict,
      execution_time,
      created_at
    `,
    [
      input.hash,
      input.language,
      input.code,
      input.stdout ?? null,
      input.stderr ?? null,
      input.verdict ?? null,
      input.executionTime ?? null,
    ]
  );

  const row = result.rows[0];
  if (!row) {
    throw new Error("Failed to create execution result");
  }

  return mapExecutionResultRow(row);
}

/**
 * Idempotently persist an execution result keyed by hash.
 * On conflict, the existing row is kept and returned.
 */
export async function upsertExecutionResult(
  input: CreateExecutionResultInput
): Promise<ExecutionResultRecord> {
  const result = await pool.query<ExecutionResultRow>(
    `
    INSERT INTO execution_results (
      hash,
      language,
      code,
      stdout,
      stderr,
      verdict,
      execution_time
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7)
    ON CONFLICT (hash) DO NOTHING
    RETURNING
      id,
      hash,
      language,
      code,
      stdout,
      stderr,
      verdict,
      execution_time,
      created_at
    `,
    [
      input.hash,
      input.language,
      input.code,
      input.stdout ?? null,
      input.stderr ?? null,
      input.verdict ?? null,
      input.executionTime ?? null,
    ]
  );

  if (result.rows[0]) {
    return mapExecutionResultRow(result.rows[0]);
  }

  const existing = await findExecutionResultByHash(input.hash);
  if (!existing) {
    throw new Error(`Failed to upsert execution result for hash ${input.hash}`);
  }

  return existing;
}
