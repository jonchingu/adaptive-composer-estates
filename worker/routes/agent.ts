import { Hono } from "hono";
import { createMiddleware } from "hono/factory";
import { limitAgentWrites } from "../agent-limit";
import { agentRepo } from "../agent/repo";
import { createSchema, patchSchema } from "../agent/schema";
import { requireAgent } from "../auth";
import type { AppEnv } from "../env";
import { capBody, HttpError, jsonOnly } from "../http";

/** A full draft with long Chinese and English copy is well under this. */
const MAX_BODY = 32 * 1024;

const needsDatabase = createMiddleware<AppEnv>(async (c, next) => {
  if (c.env.ESTATES_SOURCE === "fixtures") throw new HttpError(503, "Publishing needs the database");
  await next();
  c.header("cache-control", "no-store");
});

const write = [jsonOnly, limitAgentWrites, capBody(MAX_BODY)] as const;

/**
 * The agent pages' data (/agent, /agent/new). Every route needs `Authorization: Bearer <AGENT_TOKEN>`.
 *
 *   GET   /api/agent/listings       → { listings }                 every listing, hidden ones included
 *   POST  /api/agent/listings       { draft, status? }             → 201 { listing, draft }
 *   GET   /api/agent/listings/:id   → { listing, draft }
 *   PATCH /api/agent/listings/:id   { draft?, status? }            → { listing, draft }   hide: { status: "hidden" }
 */
export const agent = new Hono<AppEnv>()
  .use("*", requireAgent, needsDatabase)
  .get("/listings", async (c) => c.json({ listings: await agentRepo(c.env.DB).list() }))
  .post("/listings", ...write, async (c) => {
    const { draft, status } = createSchema.parse(await c.req.json());
    return c.json(await agentRepo(c.env.DB).create(draft, status), 201);
  })
  .get("/listings/:id", async (c) => {
    const found = await agentRepo(c.env.DB).get(c.req.param("id"));
    if (!found) throw new HttpError(404, "Not found");
    return c.json(found);
  })
  .patch("/listings/:id", ...write, async (c) => {
    const change = patchSchema.parse(await c.req.json());
    const updated = await agentRepo(c.env.DB).update(c.req.param("id"), change);
    if (!updated) throw new HttpError(404, "Not found");
    return c.json(updated);
  });
