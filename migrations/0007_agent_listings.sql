-- Agent publishing (/agent/new, /api/agent/listings). Existing rows stay published.
ALTER TABLE listings ADD COLUMN status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('published', 'hidden'));
ALTER TABLE listings ADD COLUMN title TEXT;                          -- the headline the agent chose; null: the name
ALTER TABLE listings ADD COLUMN created_at INTEGER NOT NULL DEFAULT 0; -- ms since epoch; 0 for seeded rows
ALTER TABLE listings ADD COLUMN draft TEXT;                          -- JSON ListingDraft, to edit again; never public
