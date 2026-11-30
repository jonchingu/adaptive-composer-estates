/** Bindings and vars declared in wrangler.jsonc. */
export type Env = {
  DB: D1Database;
  FILES: R2Bucket;
  INGEST: Queue<IngestMessage>;
  AI: Ai;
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
  /** Per-IP rate limit on paid Jev calls ("ratelimits" in wrangler.jsonc). Without it, intent stays offline. */
  INTENT_LIMIT?: RateLimit;
  /** Most paid Jev calls per UTC day, across everyone. "0" or anything unreadable means none. */
  JEV_DAILY_LIMIT: string;
  /** Secret, optional: lets a proxy that sends it name the visitor's IP for the per-IP limit. */
  PROXY_SECRET?: string;
};

export type IngestMessage = { sourceId: string };

export type AppEnv = { Bindings: Env };
