import { pool } from "./pool.js";

const SAMPLE_USER_ID = Number(process.env.EXPLAIN_USER_ID ?? 42);
const LIMIT = Number(process.env.EXPLAIN_LIMIT ?? 50);

const QUERY = `
SELECT
  id,
  user_id,
  language,
  status,
  created_at
FROM submissions
WHERE user_id = $1
ORDER BY created_at DESC
LIMIT $2
`;

async function explainUserSubmissions() {
  const countResult = await pool.query<{ count: string }>(
    "SELECT COUNT(*)::text AS count FROM submissions WHERE user_id = $1",
    [SAMPLE_USER_ID]
  );
  const matchingRows = Number(countResult.rows[0]?.count ?? 0);

  console.log(`Query:\n${QUERY.trim()}`);
  console.log(`Parameters: user_id = ${SAMPLE_USER_ID}, limit = ${LIMIT}`);
  console.log(`Matching rows for user_id ${SAMPLE_USER_ID}: ${matchingRows}\n`);

  const plan = await pool.query(
    `EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT) ${QUERY}`,
    [SAMPLE_USER_ID, LIMIT]
  );

  console.log("Query plan:");
  for (const row of plan.rows) {
    console.log(row["QUERY PLAN"]);
  }
}

explainUserSubmissions()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
