import { Hono, type Context } from "hono";
import { createMiddleware } from "hono/factory";
import { z } from "zod";
import { limitAgentWrites } from "../agent-limit";
import { audioRepo, MAX_AUDIO_BYTES } from "../audio/repo";
import { requireAgent } from "../auth";
import type { AppEnv } from "../env";
import { capBody, HttpError, jsonOnly } from "../http";

/** Slices of a long file with every syllable, plus word-level subtitles, stay well under this. */
const MAX_JSON = 4 * 1024 * 1024;

const needsStorage = createMiddleware<AppEnv>(async (c, next) => {
  if (c.env.ESTATES_SOURCE === "fixtures") throw new HttpError(503, "Audio sessions need the database");
  if (!c.env.PHOTOS) throw new HttpError(503, "Audio storage is not set up");
  await next();
  c.header("cache-control", "no-store");
});

const repo = (c: Context<AppEnv>) => audioRepo(c.env.DB, c.env.PHOTOS!);

/** Who saved: the name the page asks for once. The token is shared, so this is a label, not an identity. */
const author = (c: Context<AppEnv>) => {
  let raw = c.req.header("x-author") ?? "";
  try {
    raw = decodeURIComponent(raw);
  } catch {
    /* keep it as sent */
  }
  return raw.replace(/[\u0000-\u001f]/g, "").trim().slice(0, 60) || "team";
};

const numberOrNull = (v: string | undefined) => {
  const n = v === undefined ? NaN : Number(v);
  return Number.isFinite(n) && n >= 0 ? n : null;
};

const AUDIO_TYPE = /^(audio|video)\/[\w.+-]+$/;

/**
 * Streams the request body into R2 at `key`. The declared length is required and capped, and a
 * FixedLengthStream (Workers) makes R2 refuse a body that is longer or shorter than declared.
 */
async function streamTo(c: Context<AppEnv>, key: string, type: string) {
  const length = Number(c.req.header("content-length"));
  if (!Number.isInteger(length) || length <= 0) throw new HttpError(400, "Content-Length is required");
  if (length > MAX_AUDIO_BYTES) throw new HttpError(413, "Audio files are limited to 200 MB");
  const body = c.req.raw.body;
  if (!body) throw new HttpError(400, "No file");
  const Fixed = (globalThis as { FixedLengthStream?: new (n: number) => TransformStream }).FixedLengthStream;
  const stream = Fixed ? body.pipeThrough(new Fixed(length)) : body;
  await c.env.PHOTOS!.put(key, stream, { httpMetadata: { contentType: type } });
  return length;
}

const patchSchema = z
  .object({
    name: z.string().trim().min(1).max(200).optional(),
    duration: z.number().nonnegative().optional(),
    sampleRate: z.number().int().positive().optional(),
    slices: z.unknown().optional(),
    subtitles: z.unknown().optional(),
    settings: z.unknown().optional(),
  })
  .strict();

/** `bytes=a-b`, `bytes=a-` or `bytes=-n` against a file of `size` bytes; null when absent or not satisfiable. */
export function parseRange(header: string | undefined, size: number): { offset: number; length: number } | null | "bad" {
  if (!header) return null;
  const m = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!m || (m[1] === "" && m[2] === "")) return "bad";
  let start: number, end: number;
  if (m[1] === "") {
    const n = Number(m[2]);
    if (n === 0) return "bad";
    start = Math.max(0, size - n);
    end = size - 1;
  } else {
    start = Number(m[1]);
    end = m[2] === "" ? size - 1 : Math.min(Number(m[2]), size - 1);
  }
  if (start >= size || end < start) return "bad";
  return { offset: start, length: end - start + 1 };
}

/**
 * The Audio slicer's team sessions (page: /tools/audio). Every route needs `Authorization: Bearer <AGENT_TOKEN>`;
 * writes count against AGENT_LIMIT. `x-author` names who saved.
 *
 *   GET    /api/audio/sessions                  → { sessions }   newest change first, without slices or subtitles
 *   POST   /api/audio/sessions?name&fileName&duration&sampleRate   body: the audio or video file → 201 { session }
 *   GET    /api/audio/sessions/:id              → { session }    with slices, subtitles and settings
 *   PATCH  /api/audio/sessions/:id              { name?, duration?, sampleRate?, slices?, subtitles?, settings? } → { session }
 *   PUT    /api/audio/sessions/:id/cleaned      body: the cleaned WAV → { session }
 *   GET    /api/audio/sessions/:id/original     the file, with Range support
 *   GET    /api/audio/sessions/:id/cleaned      the cleaned WAV, with Range support
 *   DELETE /api/audio/sessions/:id              → 204; the row and its files are gone
 */
export const audio = new Hono<AppEnv>()
  .use("*", requireAgent, needsStorage)
  .get("/sessions", async (c) => c.json({ sessions: await repo(c).list() }))
  .post("/sessions", limitAgentWrites, async (c) => {
    const type = c.req.header("content-type")?.split(";")[0].trim().toLowerCase() ?? "";
    if (!AUDIO_TYPE.test(type)) return c.json({ error: "Send an audio or video file" }, 415);
    const fileName = (c.req.query("fileName") ?? "").slice(0, 200) || null;
    const name = (c.req.query("name") ?? "").trim().slice(0, 200) || fileName || "Untitled";
    const session = await repo(c).create(
      { name, author: author(c), fileName, type, duration: numberOrNull(c.req.query("duration")), sampleRate: numberOrNull(c.req.query("sampleRate")) },
      (key) => streamTo(c, key, type),
    );
    return c.json({ session }, 201);
  })
  .get("/sessions/:id", async (c) => {
    const session = await repo(c).get(c.req.param("id"));
    if (!session) throw new HttpError(404, "Not found");
    return c.json({ session });
  })
  .patch("/sessions/:id", jsonOnly, limitAgentWrites, capBody(MAX_JSON), async (c) => {
    const patch = patchSchema.parse(await c.req.json());
    const id = c.req.param("id");
    if (!(await repo(c).get(id))) throw new HttpError(404, "Not found");
    return c.json({ session: await repo(c).update(id, patch, author(c)) });
  })
  .put("/sessions/:id/cleaned", limitAgentWrites, async (c) => {
    const type = c.req.header("content-type")?.split(";")[0].trim().toLowerCase();
    if (type !== "audio/wav" && type !== "audio/x-wav") return c.json({ error: "Send the cleaned WAV" }, 415);
    const id = c.req.param("id");
    if (!(await repo(c).get(id))) throw new HttpError(404, "Not found");
    return c.json({ session: await repo(c).setCleaned(id, author(c), (key) => streamTo(c, key, "audio/wav")) });
  })
  .get("/sessions/:id/:which{original|cleaned}", async (c) => {
    const which = c.req.param("which") as "original" | "cleaned";
    const file = await repo(c).file(c.req.param("id"), which);
    if (!file) throw new HttpError(404, "Not found");
    const range = parseRange(c.req.header("range"), file.bytes);
    const headers: Record<string, string> = {
      "content-type": file.type,
      "accept-ranges": "bytes",
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'; sandbox",
    };
    if (range === "bad") return c.body(null, 416, { ...headers, "content-range": `bytes */${file.bytes}` });
    const object = await c.env.PHOTOS!.get(file.key, range ? { range } : undefined);
    if (!object) throw new HttpError(404, "Not found");
    if (!range) return c.body(object.body, 200, { ...headers, "content-length": String(file.bytes) });
    return c.body(object.body, 206, {
      ...headers,
      "content-length": String(range.length),
      "content-range": `bytes ${range.offset}-${range.offset + range.length - 1}/${file.bytes}`,
    });
  })
  .delete("/sessions/:id", limitAgentWrites, async (c) => {
    await repo(c).remove(c.req.param("id"));
    return c.body(null, 204);
  });
