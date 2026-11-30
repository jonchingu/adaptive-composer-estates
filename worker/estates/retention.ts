import type { Env } from "../env";

export const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Cron: delete saved rows whose client hasn't read or changed its set for SAVED_RETENTION_DAYS.
 * "0" or anything unreadable keeps everything.
 */
export async function purgeSaved(env: Env) {
  const days = Number(env.SAVED_RETENTION_DAYS);
  if (!Number.isInteger(days) || days <= 0) return;
  // MAX covers rows written by a Worker that predates last_seen_at (it leaves the default, 0).
  const { meta } = await env.DB.prepare("DELETE FROM saved WHERE MAX(last_seen_at, created_at) < ?")
    .bind(Date.now() - days * DAY_MS)
    .run();
  if (meta.changes) console.info(`[saved] purged ${meta.changes} rows older than ${days} days`);
}
