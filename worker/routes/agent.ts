import { Hono } from "hono";
import { createMiddleware } from "hono/factory";
import { limitAgentWrites } from "../agent-limit";
import { agentRepo } from "../agent/repo";
import { createSchema, patchSchema } from "../agent/schema";
import { requireAgent } from "../auth";
import type { AppEnv } from "../env";
import { capBody, HttpError, jsonOnly } from "../http";
import { cleanPhoto, PHOTO_TYPES, type PhotoType } from "../photos/image";
import { PHOTO_ID, photoKey, photosRepo } from "../photos/repo";

/** A full draft with long Chinese and English copy is well under this. */
const MAX_BODY = 32 * 1024;
/**
 * The browser sends photos resized to about 1600px, well under 1 MB. 3 MB leaves room for a PNG and
 * stays under Vercel's 4 MB / 4.5 MB request limits on the way here.
 */
export const MAX_PHOTO_BYTES = 3 * 1024 * 1024;

const needsDatabase = createMiddleware<AppEnv>(async (c, next) => {
  if (c.env.ESTATES_SOURCE === "fixtures") throw new HttpError(503, "Publishing needs the database");
  await next();
  c.header("cache-control", "no-store");
});

const needsPhotos = createMiddleware<AppEnv>(async (c, next) => {
  if (!c.env.PHOTOS) throw new HttpError(503, "Photo storage is not set up");
  await next();
});

/** The body is the image itself, sent with its type. A cross-origin page can't send these types without a preflight. */
const imageOnly = createMiddleware<AppEnv>(async (c, next) => {
  const type = c.req.header("content-type")?.split(";")[0].trim().toLowerCase();
  if (!PHOTO_TYPES.includes(type as PhotoType)) return c.json({ error: "Only JPEG, PNG or WebP photos" }, 415);
  await next();
});

const write = [jsonOnly, limitAgentWrites, capBody(MAX_BODY)] as const;

/** Photos come with the listing only when there is somewhere to keep them. */
const photosFor = (c: { env: AppEnv["Bindings"] }, ids: string[] | undefined) => {
  if (ids === undefined) return null;
  if (!c.env.PHOTOS) throw new HttpError(503, "Photo storage is not set up");
  return photosRepo(c.env.DB, c.env.PHOTOS);
};

/**
 * The agent pages' data (/agent, /agent/new). Every route needs `Authorization: Bearer <AGENT_TOKEN>`.
 *
 *   GET   /api/agent/listings       → { listings }                      the agent's listings, hidden ones included
 *   POST  /api/agent/listings       { draft, status?, photos?, key? }   → 201 { listing, draft }; 200 when `key` was used before
 *   GET   /api/agent/listings/:id   → { listing, draft }
 *   PATCH /api/agent/listings/:id   { draft?, status?, photos? }        → { listing, draft }   hide: { status: "hidden" }
 *   DELETE /api/agent/listings/:id  → 204; the listing and its photos (rows and files) are gone for good
 *   POST  /api/agent/photos         body: the JPEG, PNG or WebP         → 201 { photo: { id, width, height } }
 *   GET   /api/agent/photos/:id     → the image, whatever its listing's status
 *
 * `photos` is the listing's photo ids in order, cover first; ids left out are deleted.
 */
export const agent = new Hono<AppEnv>()
  .use("*", requireAgent, needsDatabase)
  .get("/listings", async (c) => c.json({ listings: await agentRepo(c.env.DB).list() }))
  .post("/listings", ...write, async (c) => {
    const { draft, status, photos, key } = createSchema.parse(await c.req.json());
    const store = photosFor(c, photos);
    // Check the photos before the listing exists, so a bad id leaves nothing behind. A repeated key is
    // checked against its own listing below: its photos may already be attached to it.
    if (store && photos && !(key && (await agentRepo(c.env.DB).hasKey(key)))) await store.check(null, photos);
    const made = await agentRepo(c.env.DB).create(draft, { status, key });
    if (!made.created) {
      // A retry whose first attempt saved the listing but not its photos: attach them now.
      if (store && photos) {
        await store.setForListing(made.listing.id, photos);
        return c.json((await agentRepo(c.env.DB).get(made.listing.id))!, 200);
      }
      return c.json({ listing: made.listing, draft: made.draft }, 200);
    }
    if (store && photos) {
      await store.setForListing(made.listing.id, photos);
      const saved = (await agentRepo(c.env.DB).get(made.listing.id))!;
      return c.json(saved, 201);
    }
    return c.json({ listing: made.listing, draft: made.draft }, 201);
  })
  .get("/listings/:id", async (c) => {
    const found = await agentRepo(c.env.DB).get(c.req.param("id"));
    if (!found) throw new HttpError(404, "Not found");
    return c.json(found);
  })
  .patch("/listings/:id", ...write, async (c) => {
    const { photos, ...change } = patchSchema.parse(await c.req.json());
    const store = photosFor(c, photos);
    const repo = agentRepo(c.env.DB);
    const id = c.req.param("id");
    if (!(await repo.get(id))) throw new HttpError(404, "Not found");
    if (store && photos) await store.setForListing(id, photos);
    return c.json((await repo.update(id, change))!);
  })
  .delete("/listings/:id", limitAgentWrites, async (c) => {
    const repo = agentRepo(c.env.DB);
    const id = c.req.param("id");
    if (!(await repo.get(id))) throw new HttpError(404, "Not found");
    // Photos first: a listing deleted with its photos left behind would leave files nobody can reach.
    if (c.env.PHOTOS) await photosRepo(c.env.DB, c.env.PHOTOS).removeForListing(id);
    if (!(await repo.remove(id))) throw new HttpError(404, "Not found");
    return c.body(null, 204);
  })
  .post("/photos", needsPhotos, imageOnly, limitAgentWrites, capBody(MAX_PHOTO_BYTES), async (c) => {
    const bytes = new Uint8Array(await c.req.arrayBuffer());
    const photo = cleanPhoto(bytes);
    if (!photo || photo.type !== c.req.header("content-type")?.split(";")[0].trim().toLowerCase())
      return c.json({ error: "Only JPEG, PNG or WebP photos" }, 415);
    return c.json({ photo: await photosRepo(c.env.DB, c.env.PHOTOS!).add(photo) }, 201);
  })
  .get("/photos/:id", needsPhotos, async (c) => {
    const id = c.req.param("id");
    const found = PHOTO_ID.test(id) ? await photosRepo(c.env.DB, c.env.PHOTOS!).find(id) : null;
    const file = found ? await c.env.PHOTOS!.get(photoKey(id)) : null;
    if (!found || !file) throw new HttpError(404, "Not found");
    return c.body(file.body, 200, {
      "content-type": found.type,
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'; sandbox",
    });
  });
