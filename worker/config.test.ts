import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";

/** wrangler.jsonc has only whole-line comments and trailing commas. */
const config = JSON.parse(
  readFileSync(`${import.meta.dir}/../wrangler.jsonc`, "utf8")
    .replace(/^\s*\/\/.*$/gm, "")
    .replace(/,(\s*[}\]])/g, "$1"),
) as { ratelimits: { name: string; namespace_id: string; simple: { limit: number; period: number } }[]; vars: Record<string, string> };

test("production limits", () => {
  expect(config.ratelimits.map((r) => [r.name, r.simple.limit, r.simple.period])).toEqual([
    ["INTENT_LIMIT", 30, 60],
    ["SAVE_LIMIT", 100, 60],
    ["AGENT_LIMIT", 30, 60],
  ]);
  // Separate counters.
  expect(new Set(config.ratelimits.map((r) => r.namespace_id)).size).toBe(config.ratelimits.length);
  expect(config.vars.JEV_DAILY_LIMIT).toBe("2500");
  expect(config.vars.SAVED_RETENTION_DAYS).toBe("90");
  expect(config.vars.SIMULATE_LATENCY).toBe("false");
});
