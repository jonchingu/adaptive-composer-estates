import { sameToken } from "./auth";
import type { Env } from "./env";

/** A shorter PROXY_SECRET is treated as unset. */
const MIN_PROXY_SECRET_LENGTH = 32;

/** One IPv6 subscriber usually holds a whole /64, so count that, not each address in it. */
function network(ip: string) {
  if (!ip.includes(":") || ip.includes(".")) return ip;
  const [head, tail] = ip.toLowerCase().split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const zeros = tail === undefined ? [] : Array<string>(Math.max(0, 8 - left.length - right.length)).fill("0");
  return [...left, ...zeros, ...right]
    .slice(0, 4)
    .map((group) => group.replace(/^0+(?=.)/, ""))
    .join(":");
}

/**
 * Who a per-IP limit counts (intent calls and saved writes). Cloudflare sets CF-Connecting-IP itself, so a
 * caller can't choose it. Behind a proxy it is the proxy's address; the visitor's, in X-Forwarded-For, is
 * believed only when the request also carries x-proxy-secret matching PROXY_SECRET, because anyone calling
 * the Worker directly can send any header.
 */
export async function clientKey(env: Env, headers: Headers) {
  const secret = env.PROXY_SECRET;
  const given = headers.get("x-proxy-secret");
  if (secret && secret.length >= MIN_PROXY_SECRET_LENGTH && given && (await sameToken(given, secret))) {
    // The proxy must overwrite this header (Vercel does), so its first entry is the visitor.
    const visitor = headers.get("x-forwarded-for")?.split(",")[0].trim();
    if (visitor) return network(visitor);
  }
  return network(headers.get("cf-connecting-ip") ?? "unknown");
}

/** Counts one call against today (UTC). Writes no row, and so returns none, once the cap is reached. */
const COUNT_CALL = `INSERT INTO jev_usage (day, calls) VALUES (?1, 1)
  ON CONFLICT (day) DO UPDATE SET calls = calls + 1 WHERE calls < ?2
  RETURNING calls`;

/**
 * Whether this request may spend one paid Jev call: under the per-IP rate (INTENT_LIMIT binding) and under the
 * global daily cap (JEV_DAILY_LIMIT, counted in D1). Anything missing or broken means no.
 */
export async function allowPaidCall(env: Env, headers: Headers): Promise<boolean> {
  const cap = Number(env.JEV_DAILY_LIMIT);
  if (!env.INTENT_LIMIT || !env.DB || !Number.isInteger(cap) || cap <= 0) return false;
  try {
    // Per-IP first, so one caller over its rate costs no database write and none of the daily cap.
    const { success } = await env.INTENT_LIMIT.limit({ key: await clientKey(env, headers) });
    if (!success) return false;
    const day = new Date().toISOString().slice(0, 10);
    return (await env.DB.prepare(COUNT_CALL).bind(day, cap).first()) !== null;
  } catch (err) {
    console.warn(`[jev] limit check failed, staying offline: ${err instanceof Error ? err.message : String(err)}`);
    return false;
  }
}
