CREATE TABLE IF NOT EXISTS execution_results (
  id BIGSERIAL PRIMARY KEY,
  hash VARCHAR(64) NOT NULL,
  language VARCHAR(50) NOT NULL,
  code TEXT NOT NULL,
  stdout TEXT,
  stderr TEXT,
  verdict VARCHAR(50),
  execution_time INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_execution_results_hash
  ON execution_results (hash);
