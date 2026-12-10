import { Database } from "bun:sqlite";
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { MIN_ADMIN_TOKEN_LENGTH } from "./auth";
import type { Env } from "./env";
import "./test-glob";

const { app } = await import("./app");

type Row = { price: number; spec: string; area: string; facts: string };

const TOKEN = "test-only-".padEnd(MIN_ADMIN_TOKEN_LENGTH, "x");
const migration = (name: string) => readFileSync(`${import.meta.dir}/../migrations/${name}.sql`, "utf8");

/** The parts of D1 that review uses, over real SQLite with the real migrations. A batch is one transaction. */
function d1() {
  const db = new Database(":memory:");
  for (const name of ["0001_init", "0002_seed_fixtures", "0009_estate_changes"])
    for (const sql of migration(name).replace(/--.*$/gm, "").split(/;\s*$/m)) if (sql.trim()) db.run(sql);
  type Args = (string | number | null)[];
  const statement = (sql: string, args: Args = []) => {
    const run = () => {
      db.query(sql).run(...args);
      return { meta: { changes: (db.query("SELECT changes() AS n").get() as { n: number }).n } };
    };
    return {
      bind: (...next: Args) => statement(sql, next),
      first: async () => db.query(sql).get(...args) ?? null,
      all: async () => ({ results: db.query(sql).all(...args) }),
      run: async () => run(),
      runNow: run,
    };
  };
  const binding = {
    prepare: (sql: string) => statement(sql),
    batch: async (list: ReturnType<typeof statement>[]) => db.transaction(() => list.map((s) => s.runNow()))(),
  } as unknown as D1Database;
  db.run("INSERT INTO sources (id, kind, name, status, created_at, updated_at) VALUES ('s1', 'text', 'list.txt', 'done', 0, 0)");
  return { db, binding };
}

function setup() {
  const { db, binding } = d1();
  const env = { DB: binding, FILES: {}, INGEST: {}, ADMIN_TOKEN: TOKEN } as unknown as Env;
  const call = async (path: string, method = "POST", body?: unknown) => {
    const res = await app.request(
      `/api/ingest${path}`,
      {
        method,
        headers: { authorization: `Bearer ${TOKEN}`, "content-type": "application/json" },
        body: body ? JSON.stringify(body) : undefined,
      },
      env,
    );
    return { status: res.status, body: (await res.json()) as Record<string, unknown> };
  };
  const observe = (field: string, value: string | number, key: string | null = null, estate = "tk") =>
    (
      db
        .query(
          `INSERT INTO observations (source_id, estate_id, estate_name, field, key, value, confidence, created_at)
           VALUES ('s1', ?, 'x', ?, ?, ?, 0.5, 0) RETURNING id`,
        )
        .get(estate, field, key, JSON.stringify(value)) as { id: number }
    ).id;
  const estate = () => {
    const row = db.query("SELECT price, spec, area, facts FROM estates WHERE id = 'tk'").get() as Row;
    return { ...row, facts: JSON.parse(row.facts) as { k: string; v: string }[] };
  };
  const status = (id: number) => (db.query("SELECT status FROM observations WHERE id = ?").get(id) as { status: string }).status;
  const apply = async (id: number) => expect((await call(`/observations/${id}/apply`)).status).toBe(200);
  const undo = (id: number) => call(`/observations/${id}/undo`);
  return { db, call, observe, estate, status, apply, undo };
}

describe("undoing an applied observation", () => {
  test.each([
    ["price", 1234],
    ["spec", "9房 · 999呎"],
    ["area", "新區"],
  ])("restores the previous %s", async (field, value) => {
    const t = setup();
    const before = t.estate();
    const id = t.observe(field, value);
    await t.apply(id);
    expect<unknown>(t.estate()[field as "price"]).toBe(value);

    expect(await t.undo(id)).toEqual({ status: 200, body: { id, status: "pending" } });
    expect(t.estate()).toEqual(before);
    expect(t.status(id)).toBe("pending");
  });

  test("restores a replaced fact in its old place", async () => {
    const t = setup();
    const before = t.estate();
    const id = t.observe("fact", "changed", before.facts[0].k);
    await t.apply(id);
    expect((await t.undo(id)).status).toBe(200);
    expect(t.estate()).toEqual(before);
  });

  test("removes a fact the estate didn't have", async () => {
    const t = setup();
    const before = t.estate();
    const id = t.observe("fact", "2031", "Brand new label");
    await t.apply(id);
    expect((await t.undo(id)).status).toBe(200);
    expect(t.estate()).toEqual(before);
  });

  test("refuses when a later change touched the same field, until that one is undone", async () => {
    const t = setup();
    const before = t.estate();
    const first = t.observe("price", 1000);
    const second = t.observe("price", 2000);
    await t.apply(first);
    await t.apply(second);

    const refused = await t.undo(first);
    expect(refused).toEqual({ status: 409, body: { error: `Observation ${second} changed this field later; undo it first` } });
    expect(t.estate().price).toBe(2000);
    expect(t.status(first)).toBe("applied");

    expect((await t.undo(second)).status).toBe(200);
    expect(t.estate().price).toBe(1000);
    expect((await t.undo(first)).status).toBe(200);
    expect(t.estate()).toEqual(before);
  });

  test("refuses a later change that set the same value", async () => {
    const t = setup();
    const first = t.observe("price", 1000);
    const second = t.observe("price", 1000);
    await t.apply(first);
    await t.apply(second);
    expect((await t.undo(first)).status).toBe(409);
  });

  test("changes to other fields, facts and estates don't block it", async () => {
    const t = setup();
    const id = t.observe("fact", "a", "One");
    await t.apply(id);
    for (const other of [t.observe("fact", "b", "Two"), t.observe("price", 1000), t.observe("fact", "c", "One", otherEstate(t.db))])
      await t.apply(other);

    expect((await t.undo(id)).status).toBe(200);
    expect(t.estate().facts.map((f) => f.k)).not.toContain("One");
    expect(t.estate().facts).toContainEqual({ k: "Two", v: "b" });
    expect(t.estate().price).toBe(1000);
  });

  test("refuses when the value was changed outside review", async () => {
    const t = setup();
    const price = t.observe("price", 1000);
    const fact = t.observe("fact", "a", "One");
    await t.apply(price);
    await t.apply(fact);
    t.db.run("UPDATE estates SET price = 5, facts = '[]' WHERE id = 'tk'");

    for (const id of [price, fact]) expect((await t.undo(id)).status).toBe(409);
    expect(t.estate().price).toBe(5);
    expect(t.estate().facts).toEqual([]);
  });

  test("refuses a change applied before changes were recorded", async () => {
    const t = setup();
    const id = t.observe("price", 1000);
    t.db.run("UPDATE observations SET status = 'applied' WHERE id = ?", [id]);
    const res = await t.undo(id);
    expect(res.status).toBe(409);
    expect(res.body.error).toContain("No record");
  });

  test("only an applied observation can be undone, and only once", async () => {
    const t = setup();
    const id = t.observe("price", 1000);
    expect((await t.undo(id)).status).toBe(409);
    await t.apply(id);
    expect((await t.undo(id)).status).toBe(200);
    expect((await t.undo(id)).status).toBe(409);
    expect((await t.undo(999)).status).toBe(404);
  });

  test("an applied observation can't be applied again, rejected or reassigned", async () => {
    const t = setup();
    const id = t.observe("price", 1000);
    await t.apply(id);
    expect((await t.call(`/observations/${id}/apply`)).status).toBe(409);
    expect((await t.call(`/observations/${id}/reject`)).status).toBe(409);
    expect((await t.call(`/observations/${id}/assign`, "POST", { estate_id: "tk" })).status).toBe(409);
    expect(t.status(id)).toBe("applied");
  });

  test("the history keeps every apply and undo, even after the observation is deleted", async () => {
    const t = setup();
    const price = t.estate().price;
    const id = t.observe("price", 1000);
    await t.apply(id);
    await t.undo(id);
    await t.apply(id);
    await t.undo(id);
    t.db.run("DELETE FROM observations WHERE id = ?", [id]);

    const { body } = await t.call("/changes?estate_id=tk", "GET");
    const changes = body.changes as Record<string, unknown>[];
    expect(changes).toHaveLength(2);
    for (const c of changes) {
      expect(c).toMatchObject({ observation_id: id, source_id: "s1", old_value: JSON.stringify(price), new_value: "1000" });
      expect(c.undone_at).toBeNumber();
    }
    expect((await t.call("/changes", "GET")).body.changes).toHaveLength(2);
    expect((await t.call("/changes?estate_id=nope", "GET")).body.changes).toEqual([]);
  });
});

function otherEstate(db: Database) {
  return (db.query("SELECT id FROM estates WHERE id <> 'tk' LIMIT 1").get() as { id: string }).id;
}
