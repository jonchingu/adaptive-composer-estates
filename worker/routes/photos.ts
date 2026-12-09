import { Hono } from "hono";
import type { AppEnv } from "../env";
import { PHOTO_ID, photoKey, photosRepo } from "../photos/repo";

/**
 * GET /api/photos/:id: a published listing's photo. The bucket is never public, so a photo stops being
 * served as soon as its listing is hidden, and an upload not yet saved with a listing is never served.
 * A photo id never changes content, so browsers may keep it a day; caches can show a newly hidden
 * listing's photo until then, but nothing links to it any more.
 */
export const CACHE = "public, max-age=86400";

const notFound = { error: "Not found" };

export const photos = new Hono<AppEnv>().get("/:id", async (c) => {
  const id = c.req.param("id");
  const bucket = c.env.PHOTOS;
  if (!bucket || c.env.ESTATES_SOURCE === "fixtures" || !PHOTO_ID.test(id)) return c.json(notFound, 404, { "cache-control": "no-store" });
  const found = await photosRepo(c.env.DB, bucket).find(id);
  if (found?.status !== "published") return c.json(notFound, 404, { "cache-control": "no-store" });
  const etag = `"${id}"`;
  if (c.req.header("if-none-match") === etag) return c.body(null, 304, { etag, "cache-control": CACHE });
  const file = await bucket.get(photoKey(id));
  if (!file) return c.json(notFound, 404, { "cache-control": "no-store" });
  return c.body(file.body, 200, {
    "content-type": found.type,
    "cache-control": CACHE,
    etag,
    "x-content-type-options": "nosniff",
    // Opened on its own, it is only ever an image.
    "content-security-policy": "default-src 'none'; sandbox",
  });
});
