-- Paid Jev calls per UTC day, so /api/intent can stop at JEV_DAILY_LIMIT (worker/intent-limit.ts).
CREATE TABLE jev_usage (
  day   TEXT PRIMARY KEY,                    -- YYYY-MM-DD
  calls INTEGER NOT NULL
);
