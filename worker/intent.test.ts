import { afterAll, beforeAll, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { Database } from "bun:sqlite";
import { readFileSync } from "node:fs";
import { TypeSafeClient } from "@typesafe-ai/sdk";
import { questions } from "@/lib/jev/questions";
import { neutralSignals } from "@/lib/jev/types";
import type { Env } from "./env";
import { intent, MAX_INTENT_BODY } from "./routes/intent";

const SECRET = "proxy-test-".padEnd(32, "x");
const migration = readFileSync(`${import.meta.dir}/../migrations/0003_jev_usage.sql`, "utf8");

/** The parts of D1 the cap uses, over real SQLite, so the SQL itself is under test. */
function d1() {
  const db = new Database(":memory:");
  db.run(migration);
  const binding = {
    prepare: (sql: string) => ({ bind: (...args: (string | number)[]) => ({ first: async () => db.query(sql).get(...args) ?? null }) }),
  } as unknown as D1Database;
  return { binding, calls: () => (db.query("SELECT SUM(calls) AS n FROM jev_usage").get() as { n: number | null }).n ?? 0 };
}

/** A rate limiting binding that allows `limit` per key and remembers the keys. */
function limiter(limit: number) {
  const seen = new Map<string, number>();
  const binding: RateLimit = {
    limit: async ({ key }) => {
      seen.set(key, (seen.get(key) ?? 0) + 1);
      return { success: seen.get(key)! <= limit };
    },
  };
  return { binding, keys: () => [...seen.keys()] };
}

function setup({ perIp = 100, cap = "100", over = {} as Partial<Env> } = {}) {
  const db = d1();
  const rate = limiter(perIp);
  const env = { DB: db.binding, INTENT_LIMIT: rate.binding, JEV_DAILY_LIMIT: cap, ...over } as Env;
  return { env, db, rate };
}

/** What Jev would answer, built from the offline model's neutral values. Only the shape matters here. */
function jevAnswers() {
  const s = neutralSignals();
  const answers = Object.fromEntries(
    Object.keys(questions).map((k) => {
      const value = (s as Record<string, unknown>)[k];
      const choice = typeof value === "object" && value && "value" in value ? value.value : "note";
      return [k, { choice, confidence: 1, probabilities: {}, score: 0, noul: 0 }];
    }),
  );
  return { model: "jev-test", answers };
}

let upstream = 0;
let phrase = 0;
/** Never the same twice, so the route's cache doesn't answer for the limiter. */
const unique = () => `water the plants ${++phrase}`;

function post(env: Env, { text = unique(), headers = {} as Record<string, string>, body = JSON.stringify({ text }) } = {}) {
  return intent.request("/", { method: "POST", body, headers: { "content-type": "application/json", ...headers } }, env);
}
const source = async (res: Response | Promise<Response>) => ((await (await res).json()) as { source?: string }).source;

const saved = { key: process.env.TYPESAFE_API_KEY, mock: process.env.USE_MOCK };
const spies: { mockRestore: () => void }[] = [];
beforeAll(() => {
  process.env.TYPESAFE_API_KEY = "test-only-not-a-real-key";
  process.env.USE_MOCK = "false";
  spies.push(
    spyOn(TypeSafeClient.prototype, "systemOne").mockImplementation((async () => {
      upstream++;
      return jevAnswers();
    }) as never),
    spyOn(console, "info").mockImplementation(() => {}),
    spyOn(console, "warn").mockImplementation(() => {}),
  );
});
beforeEach(() => void (upstream = 0));
afterAll(() => {
  spies.forEach((s) => s.mockRestore());
  for (const [name, value] of [
    ["TYPESAFE_API_KEY", saved.key],
    ["USE_MOCK", saved.mock],
  ] as const) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
});

const from = (ip: string) => ({ "cf-connecting-ip": ip });

describe("/api/intent limits", () => {
  test("normal use reaches Jev and is counted", async () => {
    const { env, db } = setup();
    expect(await source(post(env, { headers: from("203.0.113.1") }))).toBe("jev");
    expect(upstream).toBe(1);
    expect(db.calls()).toBe(1);
  });

  test("a cached phrase costs nothing", async () => {
    const { env, db } = setup({ perIp: 1 });
    const text = unique();
    expect(await source(post(env, { text }))).toBe("jev");
    expect(await source(post(env, { text }))).toBe("jev");
    expect(upstream).toBe(1);
    expect(db.calls()).toBe(1);
  });

  test("over the per-IP limit: offline answer, no upstream call, nothing off the daily cap", async () => {
    const { env, db } = setup({ perIp: 2 });
    for (let i = 0; i < 2; i++) await post(env, { headers: from("203.0.113.1") });
    const res = await post(env, { headers: from("203.0.113.1") });
    expect(res.status).toBe(200);
    expect(await source(res)).toBe("mock");
    expect(upstream).toBe(2);
    expect(db.calls()).toBe(2);
    expect(await source(post(env, { headers: from("203.0.113.2") }))).toBe("jev");
  });

  test("daily cap holds across IPs, and resets the next day", async () => {
    const { env, db } = setup({ cap: "3" });
    const results = [];
    for (let i = 0; i < 6; i++) results.push(await source(post(env, { headers: from(`198.51.100.${i}`) })));
    expect(results).toEqual(["jev", "jev", "jev", "mock", "mock", "mock"]);
    expect(upstream).toBe(3);
    expect(db.calls()).toBe(3);

    const tomorrow = spyOn(Date.prototype, "toISOString").mockImplementation(() => "2999-01-01T00:00:00.000Z");
    try {
      expect(await source(post(env))).toBe("jev");
    } finally {
      tomorrow.mockRestore();
    }
  });

  test("no upstream call when a limit is missing, unreadable or broken", async () => {
    const broken = async () => {
      throw new Error("no such table: jev_usage");
    };
    const cases: Partial<Env>[] = [
      { INTENT_LIMIT: undefined },
      { DB: undefined },
      { INTENT_LIMIT: { limit: broken } },
      { DB: { prepare: () => ({ bind: () => ({ first: broken }) }) } as unknown as D1Database },
      ...["0", "-1", "1.5", "lots", "", undefined].map((cap) => ({ JEV_DAILY_LIMIT: cap as string })),
    ];
    for (const over of cases) expect(await source(post(setup({ over }).env))).toBe("mock");
    expect(upstream).toBe(0);
  });
});

describe("/api/intent client address", () => {
  const spoofed = (n: number) => ({ "x-forwarded-for": `10.0.0.${n}`, "x-real-ip": `10.0.0.${n}`, "true-client-ip": `10.0.0.${n}` });

  test("forwarded headers from a direct caller change nothing", async () => {
    for (const PROXY_SECRET of [undefined, SECRET]) {
      const { env, rate } = setup({ perIp: 1, over: { PROXY_SECRET } });
      for (let i = 0; i < 4; i++)
        await post(env, { headers: { ...from("203.0.113.9"), ...spoofed(i), ...(i % 2 ? { "x-proxy-secret": `${SECRET}y` } : {}) } });
      expect(rate.keys()).toEqual(["203.0.113.9"]);
    }
  });

  test("a short or empty PROXY_SECRET is never trusted", async () => {
    for (const secret of ["short", ""]) {
      const { env, rate } = setup({ over: { PROXY_SECRET: secret } });
      await post(env, { headers: { ...from("203.0.113.9"), ...spoofed(1), "x-proxy-secret": secret } });
      expect(rate.keys()).toEqual(["203.0.113.9"]);
    }
  });

  test("the proxy's secret lets it name the visitor", async () => {
    const { env, rate } = setup({ over: { PROXY_SECRET: SECRET } });
    const proxied = { ...from("76.76.21.1"), "x-proxy-secret": SECRET };
    await post(env, { headers: { ...proxied, "x-forwarded-for": "192.0.2.5, 76.76.21.1" } });
    await post(env, { headers: proxied });
    expect(rate.keys()).toEqual(["192.0.2.5", "76.76.21.1"]);
  });

  test("IPv6 addresses count by /64", async () => {
    const { env, rate } = setup();
    for (const ip of ["2001:db8:1:2::1", "2001:0DB8:0001:0002:ffff:ffff:ffff:ffff", "2001:db8::1"]) await post(env, { headers: from(ip) });
    expect(rate.keys()).toEqual(["2001:db8:1:2", "2001:db8:0:0"]);
  });
});

describe("/api/intent request checks", () => {
  test("only application/json is accepted", async () => {
    const { env } = setup();
    const body = JSON.stringify({ text: unique() });
    for (const type of ["text/plain", "text/plain;application/json", "application/x-www-form-urlencoded", "application/jsonp", ""]) {
      const res = await intent.request("/", { method: "POST", body, headers: { "content-type": type } }, env);
      expect(res.status).toBe(415);
    }
    expect((await intent.request("/", { method: "POST" }, env)).status).toBe(415);
    expect(upstream).toBe(0);
    expect((await post(env, { headers: { "content-type": "Application/JSON; charset=utf-8" } })).status).toBe(200);
    expect(upstream).toBe(1);
  });

  test("an oversized body is refused, with or without Content-Length", async () => {
    const { env } = setup();
    const body = JSON.stringify({ text: unique(), pad: "x".repeat(MAX_INTENT_BODY) });
    expect((await post(env, { body })).status).toBe(413);
    expect((await post(env, { body, headers: { "content-length": String(body.length) } })).status).toBe(413);
    expect(upstream).toBe(0);
  });

  test("the longest allowed text still fits, however it is escaped", async () => {
    const { env } = setup();
    // Control characters are six bytes each in JSON.
    expect((await post(env, { text: `a${"\u0001".repeat(1998)}b` })).status).toBe(200);
    expect(upstream).toBe(1);
  });
});
