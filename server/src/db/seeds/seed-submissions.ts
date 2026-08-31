import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { pool } from "../pool.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROW_COUNT = Number(process.env.SEED_SUBMISSIONS_COUNT ?? 100_000);
const USER_COUNT = Number(process.env.SEED_USER_COUNT ?? 1_000);

async function applyMigration() {
  const migrationPath = path.join(
    __dirname,
    "..",
    "migrations",
    "002_create_submissions.sql"
  );
  const sql = await readFile(migrationPath, "utf8");
  await pool.query(sql);
}

async function seedSubmissions() {
  await applyMigration();

  const existing = await pool.query<{ count: string }>(
    "SELECT COUNT(*)::text AS count FROM submissions"
  );
  const currentCount = Number(existing.rows[0]?.count ?? 0);

  if (currentCount >= ROW_COUNT) {
    console.log(
      `Submissions table already has ${currentCount} rows (target: ${ROW_COUNT}). Skipping seed.`
    );
    return;
  }

  if (currentCount > 0) {
    console.log(`Clearing ${currentCount} existing rows before seeding...`);
    await pool.query("TRUNCATE submissions");
  }

  console.log(`Seeding ${ROW_COUNT} submissions for ${USER_COUNT} users...`);
  const startedAt = performance.now();

  await pool.query(
    `
    INSERT INTO submissions (
      user_id,
      language,
      code,
      status,
      stdout,
      stderr,
      created_at
    )
    SELECT
      1 + floor(random() * $1)::int AS user_id,
      (ARRAY['python', 'javascript', 'java'])[1 + floor(random() * 3)::int] AS language,
      CASE (1 + floor(random() * 3)::int)
        WHEN 1 THEN 'print("hello world")'
        WHEN 2 THEN 'console.log("hello world");'
        ELSE 'public class Main { public static void main(String[] args) { System.out.println("hello"); } }'
      END AS code,
      (ARRAY['done', 'done', 'done', 'done', 'done', 'done', 'done', 'failed', 'failed', 'pending', 'running'])
        [1 + floor(random() * 11)::int] AS status,
      CASE
        WHEN random() < 0.7 THEN 'hello world'
        ELSE NULL
      END AS stdout,
      CASE
        WHEN random() < 0.15 THEN 'runtime error'
        ELSE NULL
      END AS stderr,
      now() - (random() * interval '365 days') - (random() * interval '1 day') AS created_at
    FROM generate_series(1, $2)
    `,
    [USER_COUNT, ROW_COUNT]
  );

  await pool.query("ANALYZE submissions");

  const durationMs = performance.now() - startedAt;
  const countResult = await pool.query<{ count: string }>(
    "SELECT COUNT(*)::text AS count FROM submissions"
  );

  console.log(`Seeded ${countResult.rows[0]?.count ?? 0} rows in ${durationMs.toFixed(0)} ms`);
}

seedSubmissions()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
