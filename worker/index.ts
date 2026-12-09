import { app } from "./app";
import type { Env, IngestMessage } from "./env";
import { purgeSaved } from "./estates/retention";
import { handleIngestBatch, requeueSqlSources } from "./ingest/consumer";
import { photosRepo } from "./photos/repo";

/**
 * The Cloudflare entry. Static assets (the Vite SPA) are served by Cloudflare before this runs;
 * only /api/* reaches the Worker (see "run_worker_first" in wrangler.jsonc).
 *
 *   fetch      the API in worker/app.ts
 *   queue      estates-ingest: extract → chunk → structure → apply
 *   scheduled  daily: re-sync SQL sources, purge abandoned saved sets, delete photos never saved with a listing
 */
export default {
  fetch: app.fetch,
  queue: (batch, env) => handleIngestBatch(batch, env),
  scheduled: (_controller, env, ctx) => {
    // Separately, so one failing doesn't stop the other.
    ctx.waitUntil(requeueSqlSources(env));
    ctx.waitUntil(purgeSaved(env));
    if (env.PHOTOS && env.ESTATES_SOURCE === "d1") ctx.waitUntil(photosRepo(env.DB, env.PHOTOS).sweep());
  },
} satisfies ExportedHandler<Env, IngestMessage>;
