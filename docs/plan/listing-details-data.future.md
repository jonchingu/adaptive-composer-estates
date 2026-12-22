---
id: listing-details-data
---
# Listing details page: data and schema request

Status: proposed, not assigned to a release. Nothing here has been applied. The collection prompt is `listing-details-data.prompt.md`.

## New design against the current schema

The new design is a **rent** page. Rentals have a page at `/rentals/<id>` (`src/pages/estate/RentDetail.tsx`) that shows only what `listings` holds today; sales are at `/buylistings/<id>` (`BuyDetail.tsx`). `GET /api/listings/:id` returns `buying: null` for a rental, so the rest of the design waits for the columns below. `/estate` is reserved for one residential estate and all its listings.

"In JSON" means the value exists only as display text inside `listings.buying`, for sale listings.

### 1. Headline and copy

| Design element | Today | Change |
| --- | --- | --- |
| Title | `title` | None |
| 適合… line | In JSON (`kicker`) | Add `subtitle` |
| Tag chips | `tags`, `beds`, `baths` | None; build 3房2浴室 from the counts |
| 樓盤介紹 + 顯示更多 | `summary`; longer text in JSON | Add `description` |

### 2. Photos and floor plans

| Design element | Today | Change |
| --- | --- | --- |
| Photo strip, 查看全部相片 | `listing_photos`, at most 10, three tiles shown | UI only |
| Floor plans (two) | Missing; photos have no type | Add `listing_photos.kind` |

### 3. Location, schools and transport

| Design element | Today | Change |
| --- | --- | --- |
| Location 新界粉嶺 | `district` allows five values; 粉嶺 is filed under 元朗 | Add `council_district`; add 北區 to the browse list |
| 地區屋苑 link | `name`; opens `/estate/<slug>` | None |
| 小學校網 | `school_net`, or a generic district label | Keep the column; show nothing when null |
| 中學校網 | Copy of the primary net | Use `council_district` |
| 交通 | One tag | Add `transit` (JSON) |

### 4. The flat

| Design element | Today | Change |
| --- | --- | --- |
| 實用面積 | `sqft` | Add `gross_sqft`; `sqft` stays saleable only |
| 間隔 3房1廳 | `beds`; halls in JSON | Add `halls` |
| 樓層 | `floor` text, `中層 · 24樓` | None |
| 物業類型 | `kind` | None |
| 景觀 / 裝修 | In JSON | Add `view`, `renovation` |
| 樓齡 | In JSON, mixed with floor | Add `built_year`; calculate the age |

### 5. Rent, costs and lease terms

| Design element | Today | Change |
| --- | --- | --- |
| Monthly rent | `price` | None |
| Price per foot | Calculated from `price` and `sqft` | None |
| 預計入場成本 | Missing | Add `deposit_months`, `advance_months`; calculate the total |
| 管理費 / 差餉 | Always 待核實 | Add `fees` (JSON) |
| 車位是否另租 | Tag only | Add `parking` |
| 寵物政策 | Tag or 待核實 | Add `pets` |
| 必問費用, 簽約前檢查 | Missing for rent | Fixed copy in the page, not data |

### 6. Agent and trust

| Design element | Today | Change |
| --- | --- | --- |
| Company, branch, picture | Missing; placeholder text in JSON | New `agents` table, `agent_id` |
| Verified Agent badge | Missing | `agents.licence_no`, `agents.verified_at` |
| 聯絡代理 | Button sends nothing | `agents.office_phone` |
| 代理盤 (盤源類型) | Fixed text | None while every listing comes from an agent |

### 7. Listing record and dates

| Design element | Today | Change |
| --- | --- | --- |
| 樓盤編號 | Made up from a hash of the id | Add `listing_code` |
| 刊登日 / 到期日 | Copied from `updated`; expiry is demo-only | Add `listed_on`, `expires_on` |
| 最後更新, 記錄更新 | `updated`; days ago worked out on read | None |

On today's sale page but not in this design: 評合總結, 成本與按揭估算, 屋苑最近成交, 買前盡職調查清單. This request keeps their data, because the design only covers rent.

## Migration request (`0010_listing_details.sql`)

Every new column can be null, so existing rows and the agent form keep working.

```sql
CREATE TABLE agents (
  id            TEXT PRIMARY KEY,
  name          TEXT NOT NULL,                 -- agency name
  branch        TEXT,
  licence_no    TEXT,                          -- EAA licence or Statement of Particulars of Business number
  office_phone  TEXT,
  logo_key      TEXT,                          -- R2 key; a logo, not a person's photo
  verified_at   INTEGER,                       -- ms; set only after we check licence_no with the EAA. Null: no badge
  updated_at    INTEGER NOT NULL
);
CREATE UNIQUE INDEX agents_licence ON agents(licence_no, branch) WHERE licence_no IS NOT NULL;

ALTER TABLE listings ADD COLUMN agent_id TEXT REFERENCES agents(id);
ALTER TABLE listings ADD COLUMN listing_code TEXT;      -- 樓盤編號 as the agent gave it
ALTER TABLE listings ADD COLUMN subtitle TEXT;
ALTER TABLE listings ADD COLUMN description TEXT;       -- full intro; summary stays the short one
ALTER TABLE listings ADD COLUMN council_district TEXT;  -- one of the 18 districts; also the secondary net
ALTER TABLE listings ADD COLUMN gross_sqft INTEGER;     -- sqft stays saleable
ALTER TABLE listings ADD COLUMN halls INTEGER;
ALTER TABLE listings ADD COLUMN view TEXT;
ALTER TABLE listings ADD COLUMN renovation TEXT;
ALTER TABLE listings ADD COLUMN built_year INTEGER;
ALTER TABLE listings ADD COLUMN transit TEXT;           -- JSON { mode, stop, minutes, by }[]
ALTER TABLE listings ADD COLUMN pets TEXT CHECK (pets IN ('allowed', 'not_allowed', 'ask_agent'));
ALTER TABLE listings ADD COLUMN parking TEXT CHECK (parking IN ('included', 'extra', 'none'));
ALTER TABLE listings ADD COLUMN fees TEXT;              -- JSON { management, rates, government_rent }, each { included, hkd_per_month }
ALTER TABLE listings ADD COLUMN deposit_months REAL;    -- rent only
ALTER TABLE listings ADD COLUMN advance_months REAL;    -- rent only
ALTER TABLE listings ADD COLUMN listed_on TEXT;         -- YYYY-MM-DD
ALTER TABLE listings ADD COLUMN expires_on TEXT;        -- YYYY-MM-DD

ALTER TABLE listing_photos ADD COLUMN kind TEXT NOT NULL DEFAULT 'photo' CHECK (kind IN ('photo', 'floor_plan'));

-- What the collection bot returns, as it came. A person approves a record before it becomes a listing.
CREATE TABLE listing_imports (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  source_name   TEXT NOT NULL,
  source_url    TEXT NOT NULL,
  observed_at   TEXT NOT NULL,                 -- YYYY-MM-DD
  record        TEXT NOT NULL,                 -- JSON, with evidence and issues
  status        TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  listing_id    TEXT REFERENCES listings(id) ON DELETE SET NULL,
  created_at    INTEGER NOT NULL,
  UNIQUE (source_url, observed_at)
);
CREATE INDEX listing_imports_status ON listing_imports(status, created_at);
```

`listing_imports` is needed because the current ingest pipeline writes only to `estates`, and only price, spec, area and free-form facts.

## From a bot record to a listing

| Bot field | Column |
| --- | --- |
| `price_hkd` | `price`: as is for rent, divided by 10,000 for sale |
| `saleable_sqft` | `sqft` |
| `estate`, or area + kind when null | `name` |
| `floor_band` + `floor_no` | `floor`, joined with ` · ` |
| `primary_net` | `school_net`, shown as `81 校網` |
| `council_district` | `council_district`, and `district` for browsing |
| `source_ref` | `listing_code` |
| `updated_on` | `updated` |
| first sentence of `description` | `summary` |
| `agency` | `agents` row, `verified_at` null |
| the rest | column of the same name |

`price`, `sqft`, `beds`, `baths`, `floor`, `address`, `kind` and `district` can't be null in `listings`. A record missing one stays in `listing_imports`. Approved rows get `sample = 0` and `status = 'hidden'` until the agency confirms the listing and the photo rights.

## Code that has to follow

- `src/lib/estate/catalog.ts`: add the fields to `Listing`, and 北區 to `DISTRICTS`. Then `NETS` in `buying.ts` and `EN_DISTRICT` in `agent/write.ts`.
- `worker/listings/repo.ts`: return a details view for rent as well as sale. Read the new columns before the text in `buying`.
- `src/lib/agent/draft.ts`, `worker/agent/schema.ts` and `worker/agent/repo.ts`: let agents enter the same fields.
- `src/lib/estate/buying.ts`: stop generating a listing code for real rows, and stop copying the primary net into the secondary one.
- `worker/photos/repo.ts`: accept `kind`, and leave floor plans out of the gallery.

## Decisions

- 2026-12-22: rentals and sales each get a details page, `/rentals/<id>` and `/buylistings/<id>`. `/estate/<id>` is for estate groupings; old sale links there redirect.
- 2026-12-22: `/estate/<slug>` groups listings by `name` (case and spacing ignored), since listings have no estate id. Phases written as different names stay separate estates. `/estate` alone stays the browse page.
