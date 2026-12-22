import { describe, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { readFileSync } from "node:fs";
import type { ListingDraft } from "@/lib/agent/draft";
import type { AgentListing } from "@/lib/agent/types";
import type { Env } from "./env";
import { cleanPhoto, sniff } from "./photos/image";
import { photosRepo } from "./photos/repo";
import { summaryOf } from "./agent/repo";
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
  for (const name of ["0005_listings", "0006_seed_listings", "0007_agent_listings", "0008_listing_photos"]) migrate(db, name);
  const statement = (sql: string, args: (string | number | null)[] = []) => ({
    bind: (...next: (string | number | null)[]) => statement(sql, next),
    first: async () => db.query(sql).get(...args) ?? null,
    all: async () => ({ results: db.query(sql).all(...args) }),
    run: async () => ({ meta: db.query(sql).run(...args) }),
  });
  let writes = 0;
  const files = new Map<string, Uint8Array>();
  const bucket = {
    put: async (key: string, bytes: Uint8Array) => void files.set(key, bytes),
    get: async (key: string) => (files.has(key) ? { body: new Response(files.get(key)).body } : null),
    delete: async (keys: string | string[]) => {
      for (const key of [keys].flat()) files.delete(key);
    },
  };
  const env = {
    DB: { prepare: (sql: string) => statement(sql) } as unknown as D1Database,
    PHOTOS: bucket as unknown as R2Bucket,
    ESTATES_SOURCE: "d1",
    AGENT_TOKEN: TOKEN,
    AGENT_LIMIT: { limit: async () => ({ success: ++writes <= 30 }) },
    ...overrides,
  } as Env;

  const call = async (
    path: string,
    init: { method?: string; body?: unknown; token?: string | null; type?: string; headers?: Record<string, string> } = {},
  ) => {
    const token = init.token === undefined ? TOKEN : init.token;
    const raw = init.body instanceof Uint8Array;
    const res = await app.request(
      `/api${path}`,
      {
        method: init.method ?? "GET",
        headers: {
          ...(token === null ? {} : { authorization: `Bearer ${token}` }),
          ...(init.body === undefined ? {} : { "content-type": init.type ?? "application/json" }),
          ...init.headers,
        },
        body:
          init.body === undefined
            ? undefined
            : raw || typeof init.body === "string"
              ? (init.body as BodyInit)
              : JSON.stringify(init.body),
      },
      env,
    );
    const json = res.headers.get("content-type")?.startsWith("application/json");
    const bytes = json ? null : new Uint8Array(await res.arrayBuffer());
    return { status: res.status, headers: res.headers, body: (json ? await res.json() : {}) as Record<string, never>, bytes };
  };
  return { db, env, call, files };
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

  test("the demo rows are not the agent's: not listed, loaded or editable", async () => {
    const { call } = setup();
    expect(((await call("/agent/listings")).body.listings as AgentListing[]).length).toBe(0);
    expect((await call("/agent/listings/wetland-3")).status).toBe(404);
    expect((await call("/agent/listings/wetland-3", { method: "PATCH", body: { status: "hidden" } })).status).toBe(404);
    expect(await publicIds(call)).toContain("wetland-3");
  });

  test("a repeated create with the same key returns the first listing", async () => {
    const { call } = setup();
    const key = "k".repeat(8) + "-0123456789";
    const first = await call("/agent/listings", { method: "POST", body: { draft, key } });
    const again = await call("/agent/listings", { method: "POST", body: { draft, key } });
    expect(first.status).toBe(201);
    expect(again.status).toBe(200);
    expect((again.body.listing as AgentListing).id).toBe((first.body.listing as AgentListing).id);
    expect(((await call("/agent/listings")).body.listings as AgentListing[]).length).toBe(1);
    // Without a key, or with a new one, it is a new listing.
    expect((await call("/agent/listings", { method: "POST", body: { draft, key: `${key}x` } })).status).toBe(201);
    expect((await call("/agent/listings", { method: "POST", body: { draft, key: "short" } })).status).toBe(400);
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
    const { id } = (await post({ draft })).body.listing as AgentListing;
    expect((await call(`/agent/listings/${id}`, { method: "PATCH", body: {} })).status).toBe(400);
    expect((await call("/agent/listings/nope", { method: "PATCH", body: { status: "hidden" } })).status).toBe(404);
    expect((await call("/agent/listings/nope")).status).toBe(404);
  });

  test("writes are rate limited, reads are not, and nothing is written without a limiter", async () => {
    const { call } = setup();
    const { id } = (await call("/agent/listings", { method: "POST", body: { draft } })).body.listing as AgentListing;
    for (let i = 0; i < 29; i++)
      expect((await call(`/agent/listings/${id}`, { method: "PATCH", body: { status: "published" } })).status).toBe(200);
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

/** Hand-built images: real headers, a tiny body, and the metadata a phone would add. */
const bytes = (...parts: (number[] | string)[]) =>
  new Uint8Array(parts.flatMap((p) => (typeof p === "string" ? [...p].map((c) => c.charCodeAt(0)) : p)));
const be16 = (n: number) => [n >> 8, n & 0xff];
const be32 = (n: number) => [n >>> 24, (n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];
const le32 = (n: number) => [n & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff, n >>> 24];
const GPS = "GPSLatitude 22.3193 GPSLongitude 114.1694";

function jpeg({ exif = true, width = 1600, height = 1200 } = {}) {
  const exifBody = bytes("Exif\0\0", GPS);
  return bytes(
    [0xff, 0xd8],
    [0xff, 0xe0, ...be16(16)], "JFIF\0", [1, 1, 0, 0, 1, 0, 1, 0, 0],
    exif ? [0xff, 0xe1, ...be16(2 + exifBody.length), ...exifBody] : [],
    [0xff, 0xfe, ...be16(2 + 7)], "comment",
    [0xff, 0xc0, ...be16(17), 8, ...be16(height), ...be16(width), 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1],
    [0xff, 0xda, ...be16(12), 3, 1, 0, 2, 0x11, 3, 0x11, 0, 0x3f, 0], [1, 2, 3, 4],
    [0xff, 0xd9],
  );
}

function pngChunk(name: string, data: Uint8Array) {
  return bytes(be32(data.length), name, [...data], [0, 0, 0, 0]);
}
function png() {
  return bytes(
    [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
    [...pngChunk("IHDR", bytes(be32(800), be32(600), [8, 2, 0, 0, 0]))],
    [...pngChunk("tEXt", bytes("Comment\0", GPS))],
    [...pngChunk("eXIf", bytes(GPS))],
    [...pngChunk("IDAT", bytes([1, 2, 3]))],
    [...pngChunk("IEND", new Uint8Array())],
  );
}

function webp() {
  const chunk = (name: string, data: number[]) => [...bytes(name, le32(data.length), data), ...(data.length & 1 ? [0] : [])];
  const body = [
    ...chunk("VP8X", [0x08 | 0x04, 0, 0, 0, ...[639 & 0xff, 639 >> 8, 0], ...[479 & 0xff, 479 >> 8, 0]]),
    ...chunk("VP8 ", [0, 0, 0, 0x9d, 0x01, 0x2a, 640 & 0xff, 640 >> 8, 480 & 0xff, 480 >> 8]),
    ...chunk("EXIF", [...bytes(GPS)]),
    ...chunk("XMP ", [...bytes("<x:xmpmeta>", GPS, "</x:xmpmeta>")]),
  ];
  return bytes("RIFF", le32(4 + body.length), "WEBP", body);
}

const text = (b: Uint8Array) => new TextDecoder("latin1").decode(b);

describe("photo checks", () => {
  test("reads the real type and size, and strips GPS and other metadata", () => {
    for (const [file, type, width, height] of [
      [jpeg(), "image/jpeg", 1600, 1200],
      [png(), "image/png", 800, 600],
      [webp(), "image/webp", 640, 480],
    ] as const) {
      expect(text(file)).toContain("GPSLatitude");
      const clean = cleanPhoto(file)!;
      expect(clean).toMatchObject({ type, width, height });
      expect(text(clean.bytes)).not.toContain("GPS");
      expect(text(clean.bytes)).not.toContain("comment");
      expect(sniff(clean.bytes)).toBe(type);
    }
    // The WebP's flags no longer promise EXIF or XMP, and its size is right.
    const cleanWebp = cleanPhoto(webp())!.bytes;
    expect(cleanWebp[20] & 0x0c).toBe(0);
    expect(new DataView(cleanWebp.buffer).getUint32(4, true)).toBe(cleanWebp.length - 8);
    expect(text(cleanPhoto(png())!.bytes)).toContain("IEND");
  });

  test("refuses anything else, however it is named", () => {
    const svg = bytes('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
    const html = bytes("<!doctype html><script>alert(1)</script>");
    const gif = bytes("GIF89a", [1, 0, 1, 0, 0, 0, 0]);
    const truncated = jpeg().slice(0, 40);
    const huge = jpeg({ width: 20_000 });
    for (const file of [svg, html, gif, truncated, huge, new Uint8Array()]) expect(cleanPhoto(file)).toBeNull();
  });

  test("a JPEG ends at its end-of-image marker: pictures a phone appends after it, with their own EXIF, go", () => {
    const main = jpeg({ exif: false });
    const mpf = bytes("MPF\0", [0, 0, 0, 0]);
    const icc = bytes("ICC_PROFILE\0", [1, 1, 9, 9]);
    const file = bytes(
      [...main.subarray(0, 2)],
      [0xff, 0xe2, ...be16(2 + icc.length), ...icc],
      [0xff, 0xe2, ...be16(2 + mpf.length), ...mpf],
      [...main.subarray(2)],
      [...jpeg()], // the appended preview, EXIF and GPS included
    );
    expect(text(file)).toContain("GPS");
    const clean = cleanPhoto(file)!.bytes;
    expect(text(clean)).not.toContain("GPS");
    expect(text(clean)).not.toContain("MPF");
    expect(text(clean)).toContain("ICC_PROFILE");
    expect([...clean.subarray(-2)]).toEqual([0xff, 0xd9]);
  });

  test("a progressive JPEG keeps every scan, and drops metadata between them", () => {
    const base = jpeg({ exif: false });
    const eoi = base.length - 2;
    const exifBody = bytes("Exif\0\0", GPS);
    const file = bytes(
      [...base.subarray(0, eoi)],
      [0xff, 0xe1, ...be16(2 + exifBody.length), ...exifBody],
      [0xff, 0xc4, ...be16(2 + 3), 0, 1, 2], // a table before the next scan
      [0xff, 0xda, ...be16(8), 1, 1, 0, 0, 0x3f, 0], [5, 0xff, 0x00, 6, 0xff, 0xd0, 7],
      [0xff, 0xd9],
    );
    const clean = cleanPhoto(file)!.bytes;
    expect(text(clean)).not.toContain("GPS");
    // Both scans and their data, stuffed bytes and restart markers included.
    expect([...clean.subarray(-12)]).toEqual([0, 0x3f, 0, 5, 0xff, 0x00, 6, 0xff, 0xd0, 7, 0xff, 0xd9]);
    expect(text(clean)).toContain(text(bytes([1, 2, 3, 4])));
  });
});

describe("photo upload", () => {
  const upload = (call: ReturnType<typeof setup>["call"], body: Uint8Array, type = "image/jpeg", token?: string | null) =>
    call("/agent/photos", { method: "POST", body, type, token });

  test("stores a cleaned copy under a random key and returns its id", async () => {
    const { call, files, db } = setup();
    const res = await upload(call, jpeg());
    expect(res.status).toBe(201);
    const photo = res.body.photo as { id: string; width: number; height: number };
    expect(photo).toMatchObject({ width: 1600, height: 1200 });
    expect(photo.id).toMatch(/^[0-9a-f]{32}$/);
    expect([...files.keys()]).toEqual([`photos/${photo.id}`]);
    expect(text(files.get(`photos/${photo.id}`)!)).not.toContain("GPS");
    expect(db.query("SELECT listing_id, type FROM listing_photos").all()).toEqual([{ listing_id: null, type: "image/jpeg" }]);
  });

  test("refuses other types, a mismatched header, big files, no token and no bucket", async () => {
    const { call, files } = setup({ ADMIN_TOKEN: "b".repeat(40) });
    const svg = bytes('<svg xmlns="http://www.w3.org/2000/svg"/>');
    expect((await upload(call, svg, "image/svg+xml")).status).toBe(415);
    expect((await upload(call, svg, "image/jpeg")).status).toBe(415);
    expect((await upload(call, bytes("<html></html>"), "text/html")).status).toBe(415);
    expect((await upload(call, jpeg(), "image/png")).status).toBe(415);
    expect((await upload(call, jpeg(), "multipart/form-data")).status).toBe(415);
    const big = new Uint8Array(3 * 1024 * 1024 + 1);
    big.set(jpeg());
    expect((await upload(call, big)).status).toBe(413);
    for (const token of [null, "wrong", "b".repeat(40)]) expect((await upload(call, jpeg(), "image/jpeg", token)).status).toBe(401);
    expect(files.size).toBe(0);
    expect((await upload(setup({ PHOTOS: undefined }).call, jpeg())).status).toBe(503);
  });

  test("uploads count against the write limit", async () => {
    const { call } = setup();
    for (let i = 0; i < 30; i++) expect((await upload(call, jpeg())).status).toBe(201);
    expect((await upload(call, jpeg())).status).toBe(429);
  });

  test("caps the photos waiting to be saved", async () => {
    const { call, db } = setup();
    db.run(
      `INSERT INTO listing_photos (id, type, bytes, width, height, created_at) VALUES ${Array.from({ length: 100 }, (_, i) => `('${i.toString(16).padStart(32, "0")}', 'image/jpeg', 1, 1, 1, ${Date.now()})`).join(", ")}`,
    );
    expect((await upload(call, jpeg())).status).toBe(409);
  });
});

describe("listing photos", () => {
  async function withPhotos(n = 3) {
    const t = setup();
    const ids: string[] = [];
    for (let i = 0; i < n; i++) ids.push(((await t.call("/agent/photos", { method: "POST", body: jpeg(), type: "image/jpeg" })).body.photo as { id: string }).id);
    return { ...t, ids };
  }

  test("are saved in order with the listing, cover first, and served while it is published", async () => {
    const { call, ids } = await withPhotos();
    const created = await call("/agent/listings", { method: "POST", body: { draft, photos: [ids[2], ids[0], ids[1]] } });
    expect(created.status).toBe(201);
    const listing = created.body.listing as AgentListing;
    expect(listing.photos).toEqual([ids[2], ids[0], ids[1]]);

    const card = ((await call("/listings", { token: null })).body.listings as AgentListing[]).find((l) => l.id === listing.id)!;
    expect(card.photos).toEqual([ids[2], ids[0], ids[1]]);
    expect(((await call(`/listings/${listing.id}`, { token: null })).body.listing as AgentListing).photos?.[0]).toBe(ids[2]);

    const served = await call(`/photos/${ids[2]}`, { token: null });
    expect(served.status).toBe(200);
    expect(served.headers.get("content-type")).toBe("image/jpeg");
    expect(served.headers.get("cache-control")).toBe("public, no-cache");
    expect(served.headers.get("x-content-type-options")).toBe("nosniff");
    expect(sniff(served.bytes!)).toBe("image/jpeg");
    expect((await call(`/photos/${ids[2]}`, { token: null, headers: { "if-none-match": `"${ids[2]}"` } })).status).toBe(304);
  });

  test("an upload not yet saved with a listing, or a hidden listing's photo, is not public", async () => {
    const { call, ids } = await withPhotos(2);
    expect((await call(`/photos/${ids[0]}`, { token: null })).status).toBe(404);
    // The agent can still see it.
    expect((await call(`/agent/photos/${ids[0]}`)).status).toBe(200);
    expect((await call(`/agent/photos/${ids[0]}`, { token: null })).status).toBe(401);

    const { id } = (await call("/agent/listings", { method: "POST", body: { draft, photos: ids } })).body.listing as AgentListing;
    await call(`/agent/listings/${id}`, { method: "PATCH", body: { status: "hidden" } });
    const hidden = await call(`/photos/${ids[0]}`, { token: null });
    expect(hidden.status).toBe(404);
    expect(hidden.headers.get("cache-control")).toBe("no-store");
    // A browser that already has the photo is refused too.
    expect((await call(`/photos/${ids[0]}`, { token: null, headers: { "if-none-match": `"${ids[0]}"` } })).status).toBe(404);
    expect((await call(`/agent/photos/${ids[0]}`)).status).toBe(200);
    for (const bad of ["../secrets", "x".repeat(32), ids[0].toUpperCase()]) expect((await call(`/photos/${bad}`, { token: null })).status).toBe(404);
  });

  test("reordering keeps the files; a photo left out is deleted, row and file", async () => {
    const { call, ids, files, db } = await withPhotos();
    const { id } = (await call("/agent/listings", { method: "POST", body: { draft, photos: ids } })).body.listing as AgentListing;
    const patched = await call(`/agent/listings/${id}`, { method: "PATCH", body: { photos: [ids[1], ids[0]] } });
    expect((patched.body.listing as AgentListing).photos).toEqual([ids[1], ids[0]]);
    expect(files.has(`photos/${ids[2]}`)).toBe(false);
    expect(db.query("SELECT COUNT(*) AS n FROM listing_photos").get()).toEqual({ n: 2 });
    expect((await call(`/photos/${ids[2]}`, { token: null })).status).toBe(404);
    // Editing the text alone leaves the photos as they are.
    const edited = await call(`/agent/listings/${id}`, { method: "PATCH", body: { draft: { ...draft, price: 650 } } });
    expect((edited.body.listing as AgentListing).photos).toEqual([ids[1], ids[0]]);
  });

  test("a bad photo id refuses the new listing before it is made, so a retry with the same key still saves the photos", async () => {
    const { call, ids, db } = await withPhotos(1);
    const key = "k".repeat(20);
    const bad = await call("/agent/listings", { method: "POST", body: { draft, photos: [ids[0], "f".repeat(32)], key } });
    expect(bad.status).toBe(400);
    expect(db.query("SELECT COUNT(*) AS n FROM listings WHERE sample = 0").get()).toEqual({ n: 0 });
    const good = await call("/agent/listings", { method: "POST", body: { draft, photos: ids, key } });
    expect(good.status).toBe(201);
    expect((good.body.listing as AgentListing).photos).toEqual(ids);
    // The repeat returns that listing, photos and all.
    const again = await call("/agent/listings", { method: "POST", body: { draft, photos: ids, key } });
    expect(again.status).toBe(200);
    expect((again.body.listing as AgentListing).photos).toEqual(ids);
  });

  test("the agent's own photo route is never cached or run as a page", async () => {
    const { call, ids } = await withPhotos(1);
    const res = await call(`/agent/photos/${ids[0]}`);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(res.headers.get("content-security-policy")).toBe("default-src 'none'; sandbox");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
  });

  test("a bad photo id creates nothing, and a retry with the same key attaches the photos", async () => {
    const { call, ids, db } = await withPhotos(2);
    const count = () => (db.query("SELECT COUNT(*) AS n FROM listings WHERE id LIKE 'agent-%'").get() as { n: number }).n;
    const before = count();
    const bad = await call("/agent/listings", { method: "POST", body: { draft, photos: ["f".repeat(32)], key: "retry-key-0000001" } });
    expect(bad.status).toBe(400);
    expect(count()).toBe(before);
    // A listing saved without photos under a key (an earlier attempt), then retried with photos.
    const first = await call("/agent/listings", { method: "POST", body: { draft, key: "retry-key-0000002" } });
    expect(first.status).toBe(201);
    const retry = await call("/agent/listings", { method: "POST", body: { draft, key: "retry-key-0000002", photos: ids } });
    expect(retry.status).toBe(200);
    expect((retry.body.listing as AgentListing).photos).toEqual(ids);
    expect(count()).toBe(before + 1);
  });

  test("refuses unknown ids, another listing's photos, repeats and more than 10", async () => {
    const { call, ids } = await withPhotos(2);
    const { id: first } = (await call("/agent/listings", { method: "POST", body: { draft, photos: [ids[0]] } })).body.listing as AgentListing;
    const { id: second } = (await call("/agent/listings", { method: "POST", body: { draft } })).body.listing as AgentListing;
    const patch = (photos: string[]) => call(`/agent/listings/${second}`, { method: "PATCH", body: { photos } });
    expect((await patch(["f".repeat(32)])).status).toBe(400);
    expect((await patch([ids[0]])).status).toBe(400);
    expect((await patch([ids[1], ids[1]])).status).toBe(400);
    expect((await patch(Array.from({ length: 11 }, (_, i) => i.toString(16).padStart(32, "0")))).status).toBe(400);
    expect((await patch(["not-an-id"])).status).toBe(400);
    expect(((await call(`/agent/listings/${first}`)).body.listing as AgentListing).photos).toEqual([ids[0]]);
  });

  test("the daily sweep deletes uploads never saved, and photos whose listing is gone", async () => {
    const { call, ids, files, db, env } = await withPhotos(2);
    const { id } = (await call("/agent/listings", { method: "POST", body: { draft, photos: [ids[0]] } })).body.listing as AgentListing;
    const later = Date.now() + 25 * 3_600_000;
    expect(await photosRepo(env.DB, env.PHOTOS!).sweep(later)).toBe(1);
    expect([...files.keys()]).toEqual([`photos/${ids[0]}`]);
    // A deleted listing's photos go back to unattached (ON DELETE SET NULL in D1) and are swept too.
    db.run("UPDATE listing_photos SET listing_id = NULL WHERE listing_id = ?", [id]);
    expect(await photosRepo(env.DB, env.PHOTOS!).sweep(later)).toBe(1);
    expect(files.size).toBe(0);
  });
});

describe("deleting a listing", () => {
  test("removes the listing, its photos' rows and files, and its public page", async () => {
    const t = setup();
    const ids: string[] = [];
    for (let i = 0; i < 2; i++) ids.push(((await t.call("/agent/photos", { method: "POST", body: jpeg(), type: "image/jpeg" })).body.photo as { id: string }).id);
    const { id } = (await t.call("/agent/listings", { method: "POST", body: { draft, photos: ids } })).body.listing as AgentListing;
    const { id: other } = (await t.call("/agent/listings", { method: "POST", body: { draft } })).body.listing as AgentListing;

    const res = await t.call(`/agent/listings/${id}`, { method: "DELETE" });
    expect(res.status).toBe(204);
    expect(t.files.size).toBe(0);
    expect(t.db.query("SELECT COUNT(*) AS n FROM listing_photos").get()).toEqual({ n: 0 });
    expect((await t.call(`/agent/listings/${id}`)).status).toBe(404);
    expect((await t.call(`/listings/${id}`, { token: null })).status).toBe(404);
    expect((await t.call(`/photos/${ids[0]}`, { token: null })).status).toBe(404);
    expect(((await t.call("/agent/listings")).body.listings as AgentListing[]).map((l) => l.id)).toEqual([other]);
    // A second delete finds nothing.
    expect((await t.call(`/agent/listings/${id}`, { method: "DELETE" })).status).toBe(404);
  });

  test("needs the token, leaves demo rows alone and counts against the write limit", async () => {
    const t = setup();
    const { id } = (await t.call("/agent/listings", { method: "POST", body: { draft } })).body.listing as AgentListing;
    expect((await t.call(`/agent/listings/${id}`, { method: "DELETE", token: null })).status).toBe(401);
    expect((await t.call(`/agent/listings/${id}`, { method: "DELETE", token: "wrong" })).status).toBe(401);
    const demo = t.db.query("SELECT id FROM listings WHERE sample = 1 LIMIT 1").get() as { id: string };
    expect((await t.call(`/agent/listings/${demo.id}`, { method: "DELETE" })).status).toBe(404);
    expect(t.db.query("SELECT COUNT(*) AS n FROM listings WHERE id = ?").get(demo.id)).toEqual({ n: 1 });
    for (let i = 0; i < 40; i++) await t.call("/agent/listings/nope", { method: "DELETE" });
    expect((await t.call(`/agent/listings/${id}`, { method: "DELETE" })).status).toBe(429);
    expect((await t.call(`/agent/listings/${id}`)).status).toBe(200);
  });

  test("works without photo storage", async () => {
    const t = setup({ PHOTOS: undefined });
    const { id } = (await t.call("/agent/listings", { method: "POST", body: { draft } })).body.listing as AgentListing;
    expect((await t.call(`/agent/listings/${id}`, { method: "DELETE" })).status).toBe(204);
  });
});

describe("public summary", () => {
  test("each copy line ends as a sentence instead of running on", () => {
    expect(summaryOf("大角咀港灣豪庭放盤。\n- 樓層：高層\n- 景觀／座向：內園景\n資料由代理提供。")).toBe(
      "大角咀港灣豪庭放盤。樓層：高層。景觀／座向：內園景。資料由代理提供。",
    );
  });
});
