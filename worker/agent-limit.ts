import { createMiddleware } from "hono/factory";
import type { AppEnv } from "./env";
import { clientKey } from "./intent-limit";

/**
 * Per-address limit on agent writes (AGENT_LIMIT binding). It bounds what a leaked token can do per
 * minute. Without the binding no write happens.
 */
export const limitAgentWrites = createMiddleware<AppEnv>(async (c, next) => {
  const limiter = c.env.AGENT_LIMIT;
  if (!limiter) {
    console.warn("[agent] no AGENT_LIMIT binding; refusing writes");
    return c.json({ error: "Publishing is unavailable" }, 503);
  }
  const { success } = await limiter.limit({ key: await clientKey(c.env, c.req.raw.headers) });
  if (!success) return c.json({ error: "Too many changes. Try again in a minute." }, 429, { "retry-after": "60" });
  await next();
});
