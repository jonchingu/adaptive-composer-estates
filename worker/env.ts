/** Bindings and vars declared in wrangler.jsonc. */
export type Env = {
  DB: D1Database;
  FILES: R2Bucket;
  INGEST: Queue<IngestMessage>;
  AI: Ai;
  /** Listing photos (wrangler.d1.jsonc). Without it, uploads answer 503 and no photo is served. */
  PHOTOS?: R2Bucket;
  /** Optional: an external Postgres/MySQL reached through Hyperdrive. */
  EXTERNAL_DB?: Hyperdrive;

  JEV_MODEL: string;
  USE_MOCK: string;
  ESTATES_SOURCE: "d1" | "fixtures";
  SIMULATE_LATENCY: string;
  AUTO_APPLY_CONFIDENCE: string;
  EXTRACT_MODEL: string;
  /** Secret: `wrangler secret put TYPESAFE_API_KEY`, or .dev.vars locally. */
  TYPESAFE_API_KEY?: string;
  /** Secret: bearer token for /api/ingest. Unset or under 32 characters refuses every request there. */
  ADMIN_TOKEN?: string;
  /** Secret: bearer token for /api/agent. Unset or under 32 characters refuses every request there. */
  AGENT_TOKEN?: string;
  /** Per-IP rate limit on agent writes. Without it they are refused. */
  AGENT_LIMIT?: RateLimit;
  /** Per-IP rate limit on paid Jev calls ("ratelimits" in wrangler.jsonc). Without it, intent stays offline. */
  INTENT_LIMIT?: RateLimit;
  /** Most paid Jev calls per UTC day, across everyone. "0" or anything unreadable means none. */
  JEV_DAILY_LIMIT: string;
  /** Per-IP rate limit on saved-set writes. Without it, D1 storage refuses them. */
  SAVE_LIMIT?: RateLimit;
  /** Days an unused saved set is kept before the daily cron deletes it. "0" keeps everything. */
  SAVED_RETENTION_DAYS: string;
  /** Secret, optional: lets a proxy that sends it name the visitor's IP for the per-IP limits. */
  PROXY_SECRET?: string;
};

export type IngestMessage = { sourceId: string };

export type AppEnv = { Bindings: Env };
