import { describe, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { readFileSync } from "node:fs";
import type { ListingDraft } from "@/lib/agent/draft";
import type { AgentListing } from "@/lib/agent/types";
import type { Env } from "./env";
import "./test-glob";

const { app } = await import("./app");

const TOKEN = "a".repeat(32) + "-agent";

/** Runs a migration file statement by statement (older Bun runs only the first of a script). */
function migrate(db: Database, name: string) {
  const sql = readFileSync(`${import.meta.dir}/../migrations/${name}.sql`, "utf8")
    .split("\n")
    .map((line) => line.replace(/\s--\s.*$/, ""))
    .filter((line) => !line.trimStart().startsWith("--"))
    .join("\n");
  for (const statement of sql.split(/;\s*\n/)) if (statement.trim()) db.run(statement);
}

function setup(overrides: Partial<Env> = {}) {
  const db = new Database(":memory:");
  for (const name of ["0005_listings", "0006_seed_listings", "0007_agent_listings"]) migrate(db, name);
  const statement = (sql: string, args: (string | number | null)[] = []) => ({
    bind: (...next: (string | number | null)[]) => statement(sql, next),
    first: async () => db.query(sql).get(...args) ?? null,
    all: async () => ({ results: db.query(sql).all(...args) }),
    run: async () => db.query(sql).run(...args),
  });
  let writes = 0;
  const env = {
    DB: { prepare: (sql: string) => statement(sql) } as unknown as D1Database,
    ESTATES_SOURCE: "d1",
    AGENT_TOKEN: TOKEN,
    AGENT_LIMIT: { limit: async () => ({ success: ++writes <= 30 }) },
    ...overrides,
  } as Env;

  const call = async (path: string, init: { method?: string; body?: unknown; token?: string | null; type?: string } = {}) => {
    const token = init.token === undefined ? TOKEN : init.token;
    const res = await app.request(
      `/api${path}`,
      {
        method: init.method ?? "GET",
        headers: {
          ...(token === null ? {} : { authorization: `Bearer ${token}` }),
          ...(init.body === undefined ? {} : { "content-type": init.type ?? "application/json" }),
        },
        body: init.body === undefined ? undefined : typeof init.body === "string" ? init.body : JSON.stringify(init.body),
      },
      env,
    );
    return { status: res.status, headers: res.headers, body: (await res.json()) as Record<string, never> };
  };
  return { db, env, call };
}

const draft: ListingDraft = {
  deal: "sale",
  estate: "港灣豪庭",
  block: "3座",
  area: "大角咀",
  district: "九龍",
  kind: "私人屋苑",
  price: 700,
  sqft: 400,
  beds: 2,
  baths: 1,
  halls: 2,
  floor: "",
  view: "內園景",
  tags: ["代理盤", "2房1浴室"],
  features: ["採光充足"],
  angles: ["家庭自住"],
  title: "港灣豪庭3座兩房",
  copy: { zh: "大角咀港灣豪庭放盤。\n- 景觀／座向：內園景", en: "For sale." },
};

const publicIds = async (call: ReturnType<typeof setup>["call"]) =>
  ((await call("/listings", { token: null })).body.listings as { id: string }[]).map((l) => l.id);

describe("agent auth", () => {
  const routes = [
    ["GET", "/agent/listings"],
    ["POST", "/agent/listings"],
    ["GET", "/agent/listings/harbour-plaza"],
    ["PATCH", "/agent/listings/harbour-plaza"],
    ["GET", "/agent/listings/"],
    ["GET", "/agent/anything"],
  ] as const;

  test("every route refuses a missing, wrong or admin token", async () => {
    const { call } = setup({ ADMIN_TOKEN: "b".repeat(40) });
    for (const [method, path] of routes) {
      for (const token of [null, "wrong", `${TOKEN}x`, "b".repeat(40)]) {
        const res = await call(path, { method, token, body: method === "GET" ? undefined : { status: "hidden" } });
        expect([method, path, res.status]).toEqual([method, path, 401]);
        expect(res.headers.get("cache-control")).toBe("no-store");
      }
    }
  });

  test("fails closed while the secret is unset or short", async () => {
    for (const AGENT_TOKEN of [undefined, "", "a".repeat(31)]) {
      const { call } = setup({ AGENT_TOKEN });
      expect((await call("/agent/listings", { token: AGENT_TOKEN || "x" })).status).toBe(401);
    }
  });

  test("the agent token does not open ingestion", async () => {
    expect((await setup({ ADMIN_TOKEN: "b".repeat(40) }).call("/ingest/observations")).status).toBe(401);
  });
});

describe("agent listings", () => {
  test("a published listing reaches the public API as a real row", async () => {
    const { call } = setup();
    const created = await call("/agent/listings", { method: "POST", body: { draft } });
    expect(created.status).toBe(201);
    expect(created.headers.get("cache-control")).toBe("no-store");
    const listing = created.body.listing as AgentListing;
    expect(listing).toMatchObject({
      status: "published",
      title: draft.title,
      name: "港灣豪庭",
      sample: false,
      belowMarket: 0,
      floor: "未提供",
      address: "大角咀 · 港灣豪庭 3座",
    });
    expect(listing.createdAt).toBeGreaterThan(0);
    expect(created.body.draft).toEqual(draft as never);

    expect((await publicIds(call))[0]).toBe(listing.id);
    const detail = await call(`/listings/${listing.id}`, { token: null });
    expect(detail.status).toBe(200);
    const buying = detail.body.buying as { title: string; intro: string; halls: number; primaryNet: string; sales: unknown[] };
    expect(buying).toMatchObject({ title: draft.title, intro: draft.copy.zh, halls: 2, primaryNet: "待核實" });
    // The demo sales for this development belong to the demo listing only.
    expect(buying.sales).toEqual([]);
    expect(JSON.stringify(detail.body)).not.toContain('"angles"');
  });

  test("the sale page shows only the rooms given and no made-up expiry date", async () => {
    const { call } = setup();
    const { id } = (await call("/agent/listings", { method: "POST", body: { draft: { ...draft, halls: null } } })).body.listing as AgentListing;
    const buying = (await call(`/listings/${id}`, { token: null })).body.buying as { halls: number | null; expiresOn: string | null };
    expect(buying.halls).toBeNull();
    expect(buying.expiresOn).toBeNull();
    // The demo rows keep theirs.
    const demo = (await call("/listings/harbour-plaza", { token: null })).body.buying as { halls: number | null; expiresOn: string | null };
    expect(demo.halls).toBe(1);
    expect(demo.expiresOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  test("hiding removes it from the public list and detail, and showing brings it back", async () => {
    const { call } = setup();
    const { id } = (await call("/agent/listings", { method: "POST", body: { draft } })).body.listing as AgentListing;
    const hidden = await call(`/agent/listings/${id}`, { method: "PATCH", body: { status: "hidden" } });
    expect((hidden.body.listing as AgentListing).status).toBe("hidden");
    expect(await publicIds(call)).not.toContain(id);
    expect((await call(`/listings/${id}`, { token: null })).status).toBe(404);
    // Still there for the agent.
    expect(((await call("/agent/listings")).body.listings as AgentListing[]).map((l) => l.id)).toContain(id);
    expect((await call(`/agent/listings/${id}`)).status).toBe(200);
    await call(`/agent/listings/${id}`, { method: "PATCH", body: { status: "published" } });
    expect(await publicIds(call)).toContain(id);
  });

  test("editing replaces the fields and keeps the id, status and creation time", async () => {
    const { call } = setup();
    const before = (await call("/agent/listings", { method: "POST", body: { draft, status: "hidden" } })).body.listing as AgentListing;
    const after = await call(`/agent/listings/${before.id}`, {
      method: "PATCH",
      body: { draft: { ...draft, price: 650, title: "新標題" } },
    });
    expect(after.body.listing).toMatchObject({ id: before.id, price: 650, title: "新標題", status: "hidden", createdAt: before.createdAt });
  });

  test("a seeded row loads as a draft that can be saved again", async () => {
    const { call } = setup();
    const loaded = await call("/agent/listings/wetland-3");
    expect(loaded.body.listing).toMatchObject({ status: "published", title: "Wetland Seasons Park 第 3 期", createdAt: 0, sample: true });
    const saved = await call("/agent/listings/wetland-3", { method: "PATCH", body: { draft: loaded.body.draft } });
    expect(saved.status).toBe(200);
    expect(saved.body.listing).toMatchObject({ sample: true });
  });

  test("rejects bad input", async () => {
    const { call } = setup();
    const post = (body: unknown, type?: string) => call("/agent/listings", { method: "POST", body, type });
    const bad = [
      {},
      { draft: { ...draft, price: 0 } },
      { draft: { ...draft, district: "中環" } },
      { draft: { ...draft, tags: ["1", "2", "3", "4", "5", "6"] } },
      { draft: { ...draft, title: "長".repeat(29) } },
      { draft: { ...draft, estate: "  " } },
      { draft: { ...draft, sample: true } },
      { draft, sample: 1 },
      { draft, status: "deleted" },
    ];
    for (const body of bad) expect((await post(body)).status).toBe(400);
    expect((await post("{not json")).status).toBe(400);
    expect((await post(JSON.stringify({ draft }), "text/plain")).status).toBe(415);
    expect((await post({ draft, pad: "x".repeat(40_000) })).status).toBe(413);
    expect((await call("/agent/listings/wetland-3", { method: "PATCH", body: {} })).status).toBe(400);
    expect((await call("/agent/listings/nope", { method: "PATCH", body: { status: "hidden" } })).status).toBe(404);
    expect((await call("/agent/listings/nope")).status).toBe(404);
  });

  test("writes are rate limited, reads are not, and nothing is written without a limiter", async () => {
    const { call } = setup();
    for (let i = 0; i < 30; i++)
      expect((await call("/agent/listings/wetland-3", { method: "PATCH", body: { status: "published" } })).status).toBe(200);
    const over = await call("/agent/listings", { method: "POST", body: { draft } });
    expect(over.status).toBe(429);
    expect(over.headers.get("retry-after")).toBe("60");
    expect((await call("/agent/listings")).status).toBe(200);

    expect((await setup({ AGENT_LIMIT: undefined }).call("/agent/listings", { method: "POST", body: { draft } })).status).toBe(503);
  });

  test("is unavailable without the database", async () => {
    expect((await setup({ ESTATES_SOURCE: "fixtures" }).call("/agent/listings")).status).toBe(503);
  });
});
