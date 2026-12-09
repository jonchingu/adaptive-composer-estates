-- Listing photos (POST /api/agent/photos, GET /api/photos/:id). The files are in R2 (binding PHOTOS) at photos/<id>.
-- A photo is uploaded before its listing is saved, so listing_id starts null. Saving the listing attaches
-- it; one the agent removes is deleted at once, row and file. The daily cron deletes photos that stay
-- unattached for a day, which also covers a deleted listing (its photos go back to null).
CREATE TABLE listing_photos (
  id TEXT PRIMARY KEY,                                              -- 32 random hex characters, never the file name
  listing_id TEXT REFERENCES listings(id) ON DELETE SET NULL,
  position INTEGER NOT NULL DEFAULT 0,                              -- 0 is the cover
  type TEXT NOT NULL CHECK (type IN ('image/jpeg', 'image/png', 'image/webp')),
  bytes INTEGER NOT NULL,
  width INTEGER NOT NULL,
  height INTEGER NOT NULL,
  created_at INTEGER NOT NULL                                       -- ms since epoch
);
CREATE INDEX listing_photos_listing ON listing_photos (listing_id, position);
CREATE INDEX listing_photos_unattached ON listing_photos (created_at) WHERE listing_id IS NULL;

-- The browser's one-off key for a new listing, so a repeated POST (double tap, retry after a dropped reply)
-- returns the listing it already made instead of a second copy.
ALTER TABLE listings ADD COLUMN create_key TEXT;
CREATE UNIQUE INDEX listings_create_key ON listings (create_key) WHERE create_key IS NOT NULL;
