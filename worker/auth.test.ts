import { afterAll, beforeAll, describe, expect, spyOn, test } from "bun:test";
import { MIN_ADMIN_TOKEN_LENGTH } from "./auth";
import type { Env } from "./env";

// import.meta.glob is Vite-only. Give the premade templates an empty map (they render instead), then load the app.
Bun.plugin({
  name: "no-vite-glob",
  setup(build) {
    build.onLoad({ filter: /worker\/estates\/templates\.ts$/ }, async ({ path }) => {
      // Transpiled here because older Bun parses a plugin's "ts" contents as JavaScript.
      const js = new Bun.Transpiler({ loader: "ts" }).transformSync(await Bun.file(path).text());
      return { contents: js.replace("import.meta.glob(", "((..._) => ({}))("), loader: "js" };
    });
  },
});
const { app } = await import("./app");
const { vercelApp } = await import("./vercel");

const TOKEN = "test-only-".padEnd(MIN_ADMIN_TOKEN_LENGTH, "x");

/** Any binding access by a refused request is a failure, so these throw instead of pretending to work. */
const untouchable = new Proxy(
  {},
  {
    get: (_target, prop) => {
      throw new Error(`binding used without auth: ${String(prop)}`);
    },
  },
);

const env = (over: Partial<Env> = {}) =>
  ({
    DB: untouchable,
    FILES: untouchable,
    INGEST: untouchable,
    AI: untouchable,
    ESTATES_SOURCE: "fixtures",
    SIMULATE_LATENCY: "false",
    ADMIN_TOKEN: TOKEN,
    ...over,
  }) as Env;

const bearer = (token: string) => ({ authorization: `Bearer ${token}` });

/** Every route the app declares under /api/ingest, so a new one is checked without editing this file. */
const declared = app.routes
  .filter((r) => r.method !== "ALL" && /^\/api\/ingest(\/|$)/.test(r.path))
  .map((r) => ({ method: r.method, path: r.path.replace(/:\w+/g, "1") }));

/** Trailing slashes, encodings and paths no route matches. */
const variants = [
  "/api/ingest",
  "/api/ingest/",
  "/api/ingest//",
  "/api/ingest?x=1",
  "/api/%69ngest",
  "/api/%69ngest/sources",
  "/api/ingest/sources/",
  "/api/ingest/sources/1/",
  "/api/ingest//sources",
  "/api/ingest/observations?status=applied",
  "/api/ingest/not-a-route",
].flatMap((path) => ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"].map((method) => ({ method, path })));

async function expectRefused(headers: Record<string, string>, bindings: Env) {
  expect(declared.length).toBeGreaterThanOrEqual(9);
  for (const { method, path } of [...declared, ...variants]) {
    const res = await app.request(path, { method, headers }, bindings);
    expect(`${method} ${path} ${res.status}`).toBe(`${method} ${path} 401`);
    expect(res.headers.get("www-authenticate")).toBe("Bearer");
    if (method !== "HEAD") expect(await res.json()).toEqual({ error: "Unauthorized" });
  }
}

describe("/api/ingest authentication", () => {
  const logs: unknown[][] = [];
  const spies = (["log", "info", "warn", "error"] as const).map((m) => spyOn(console, m).mockImplementation((...a) => void logs.push(a)));
  afterAll(() => spies.forEach((s) => s.mockRestore()));

  test("no token", () => expectRefused({}, env()));

  test("wrong token", async () => {
    for (const authorization of [
      `Bearer ${TOKEN.slice(0, -1)}y`,
      `Bearer ${TOKEN.slice(0, -1)}`,
      `Bearer ${TOKEN}x`,
      `Bearer ${TOKEN} extra`,
      `Basic ${TOKEN}`,
      TOKEN,
      "Bearer ",
    ])
      await expectRefused({ authorization }, env());
  });

  test("unset secret", async () => {
    await expectRefused(bearer(TOKEN), env({ ADMIN_TOKEN: undefined }));
    await expectRefused(bearer(""), env({ ADMIN_TOKEN: "" }));
    await expectRefused(bearer("undefined"), env({ ADMIN_TOKEN: undefined }));
  });

  test("secret too short, even when it matches", async () => {
    const short = "x".repeat(MIN_ADMIN_TOKEN_LENGTH - 1);
    await expectRefused(bearer(short), env({ ADMIN_TOKEN: short }));
  });

  test("neither token is logged", () => {
    expect(logs.length).toBeGreaterThan(0);
    const text = logs.flat().map(String).join("\n");
    expect(text).not.toContain(TOKEN.slice(0, -1));
    expect(text).not.toContain("x".repeat(MIN_ADMIN_TOKEN_LENGTH - 1));
  });

  test("right token reads", async () => {
    const DB = { prepare: () => ({ all: async () => ({ results: [{ id: "s1" }] }) }) } as unknown as D1Database;
    const res = await app.request("/api/ingest/sources", { headers: bearer(TOKEN) }, env({ DB }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ sources: [{ id: "s1" }] });
  });

  test("right token writes", async () => {
    const sent: unknown[] = [];
    const bindings = env({
      DB: { prepare: () => ({ bind: () => ({ run: async () => ({ meta: { changes: 1 } }) }) }) } as unknown as D1Database,
      INGEST: { send: async (m: unknown) => void sent.push(m) } as unknown as Env["INGEST"],
    });
    // The scheme is case-insensitive.
    const res = await app.request("/api/ingest/s1/rerun", { method: "POST", headers: { authorization: `bearer ${TOKEN}` } }, bindings);
    expect(res.status).toBe(202);
    expect(sent).toEqual([{ sourceId: "s1" }]);
  });

  test("Vercel still answers 503", async () => {
    for (const path of ["/api/ingest", "/api/ingest/", "/api/ingest/sources"])
      expect((await vercelApp.request(path, {}, env({ ADMIN_TOKEN: undefined }))).status).toBe(503);
  });
});

describe("public routes need no token", () => {
  const useMock = process.env.USE_MOCK;
  const realFetch = globalThis.fetch;
  beforeAll(() => {
    process.env.USE_MOCK = "true";
    globalThis.fetch = (async () => Response.json({ stargazers_count: 7 })) as unknown as typeof fetch;
  });
  afterAll(() => {
    if (useMock === undefined) delete process.env.USE_MOCK;
    else process.env.USE_MOCK = useMock;
    globalThis.fetch = realFetch;
  });

  // With no secret at all: the public routes must not depend on it.
  const open = env({ ADMIN_TOKEN: undefined });
  const json = (body: unknown) => ({ method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } });

  test("estate search, detail, templates and saved", async () => {
    const search = await app.request("/api/estates", {}, open);
    expect(search.status).toBe(200);
    const { estates } = (await search.json()) as { estates: Record<string, unknown> };
    const [id] = Object.keys(estates);
    for (const path of [`/api/estates/${id}`, `/api/estates/${id}/plan.svg`, `/api/estates/${id}/map.svg`, "/api/estates/saved"])
      expect((await app.request(path, {}, open)).status).toBe(200);
    expect((await app.request("/api/estates/saved", json({ id, saved: false }), open)).status).toBe(200);
  });

  test("intent", async () => {
    expect((await app.request("/api/intent", json({ text: "buy milk and eggs" }), open)).status).toBe(200);
  });

  test("stars", async () => {
    expect((await app.request("/api/stars", {}, open)).status).toBe(200);
  });
});
