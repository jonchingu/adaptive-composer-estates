import { describe, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { readFileSync } from "node:fs";
import { type EstateSale, formatSale } from "@/lib/estate/buying";
import { LISTINGS } from "@/lib/estate/fixtures";
import type { Env } from "./env";
import { onError } from "./http";
import { listings } from "./routes/listings";
import { Hono } from "hono";

const api = new Hono<{ Bindings: Env }>().route("/", listings).onError(onError);

/** Runs a migration file statement by statement (older Bun runs only the first of a script). */
function migrate(db: Database, name: string) {
  const sql = readFileSync(`${import.meta.dir}/../migrations/${name}.sql`, "utf8")
    .split("\n")
    .filter((line) => !line.trimStart().startsWith("--"))
    .join("\n");
  for (const statement of sql.split(/;\s*\n/)) if (statement.trim()) db.run(statement);
}

/** The parts of D1 the listings repo uses, over real SQLite with the real migrations. */
function d1Env(): Env {
  const db = new Database(":memory:");
  migrate(db, "0005_listings");
  migrate(db, "0006_seed_listings");
  migrate(db, "0007_agent_listings");
  migrate(db, "0008_listing_photos");
  const DB = {
    prepare: (sql: string) => ({
      bind: (...args: (string | number)[]) => ({
        first: async () => db.query(sql).get(...args) ?? null,
        all: async () => ({ results: db.query(sql).all(...args) }),
      }),
    }),
  } as unknown as D1Database;
  return { DB, ESTATES_SOURCE: "d1" } as Env;
}

const fixturesEnv = { ESTATES_SOURCE: "fixtures" } as Env;

const get = async (env: Env, path: string) => {
  const res = await api.request(path, {}, env);
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
};

describe.each([
  ["d1", d1Env],
  ["fixtures", () => fixturesEnv],
] as const)("GET /api/listings (%s)", (_name, envFor) => {
  test("lists every listing, newest first, flagged as sample data", async () => {
    const { status, body } = await get(envFor(), "/");
    expect(status).toBe(200);
    const rows = body.listings as { id: string; updated: string; sample: boolean }[];
    expect(rows).toHaveLength(LISTINGS.length);
    expect(rows.map((r) => r.updated)).toEqual([...rows.map((r) => r.updated)].sort().reverse());
    expect(body.sample).toBe(true);
    expect(rows.every((r) => r.sample)).toBe(true);
  });

  test("narrows by deal and district", async () => {
    const sale = (await get(envFor(), "/?deal=sale")).body.listings as { deal: string }[];
    expect(sale.length).toBe(LISTINGS.filter((l) => l.deal === "sale").length);
    expect(sale.every((l) => l.deal === "sale")).toBe(true);
    const district = (await get(envFor(), `/?district=${encodeURIComponent("大埔")}`)).body.listings as { district: string }[];
    expect(district.map((l) => l.district)).toEqual(["大埔", "大埔"]);
  });

  test("rejects an unknown filter value", async () => {
    expect((await get(envFor(), "/?deal=lease")).status).toBe(400);
  });

  test("a sale comes with its buying page, written copy and past sales", async () => {
    const { status, body } = await get(envFor(), "/harbour-plaza");
    expect(status).toBe(200);
    const buying = body.buying as {
      title: string;
      primaryNet: string;
      area: string;
      sales: EstateSale[];
    };
    expect(buying.title).toBe("大角咀港灣豪庭 1 房，中層開揚靚裝，叫價 $608 萬");
    expect(buying.primaryNet).toBe("34校網(九龍城區)");
    expect(buying.area).toBe("大角咀");
    expect(buying.sales).toHaveLength(6);
    expect(buying.sales[0]).toEqual({
      date: "24/09/2026",
      address: "港灣豪庭 2期C 領凱 11座 16樓 LB室",
      price: "$1,043.8萬",
      area: "1005呎/--呎",
      psf: "$10386/--",
    });
  });

  test("a sale without written copy gets generated copy and no sales", async () => {
    const buying = (await get(envFor(), "/tai-po-centre")).body.buying as { area: string; primaryNet: string; sales: unknown[] };
    expect(buying.area).toBe("太和");
    expect(buying.primaryNet).toBe("大埔區校網");
    expect(buying.sales).toEqual([]);
  });

  test("a rent listing has no buying page; an unknown id is 404", async () => {
    expect((await get(envFor(), "/sha-tin-villa")).body.buying).toBeNull();
    expect((await get(envFor(), "/nope")).status).toBe(404);
  });
});

test("D1 and the fixtures serve the same listings", async () => {
  const strip = (body: Record<string, unknown>) => JSON.stringify(body);
  expect(strip((await get(d1Env(), "/")).body)).toBe(strip((await get(fixturesEnv, "/")).body));
  for (const id of ["harbour-plaza", "kowloon-tong", "wetland-3"]) {
    expect(strip((await get(d1Env(), `/${id}`)).body)).toBe(strip((await get(fixturesEnv, `/${id}`)).body));
  }
});

test("formatSale leaves unknown area and unit price as --", () => {
  expect(formatSale({ development: "x", date: "2026-01-02", address: "A", priceWan: 500, sqft: null, source: "s", sample: true })).toEqual({
    date: "02/01/2026",
    address: "A",
    price: "$500萬",
    area: "--呎/--呎",
    psf: "$--/--",
  });
});
