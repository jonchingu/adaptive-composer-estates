import { createMiddleware } from "hono/factory";
import type { AppEnv } from "./env";
import { clientKey } from "./intent-limit";

/**
 * Per-address limit on saved-set writes (SAVE_LIMIT binding), so one caller can't fill D1 quickly. There is
 * no fallback to offer: over the limit is 429 and the UI rolls the save back. D1 storage is never written
 * without a working limiter. The in-memory fixtures (the Vercel function) have nothing to protect and no binding.
 */
export const limitSaves = createMiddleware<AppEnv>(async (c, next) => {
  const limiter = c.env.SAVE_LIMIT;
  if (limiter) {
    const { success } = await limiter.limit({ key: await clientKey(c.env, c.req.raw.headers) });
    if (!success) return c.json({ error: "Too many saves. Try again in a minute." }, 429, { "retry-after": "60" });
  } else if (c.env.ESTATES_SOURCE !== "fixtures") {
    console.warn("[saved] no SAVE_LIMIT binding; refusing writes");
    return c.json({ error: "Saving is unavailable" }, 503);
  }
  await next();
});
