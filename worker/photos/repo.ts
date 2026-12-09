import { HttpError } from "../http";
import type { CleanPhoto } from "./image";

/** listing_photos (migration 0008) and the files in R2. D1 only. */

/** Photos one listing may have. */
export const MAX_PHOTOS = 10;
/**
 * Uploaded but not yet saved with a listing, across all agents. Bounds what a leaked token can park in R2
 * (100 × 3 MB), and leaves room for several abandoned drafts before the daily sweep clears them.
 */
export const MAX_UNATTACHED = 100;
/** An upload never saved with a listing is deleted after this long. */
export const UNATTACHED_TTL_MS = 24 * 3_600_000;

export const PHOTO_ID = /^[0-9a-f]{32}$/;
export const photoKey = (id: string) => `photos/${id}`;

export type PhotoRow = { id: string; listing_id: string | null; position: number; type: string; bytes: number; width: number; height: number };

export function photosRepo(db: D1Database, bucket: R2Bucket) {
  const remove = async (ids: string[]) => {
    if (!ids.length) return;
    // The file first: a row without a file is harmless, a file without a row would never be cleaned.
    await bucket.delete(ids.map(photoKey));
    for (const id of ids) await db.prepare("DELETE FROM listing_photos WHERE id = ?").bind(id).run();
  };

  return {
    async add(photo: CleanPhoto, now = Date.now()) {
      const waiting = await db
        .prepare("SELECT COUNT(*) AS n FROM listing_photos WHERE listing_id IS NULL")
        .bind()
        .first<{ n: number }>();
      if ((waiting?.n ?? 0) >= MAX_UNATTACHED) throw new HttpError(409, "Too many photos waiting to be saved with a listing");
      const id = crypto.randomUUID().replaceAll("-", "");
      await bucket.put(photoKey(id), photo.bytes, { httpMetadata: { contentType: photo.type } });
      await db
        .prepare("INSERT INTO listing_photos (id, listing_id, position, type, bytes, width, height, created_at) VALUES (?, NULL, 0, ?, ?, ?, ?, ?)")
        .bind(id, photo.type, photo.bytes.length, photo.width, photo.height, now)
        .run();
      return { id, width: photo.width, height: photo.height };
    },

    /**
     * Throws 400 unless each id is an upload not yet saved with a listing, or already `listingId`'s.
     * Run before a new listing is made, so a bad id doesn't leave it published without its photos.
     */
    async check(listingId: string | null, ids: string[]) {
      if (ids.length > MAX_PHOTOS) throw new HttpError(400, `At most ${MAX_PHOTOS} photos`);
      if (new Set(ids).size !== ids.length) throw new HttpError(400, "A photo is listed twice");
      for (const id of ids) {
        const row = await db.prepare("SELECT listing_id FROM listing_photos WHERE id = ?").bind(id).first<{ listing_id: string | null }>();
        if (!row || (row.listing_id !== null && row.listing_id !== listingId)) throw new HttpError(400, "Unknown photo");
      }
    },

    /**
     * Makes `ids`, in this order, the listing's photos (the first is the cover). Its photos left out are
     * deleted. Each id must be an upload not yet saved with a listing, or already this listing's.
     */
    async setForListing(listingId: string, ids: string[]) {
      await this.check(listingId, ids);
      const { results } = await db
        .prepare("SELECT id FROM listing_photos WHERE listing_id = ?")
        .bind(listingId)
        .all<{ id: string }>();
      await remove(results.map((r) => r.id).filter((id) => !ids.includes(id)));
      for (const [position, id] of ids.entries()) {
        // Only if still free or ours: another save may have taken it since the check.
        const { meta } = await db
          .prepare("UPDATE listing_photos SET listing_id = ?, position = ? WHERE id = ? AND (listing_id IS NULL OR listing_id = ?)")
          .bind(listingId, position, id, listingId)
          .run();
        if (!meta.changes) throw new HttpError(409, "A photo was just saved with another listing");
      }
    },

    /** Deletes all of a listing's photos, files and rows, before the listing itself is deleted. */
    async removeForListing(listingId: string) {
      const { results } = await db.prepare("SELECT id FROM listing_photos WHERE listing_id = ?").bind(listingId).all<{ id: string }>();
      await remove(results.map((r) => r.id));
      return results.length;
    },

    /** A photo with its listing's status; null when there is no such photo. */
    find: (id: string) =>
      db
        .prepare(
          "SELECT p.type, p.listing_id, l.status FROM listing_photos p LEFT JOIN listings l ON l.id = p.listing_id WHERE p.id = ?",
        )
        .bind(id)
        .first<{ type: string; listing_id: string | null; status: string | null }>(),

    /** Uploads never saved with a listing, and photos whose listing was deleted. */
    async sweep(now = Date.now()) {
      const { results } = await db
        .prepare("SELECT id FROM listing_photos WHERE listing_id IS NULL AND created_at < ? LIMIT 500")
        .bind(now - UNATTACHED_TTL_MS)
        .all<{ id: string }>();
      await remove(results.map((r) => r.id));
      return results.length;
    },
  };
}

/** Each listing's photo ids, cover first. */
export async function photosOf(db: D1Database, listingIds: string[]): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>();
  if (!listingIds.length) return out;
  // D1 allows 100 bound parameters a statement.
  for (let i = 0; i < listingIds.length; i += 90) {
    const chunk = listingIds.slice(i, i + 90);
    const { results } = await db
      .prepare(`SELECT id, listing_id FROM listing_photos WHERE listing_id IN (${chunk.map(() => "?").join(", ")}) ORDER BY position, id`)
      .bind(...chunk)
      .all<{ id: string; listing_id: string }>();
    for (const r of results) out.set(r.listing_id, [...(out.get(r.listing_id) ?? []), r.id]);
  }
  return out;
}
