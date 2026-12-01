import { describe, expect, spyOn, test } from "bun:test";
import { Database } from "bun:sqlite";
import { readFileSync } from "node:fs";
import type { Env } from "./env";
import { DAY_MS, purgeSaved } from "./estates/retention";
import "./test-glob";

const { estates, MAX_SAVED_BODY } = await import("./routes/estates");
const { onError } = await import("./http");
const { Hono } = await import("hono");
const api = new Hono<{ Bindings: Env }>().route("/", estates).onError(onError);

const migration = (name: string) => readFileSync(`${import.meta.dir}/../migrations/${name}.sql`, "utf8");

/** One statement at a time: older Bun runs only the first of a script. */
function migrate(db: Database, ...names: string[]) {
  for (const name of names) for (const sql of migration(name).replace(/--.*$/gm, "").split(/;\s*$/m)) if (sql.trim()) db.run(sql);
}

/** The parts of D1 the saved set uses, over real SQLite with the real migrations. */
function d1() {
  const db = new Database(":memory:");
  migrate(db, "0001_init", "0002_seed_fixtures", "0004_saved_last_seen");
  const binding = {
    prepare: (sql: string) => ({
      bind: (...args: (string | number)[]) => ({
        first: async () => db.query(sql).get(...args) ?? null,
        all: async () => ({ results: db.query(sql).all(...args) }),
        run: async () => {
          db.query(sql).run(...args);
          return { meta: { changes: (db.query("SELECT changes() AS n").get() as { n: number }).n } };
        },
      }),
    }),
  } as unknown as D1Database;
  const rows = () => db.query("SELECT * FROM saved ORDER BY client_id, estate_id").all() as Record<string, number | string>[];
  return { db, binding, rows };
}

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

function setup({ perIp = 100, over = {} as Partial<Env> } = {}) {
  const db = d1();
  const rate = limiter(perIp);
  const env = {
    DB: db.binding,
    SAVE_LIMIT: rate.binding,
    ESTATES_SOURCE: "d1",
    SIMULATE_LATENCY: "false",
    SAVED_RETENTION_DAYS: "90",
    ...over,
  } as Env;
  return { env, db, rate };
}

const client = "3f2b8c1e-9a4d-4e7b-8c21-5d6f7a8b9c0d";
const other = "11111111-2222-4333-8444-555555555555";

const read = (env: Env, id: string | null = client) => api.request("/saved", { headers: id === null ? {} : { "x-client-id": id } }, env);

function write(
  env: Env,
  { id = client as string | null, estate = "tk", saved = true, headers = {} as Record<string, string>, body = "" } = {},
) {
  return api.request(
    "/saved",
    {
      method: "POST",
      body: body || JSON.stringify({ id: estate, saved }),
      headers: { "content-type": "application/json", ...(id === null ? {} : { "x-client-id": id }), ...headers },
    },
    env,
  );
}

const savedFrom = async (res: Response | Promise<Response>) => ((await (await res).json()) as { saved: string[] }).saved;

describe("/api/estates/saved", () => {
  test("a UUID client saves, reads and unsaves", async () => {
    const { env, db } = setup();
    expect(await savedFrom(write(env))).toEqual(["tk"]);
    expect(await savedFrom(read(env))).toEqual(["tk"]);
    expect(await savedFrom(read(env, other))).toEqual([]);
    expect(await savedFrom(write(env, { saved: false }))).toEqual([]);
    expect(db.rows()).toHaveLength(0);
  });

  test("missing or malformed client ids are refused, reading and writing", async () => {
    const { env, db } = setup();
    for (const id of [null, "", "anon", "abc", `${client}x`, `x${client}`, client.replaceAll("-", ""), "z".repeat(36)]) {
      expect((await read(env, id)).status).toBe(400);
      expect((await write(env, { id })).status).toBe(400);
    }
    expect(db.rows()).toHaveLength(0);
  });

  test("over the limit: 429 with a message, nothing written, reads unaffected", async () => {
    const { env, db, rate } = setup({ perIp: 2 });
    const headers = { "cf-connecting-ip": "203.0.113.1", "x-forwarded-for": "10.0.0.1" };
    await write(env, { headers });
    await write(env, { headers, estate: "tk", saved: true, id: other });
    // A fresh id doesn't get a fresh allowance.
    const res = await write(env, { headers, id: crypto.randomUUID() });
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBe("60");
    expect(((await res.json()) as { error: string }).error).toContain("Too many saves");
    expect(db.rows()).toHaveLength(2);
    expect(rate.keys()).toEqual(["203.0.113.1"]);
    expect((await read(env)).status).toBe(200);
    expect((await write(env, { headers: { "cf-connecting-ip": "203.0.113.2" } })).status).toBe(200);
  });

  test("D1 storage without a limiter refuses writes", async () => {
    const warn = spyOn(console, "warn").mockImplementation(() => {});
    const { env, db } = setup({ over: { SAVE_LIMIT: undefined } });
    expect((await write(env)).status).toBe(503);
    expect(db.rows()).toHaveLength(0);
    warn.mockRestore();
  });

  test("fixtures storage (the Vercel function) saves with no limiter and no database", async () => {
    const { env } = setup({ over: { SAVE_LIMIT: undefined, DB: undefined, ESTATES_SOURCE: "fixtures" } });
    const id = crypto.randomUUID();
    expect(await savedFrom(write(env, { id }))).toEqual(["tk"]);
    expect(await savedFrom(read(env, id))).toEqual(["tk"]);
  });

  test("writes must be small JSON", async () => {
    const { env, db } = setup();
    for (const type of ["text/plain", "application/x-www-form-urlencoded", ""])
      expect((await write(env, { headers: { "content-type": type } })).status).toBe(415);
    const body = JSON.stringify({ id: "tk", saved: true, pad: "x".repeat(MAX_SAVED_BODY) });
    expect((await write(env, { body })).status).toBe(413);
    expect(db.rows()).toHaveLength(0);
  });
});

describe("saved retention", () => {
  const ago = (days: number) => Date.now() - days * DAY_MS;
  const insert = (db: Database, id: string, created: number, seen: number) =>
    db.query("INSERT INTO saved (client_id, estate_id, created_at, last_seen_at) VALUES (?, 'tk', ?, ?)").run(id, created, seen);

  test("purges only sets unused for longer than the limit", async () => {
    const info = spyOn(console, "info").mockImplementation(() => {});
    const { env, db } = setup();
    insert(db.db, "abandoned", ago(200), ago(91));
    insert(db.db, "old-but-used", ago(200), ago(1));
    insert(db.db, "recent", ago(89), ago(89));
    // Written by the previous Worker after the migration: no last_seen_at.
    insert(db.db, "no-last-seen", ago(1), 0);
    await purgeSaved(env);
    expect(db.rows().map((r) => r.client_id)).toEqual(["no-last-seen", "old-but-used", "recent"]);
    info.mockRestore();
  });

  test("reading a set keeps it alive, writing last_seen_at at most once a day", async () => {
    const { env, db } = setup();
    insert(db.db, client, ago(200), ago(89));
    await read(env);
    const first = db.rows()[0].last_seen_at as number;
    expect(first).toBeGreaterThan(ago(1));
    await read(env);
    expect(db.rows()[0].last_seen_at).toBe(first);
    await purgeSaved(env);
    expect(db.rows()).toHaveLength(1);
  });

  test("0 or an unreadable age deletes nothing", async () => {
    for (const age of ["0", "-1", "soon", "", "1.5"]) {
      const { env, db } = setup({ over: { SAVED_RETENTION_DAYS: age } });
      insert(db.db, "ancient", 1, 1);
      await purgeSaved(env);
      expect(db.rows()).toHaveLength(1);
    }
  });

  test("the migration gives existing rows a fresh period", () => {
    const db = new Database(":memory:");
    migrate(db, "0001_init", "0002_seed_fixtures");
    db.query("INSERT INTO saved (client_id, estate_id, created_at) VALUES ('c', 'tk', 1)").run();
    migrate(db, "0004_saved_last_seen");
    expect((db.query("SELECT last_seen_at AS t FROM saved").get() as { t: number }).t).toBeGreaterThan(ago(1));
  });
});
