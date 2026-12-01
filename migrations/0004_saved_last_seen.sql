-- When a client last read or changed its saved set, so the daily purge removes abandoned rows only
-- (worker/estates/retention.ts). Existing rows start their retention period now.
ALTER TABLE saved ADD COLUMN last_seen_at INTEGER NOT NULL DEFAULT 0;
UPDATE saved SET last_seen_at = CAST(strftime('%s', 'now') AS INTEGER) * 1000;
