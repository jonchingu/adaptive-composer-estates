import { Hono } from "hono";
import { z } from "zod";
import { DISTRICTS } from "@/lib/estate/catalog";
import type { AppEnv } from "../env";
import { HttpError } from "../http";
import { type ListingFilter, listingsRepo } from "../listings/repo";

// Listings change when someone edits the data, not per visitor: let the CDN hold them briefly.
const cached = { "cache-control": "public, max-age=60, s-maxage=60" };

const query = z.object({
  deal: z.enum(["sale", "rent"]).optional(),
  district: z.enum(DISTRICTS as [string, ...string[]]).optional(),
});

/**
 * The One Say page's data (/estate).
 *
 *   GET /api/listings                 ?deal=sale|rent &district=元朗…  → { listings, sample }
 *   GET /api/listings/:id             → { listing, buying }   buying: the sale page's view, null for rent
 *
 * The page filters further in the browser (src/lib/estate/catalog.ts applyFilters); the server
 * narrows only by the two filters that will matter once there are thousands of rows.
 */
export const listings = new Hono<AppEnv>()
  .get("/", async (c) => {
    const filter = query.parse(c.req.query()) as ListingFilter;
    const rows = await listingsRepo(c.env).list(filter);
    // `sample` lets the page show its demo-data notice only while demo rows are being served.
    return c.json({ listings: rows, sample: rows.some((l) => l.sample) }, 200, cached);
  })
  .get("/:id", async (c) => {
    const detail = await listingsRepo(c.env).detail(c.req.param("id"));
    if (!detail) throw new HttpError(404, "Not found");
    return c.json(detail, 200, cached);
  });
