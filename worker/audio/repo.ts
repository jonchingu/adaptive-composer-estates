import { HttpError } from "../http";

/** audio_sessions (migration 0012) and its files in R2. D1 only. */

/** Largest original or cleaned file. */
export const MAX_AUDIO_BYTES = 200 * 1024 * 1024;
export const SESSION_ID = /^[0-9a-f]{32}$/;
export const originalKey = (id: string) => `audio/${id}/original`;
export const cleanedKey = (id: string) => `audio/${id}/cleaned.wav`;

type Row = {
  id: string;
  name: string;
  created_by: string;
  created_at: number;
  updated_by: string;
  updated_at: number;
  duration: number | null;
  sample_rate: number | null;
  original_key: string;
  original_name: string | null;
  original_type: string;
  original_bytes: number;
  cleaned_key: string | null;
  cleaned_bytes: number | null;
  settings: string | null;
  slices: string | null;
  subtitles: string | null;
};

const parse = (s: string | null) => (s == null ? null : (JSON.parse(s) as unknown));

const summary = (r: Row) => ({
  id: r.id,
  name: r.name,
  createdBy: r.created_by,
  createdAt: r.created_at,
  updatedBy: r.updated_by,
  updatedAt: r.updated_at,
  duration: r.duration,
  sampleRate: r.sample_rate,
  originalName: r.original_name,
  originalType: r.original_type,
  originalBytes: r.original_bytes,
  hasCleaned: !!r.cleaned_key,
  cleanedBytes: r.cleaned_bytes,
});

export type AudioSession = ReturnType<typeof summary> & { settings: unknown; slices: unknown; subtitles: unknown };

export type SessionPatch = { name?: string; duration?: number; sampleRate?: number; slices?: unknown; subtitles?: unknown; settings?: unknown };

const COLUMNS: Record<keyof SessionPatch, string> = {
  name: "name",
  duration: "duration",
  sampleRate: "sample_rate",
  slices: "slices",
  subtitles: "subtitles",
  settings: "settings",
};
const JSON_FIELDS = new Set(["slices", "subtitles", "settings"]);

export function audioRepo(db: D1Database, bucket: R2Bucket) {
  const row = (id: string) => db.prepare("SELECT * FROM audio_sessions WHERE id = ?").bind(id).first<Row>();

  return {
    async list() {
      const { results } = await db.prepare("SELECT * FROM audio_sessions ORDER BY updated_at DESC LIMIT 500").bind().all<Row>();
      return results.map(summary);
    },
    async get(id: string): Promise<AudioSession | null> {
      const r = SESSION_ID.test(id) ? await row(id) : null;
      if (!r) return null;
      return { ...summary(r), settings: parse(r.settings), slices: parse(r.slices), subtitles: parse(r.subtitles) };
    },
    async file(id: string, which: "original" | "cleaned") {
      const r = SESSION_ID.test(id) ? await row(id) : null;
      if (!r) return null;
      if (which === "original") return { key: r.original_key, type: r.original_type, bytes: r.original_bytes };
      return r.cleaned_key ? { key: r.cleaned_key, type: "audio/wav", bytes: r.cleaned_bytes ?? 0 } : null;
    },
    async create(
      f: { name: string; author: string; fileName: string | null; type: string; duration: number | null; sampleRate: number | null },
      put: (key: string) => Promise<number>,
      now = Date.now(),
    ) {
      const id = crypto.randomUUID().replaceAll("-", "");
      const key = originalKey(id);
      const bytes = await put(key);
      await db
        .prepare(
          `INSERT INTO audio_sessions (id, name, created_by, created_at, updated_by, updated_at, duration, sample_rate,
             original_key, original_name, original_type, original_bytes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(id, f.name, f.author, now, f.author, now, f.duration, f.sampleRate, key, f.fileName, f.type, bytes)
        .run();
      return (await this.get(id))!;
    },
    async update(id: string, patch: SessionPatch, author: string, now = Date.now()) {
      const sets: string[] = ["updated_by = ?", "updated_at = ?"];
      const args: (string | number | null)[] = [author, now];
      for (const [field, value] of Object.entries(patch) as [keyof SessionPatch, unknown][]) {
        if (value === undefined) continue;
        sets.push(`${COLUMNS[field]} = ?`);
        args.push(JSON_FIELDS.has(field) ? JSON.stringify(value) : (value as string | number));
      }
      await db.prepare(`UPDATE audio_sessions SET ${sets.join(", ")} WHERE id = ?`).bind(...args, id).run();
      return this.get(id);
    },
    async setCleaned(id: string, author: string, put: (key: string) => Promise<number>, now = Date.now()) {
      const key = cleanedKey(id);
      const bytes = await put(key);
      await db
        .prepare("UPDATE audio_sessions SET cleaned_key = ?, cleaned_bytes = ?, updated_by = ?, updated_at = ? WHERE id = ?")
        .bind(key, bytes, author, now, id)
        .run();
      return this.get(id);
    },
    async remove(id: string) {
      const r = SESSION_ID.test(id) ? await row(id) : null;
      if (!r) throw new HttpError(404, "Not found");
      // Files first: a row without files is harmless, files without a row would never be cleaned.
      await bucket.delete([r.original_key, cleanedKey(id)]);
      await db.prepare("DELETE FROM audio_sessions WHERE id = ?").bind(id).run();
    },
  };
}
