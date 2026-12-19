-- Serves: WHERE user_id = $1 ORDER BY created_at DESC LIMIT n
CREATE INDEX IF NOT EXISTS idx_submissions_user_created
  ON submissions (user_id, created_at DESC);

-- Small partial index for scanning in-flight work by status.
CREATE INDEX IF NOT EXISTS idx_submissions_pending
  ON submissions (status)
  WHERE status = 'pending';
