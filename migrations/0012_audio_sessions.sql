-- Audio slicer team sessions (/api/audio, page at /tools/audio). Numbered 0012 because 0010 and 0011 are
-- taken by work in progress elsewhere. The audio files are in R2 (binding PHOTOS) at audio/<id>/original
-- and audio/<id>/cleaned.wav; slices and subtitles are JSON on the row. The analysis report is never stored.
CREATE TABLE audio_sessions (
  id TEXT PRIMARY KEY,                                              -- 32 random hex characters
  name TEXT NOT NULL,
  created_by TEXT NOT NULL,
  created_at INTEGER NOT NULL,                                      -- ms since epoch
  updated_by TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  duration REAL,                                                    -- seconds
  sample_rate INTEGER,
  original_key TEXT NOT NULL,
  original_name TEXT,
  original_type TEXT NOT NULL,
  original_bytes INTEGER NOT NULL,
  cleaned_key TEXT,
  cleaned_bytes INTEGER,
  settings TEXT,                                                    -- clean-up settings of the cleaned file
  slices TEXT,                                                      -- phrase and syllable boundaries
  subtitles TEXT                                                    -- script, aligned timings, confidences
);
CREATE INDEX audio_sessions_updated ON audio_sessions (updated_at);
