-- One row for each time an observation changed an estate, with what the field held before, so it can be
-- undone (worker/ingest/observations.ts). Rows are never deleted: undoing one stamps undone_at. No foreign
-- keys, because the record has to outlive the observation (re-ingesting a source deletes pending ones).
CREATE TABLE estate_changes (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  observation_id  INTEGER NOT NULL,
  source_id       TEXT NOT NULL,
  estate_id       TEXT NOT NULL,
  field           TEXT NOT NULL,
  key             TEXT,                      -- fact label
  old_value       TEXT,                      -- JSON. A fact: { v, at }, or NULL if the estate didn't have it
  new_value       TEXT NOT NULL,             -- JSON
  applied_at      INTEGER NOT NULL,
  undone_at       INTEGER
);
CREATE INDEX estate_changes_target ON estate_changes(estate_id, field, id);
CREATE UNIQUE INDEX estate_changes_live ON estate_changes(observation_id) WHERE undone_at IS NULL;
