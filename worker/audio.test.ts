import { describe, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { readFileSync } from "node:fs";
import type { Env } from "./env";
import { MAX_AUDIO_BYTES } from "./audio/repo";
import { parseRange } from "./routes/audio";
import "./test-glob";

const { app } = await import("./app");

const TOKEN = "a".repeat(32) + "-agent";

function migrate(db: Database, name: string) {
  const sql = readFileSync(`${import.meta.dir}/../migrations/${name}.sql`, "utf8")
    .split("\n")
    .map((line) => line.replace(/\s--\s.*$/, ""))
    .filter((line) => !line.trimStart().startsWith("--"))
    .join("\n");
  for (const statement of sql.split(/;\s*\n/)) if (statement.trim()) db.run(statement);
}

function setup() {
  const db = new Database(":memory:");
  migrate(db, "0012_audio_sessions");
  const statement = (sql: string, args: (string | number | null)[] = []) => ({
    bind: (...next: (string | number | null)[]) => statement(sql, next),
    first: async () => db.query(sql).get(...args) ?? null,
    all: async () => ({ results: db.query(sql).all(...args) }),
    run: async () => ({ meta: db.query(sql).run(...args) }),
  });
  const files = new Map<string, Uint8Array>();
  const bucket = {
    put: async (key: string, body: ReadableStream | Uint8Array) =>
      void files.set(key, body instanceof Uint8Array ? body : new Uint8Array(await new Response(body).arrayBuffer())),
    get: async (key: string, opts?: { range?: { offset: number; length: number } }) => {
      const all = files.get(key);
      if (!all) return null;
      const bytes = opts?.range ? all.slice(opts.range.offset, opts.range.offset + opts.range.length) : all;
      return { body: new Response(bytes).body };
    },
    delete: async (keys: string | string[]) => {
      for (const key of [keys].flat()) files.delete(key);
    },
  };
  const env = {
    DB: { prepare: (sql: string) => statement(sql) } as unknown as D1Database,
    PHOTOS: bucket as unknown as R2Bucket,
    ESTATES_SOURCE: "d1",
    AGENT_TOKEN: TOKEN,
    AGENT_LIMIT: { limit: async () => ({ success: true }) },
  } as unknown as Env;

  const call = async (path: string, init: { method?: string; body?: BodyInit; json?: unknown; token?: string | null; headers?: Record<string, string> } = {}) => {
    const token = init.token === undefined ? TOKEN : init.token;
    const res = await app.request(
      `/api/audio${path}`,
      {
        method: init.method ?? "GET",
        headers: {
          ...(token === null ? {} : { authorization: `Bearer ${token}` }),
          ...(init.json === undefined ? {} : { "content-type": "application/json" }),
          ...init.headers,
        },
        body: init.json === undefined ? init.body : JSON.stringify(init.json),
      },
      env,
    );
    const isJson = res.headers.get("content-type")?.startsWith("application/json");
    return {
      status: res.status,
      headers: res.headers,
      body: (isJson ? await res.json() : {}) as Record<string, never> & { session: Record<string, never>; sessions: unknown[] },
      bytes: isJson ? null : new Uint8Array(await res.arrayBuffer()),
    };
  };
  const upload = (bytes = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])) =>
    call("/sessions?name=Tsuen%20Wan%20VO&fileName=vo.mp4&duration=12.5&sampleRate=48000", {
      method: "POST",
      body: bytes,
      headers: { "content-type": "video/mp4", "content-length": String(bytes.length), "x-author": encodeURIComponent("陳小姐") },
    });
  return { call, upload, files };
}

describe("/api/audio", () => {
  test("needs the team token", async () => {
    const { call, upload } = setup();
    expect((await call("/sessions", { token: null })).status).toBe(401);
    expect((await call("/sessions", { token: "b".repeat(40) })).status).toBe(401);
    expect((await upload()).status).toBe(201);
  });

  test("creates a session, stores the original in R2, and gets it back", async () => {
    const { call, upload, files } = setup();
    const made = await upload();
    expect(made.status).toBe(201);
    const s = made.body.session;
    expect(s).toMatchObject({ name: "Tsuen Wan VO", createdBy: "陳小姐", duration: 12.5, sampleRate: 48000, originalBytes: 10, originalType: "video/mp4" });
    expect(files.get(`audio/${s.id}/original`)?.length).toBe(10);
    expect((await call(`/sessions/${s.id}`)).body.session.id).toBe(s.id);
    expect((await call("/sessions")).body.sessions).toHaveLength(1);
    expect((await call("/sessions/" + "0".repeat(32))).status).toBe(404);
  });

  test("saves slices and subtitles, and records who saved", async () => {
    const { call, upload } = setup();
    const { id } = (await upload()).body.session;
    const slices = { phrases: [{ s: 0, e: 1.2, syl: [0, 0.4, 0.8] }] };
    const subtitles = { script: "你好", sentences: [{ s: 0, e: 1.2, text: "你好", conf: 0.92, words: [{ s: 0, e: 0.6, w: "你", conf: 0.9 }] }] };
    const one = await call(`/sessions/${id}`, { method: "PATCH", json: { slices }, headers: { "x-author": "Ann" } });
    expect(one.status).toBe(200);
    const two = await call(`/sessions/${id}`, { method: "PATCH", json: { subtitles, name: "Renamed" }, headers: { "x-author": "Bo" } });
    expect(two.body.session).toMatchObject({ slices, subtitles, name: "Renamed", updatedBy: "Bo", createdBy: "陳小姐" });
    expect((await call(`/sessions/${id}`, { method: "PATCH", json: { report: {} } })).status).toBe(400);
  });

  test("stores the cleaned WAV and serves ranges", async () => {
    const { call, upload, files } = setup();
    const { id } = (await upload()).body.session;
    const wav = new Uint8Array([9, 8, 7, 6]);
    const put = await call(`/sessions/${id}/cleaned`, { method: "PUT", body: wav, headers: { "content-type": "audio/wav", "content-length": "4" } });
    expect(put.body.session).toMatchObject({ hasCleaned: true, cleanedBytes: 4 });
    expect(files.has(`audio/${id}/cleaned.wav`)).toBe(true);
    const part = await call(`/sessions/${id}/original`, { headers: { range: "bytes=2-4" } });
    expect(part.status).toBe(206);
    expect(part.headers.get("content-range")).toBe("bytes 2-4/10");
    expect([...part.bytes!]).toEqual([3, 4, 5]);
    expect((await call(`/sessions/${id}/original`, { headers: { range: "bytes=20-" } })).status).toBe(416);
    expect([...(await call(`/sessions/${id}/cleaned`)).bytes!]).toEqual([9, 8, 7, 6]);
  });

  test("refuses files over the cap before storing anything", async () => {
    const { call, files } = setup();
    const res = await call("/sessions", {
      method: "POST",
      body: new Uint8Array([1]),
      headers: { "content-type": "audio/mpeg", "content-length": String(MAX_AUDIO_BYTES + 1) },
    });
    expect(res.status).toBe(413);
    expect(files.size).toBe(0);
    expect((await call("/sessions")).body.sessions).toHaveLength(0);
  });

  test("refuses non-audio uploads", async () => {
    const { call } = setup();
    const res = await call("/sessions", { method: "POST", body: "x", headers: { "content-type": "text/html", "content-length": "1" } });
    expect(res.status).toBe(415);
  });

  test("delete removes the row and both R2 objects", async () => {
    const { call, upload, files } = setup();
    const { id } = (await upload()).body.session;
    await call(`/sessions/${id}/cleaned`, { method: "PUT", body: new Uint8Array([1]), headers: { "content-type": "audio/wav", "content-length": "1" } });
    expect(files.size).toBe(2);
    expect((await call(`/sessions/${id}`, { method: "DELETE" })).status).toBe(204);
    expect(files.size).toBe(0);
    expect((await call(`/sessions/${id}`)).status).toBe(404);
  });
});

describe("parseRange", () => {
  test("reads the three forms", () => {
    expect(parseRange(undefined, 10)).toBeNull();
    expect(parseRange("bytes=0-", 10)).toEqual({ offset: 0, length: 10 });
    expect(parseRange("bytes=-3", 10)).toEqual({ offset: 7, length: 3 });
    expect(parseRange("bytes=5-99", 10)).toEqual({ offset: 5, length: 5 });
    expect(parseRange("bytes=9-2", 10)).toBe("bad");
  });
});
