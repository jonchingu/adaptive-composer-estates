import { app } from "./app";
import page from "./audio/page.html?raw";
import type { Env, IngestMessage } from "./env";
import { purgeSaved } from "./estates/retention";
import { handleIngestBatch, requeueSqlSources } from "./ingest/consumer";
import { photosRepo } from "./photos/repo";

/**
 * The Cloudflare entry. Static assets (the Vite SPA) are served by Cloudflare before this runs;
 * only /api/* (and /tools/audio in wrangler.d1.jsonc) reaches the Worker (see "run_worker_first").
 *
 *   fetch      the API in worker/app.ts, and the Audio slicer page at /tools/audio (same origin as /api/audio)
 *   queue      estates-ingest: extract → chunk → structure → apply
 *   scheduled  daily: re-sync SQL sources, purge abandoned saved sets, delete photos never saved with a listing
 */
export default {
  fetch: (request, env, ctx) => {
    const { pathname } = new URL(request.url);
    if (pathname === "/tools/audio" || pathname === "/tools/audio/")
      return new Response(page, {
        headers: {
          "content-type": "text/html; charset=utf-8",
          "cache-control": "no-cache",
          "x-content-type-options": "nosniff",
          "referrer-policy": "same-origin",
          "x-robots-tag": "noindex",
        },
      });
    return app.fetch(request, env, ctx);
  },
  queue: (batch, env) => handleIngestBatch(batch, env),
  scheduled: (_controller, env, ctx) => {
    // Separately, so one failing doesn't stop the other.
    ctx.waitUntil(requeueSqlSources(env));
    ctx.waitUntil(purgeSaved(env));
    if (env.PHOTOS && env.ESTATES_SOURCE === "d1") ctx.waitUntil(photosRepo(env.DB, env.PHOTOS).sweep());
  },
} satisfies ExportedHandler<Env, IngestMessage>;
