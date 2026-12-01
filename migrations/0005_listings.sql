-- The One Say page's listings (/estate): one flat for sale or rent. Separate from `estates`, which
-- holds the composer's buildings (commute times, floor plans). Mirrors Listing in src/lib/estate/catalog.ts.
CREATE TABLE listings (
  id            TEXT PRIMARY KEY,
  deal          TEXT NOT NULL CHECK (deal IN ('sale', 'rent')),
  name          TEXT NOT NULL,                 -- the development as shown, e.g. 港灣豪庭
  district      TEXT NOT NULL,
  area          TEXT,                          -- neighbourhood, e.g. 大角咀; null: the district
  kind          TEXT NOT NULL,
  price         REAL NOT NULL,                 -- sale: 萬; rent: HKD per month
  sqft          INTEGER NOT NULL,
  beds          INTEGER NOT NULL,
  baths         INTEGER NOT NULL,
  tags          TEXT NOT NULL DEFAULT '[]',    -- JSON string[]
  below_market  REAL NOT NULL DEFAULT 0,
  floor         TEXT NOT NULL,
  address       TEXT NOT NULL,
  summary       TEXT NOT NULL,
  school_net    TEXT,                          -- null: the district's default
  buying        TEXT,                          -- JSON BuyingOverrides: hand-written copy for the buying page
  hue           INTEGER NOT NULL,
  sample        INTEGER NOT NULL DEFAULT 1,    -- 1: made-up demo row, labelled as such in the UI
  updated       TEXT NOT NULL,                 -- YYYY-MM-DD, as shown on the page
  updated_at    INTEGER NOT NULL
);
CREATE INDEX listings_browse ON listings(deal, district);

-- Past sales, per development. A listing shows the ones whose development matches its name.
-- Kept apart from listings because they come from other sources (Land Registry, agency exports).
CREATE TABLE transactions (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  development   TEXT NOT NULL,
  date          TEXT NOT NULL,                 -- YYYY-MM-DD
  address       TEXT NOT NULL,
  price_wan     REAL NOT NULL,
  sqft          INTEGER,                       -- saleable; null when the source doesn't give it
  source        TEXT NOT NULL,                 -- e.g. sample, land-registry
  sample        INTEGER NOT NULL DEFAULT 1,
  UNIQUE (development, date, address)
);
CREATE INDEX transactions_development ON transactions(development, date);
