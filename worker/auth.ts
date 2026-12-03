import { createMiddleware } from "hono/factory";
import type { AppEnv } from "./env";

/** A shorter ADMIN_TOKEN or AGENT_TOKEN is treated as unset. `openssl rand -hex 32` gives 64 characters. */
export const MIN_ADMIN_TOKEN_LENGTH = 32;

const digest = async (value: string) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));

/** Compares SHA-256 digests, so the time taken depends on neither where the strings differ nor how long the secret is. */
export async function sameToken(given: string, expected: string) {
  const [a, b] = await Promise.all([digest(given), digest(expected)]);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

/**
 * `Authorization: Bearer <secret>`, or 401. Fails closed when the secret is unset or too short.
 * Every refusal looks the same to the caller, and neither token is ever logged.
 */
const requireBearer = (name: "ADMIN_TOKEN" | "AGENT_TOKEN") =>
  createMiddleware<AppEnv>(async (c, next) => {
    const expected = c.env[name];
    const given = /^Bearer +(\S+)$/i.exec(c.req.header("authorization") ?? "")?.[1];

    if (!expected || expected.length < MIN_ADMIN_TOKEN_LENGTH)
      console.warn(`[auth] ${name} is unset or shorter than ${MIN_ADMIN_TOKEN_LENGTH} characters; refusing ${c.req.method}`);
    else if (given && (await sameToken(given, expected))) return next();

    return c.json({ error: "Unauthorized" }, 401, { "www-authenticate": "Bearer", "cache-control": "no-store" });
  });

/** /api/ingest: operators and scripts. */
export const requireAdmin = requireBearer("ADMIN_TOKEN");
/** /api/agent: the agent pages. */
export const requireAgent = requireBearer("AGENT_TOKEN");
