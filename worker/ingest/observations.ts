import { z } from "zod";
import type { Field } from "./structure";

/**
 * Applying an observation is the only way ingested data reaches the estates table, and undoing one is the
 * only way back. Each field has a validator, so a bad extraction is rejected here instead of breaking the UI.
 * Every apply records the previous value in estate_changes.
 */

const VALUE: Record<Field, z.ZodType> = {
  price: z.coerce.number().positive().max(100_000),
  spec: z.string().min(1).max(40),
  area: z.string().min(1).max(40),
  fact: z.union([z.string(), z.number()]).transform(String).pipe(z.string().min(1).max(120)),
};

export type ObservationRow = {
  id: number;
  source_id: string;
  estate_id: string | null;
  estate_name: string;
  field: Field;
  key: string | null;
  value: string;
  confidence: number;
  status: "pending" | "applied" | "rejected";
};

export type ChangeRow = {
  id: number;
  observation_id: number;
  source_id: string;
  estate_id: string;
  field: Field;
  key: string | null;
  old_value: string | null;
  new_value: string;
  applied_at: number;
  undone_at: number | null;
};

export type ApplyResult = { ok: true } | { ok: false; reason: string };

type Fact = { k: string; v: string };

/** Column names come from the closed Field enum, never from input. */
const columnOf = (field: Field) => (field === "fact" ? "facts" : field);

async function currentValue(db: D1Database, estateId: string, field: Field) {
  const row = await db
    .prepare(`SELECT ${columnOf(field)} AS value FROM estates WHERE id = ?`)
    .bind(estateId)
    .first<{ value: string | number }>();
  return row?.value ?? null;
}

const RACED = { ok: false, reason: "The estate or observation changed at the same moment; try again" } as const;

export async function applyObservation(db: D1Database, o: ObservationRow): Promise<ApplyResult> {
  if (!o.estate_id) return { ok: false, reason: "No estate matched; set estate_id first" };
  const parsed = VALUE[o.field].safeParse(JSON.parse(o.value));
  if (!parsed.success) return { ok: false, reason: `Invalid ${o.field} value` };
  const value = parsed.data as string | number;
  if (o.field === "fact" && !o.key) return { ok: false, reason: "A fact needs a key" };

  const before = await currentValue(db, o.estate_id, o.field);
  if (before === null) return { ok: false, reason: "Estate no longer exists" };

  let after: string | number = value;
  let oldValue: string | null = JSON.stringify(before);
  if (o.field === "fact") {
    const facts = JSON.parse(before as string) as Fact[];
    const at = facts.findIndex((f) => f.k === o.key);
    oldValue = at < 0 ? null : JSON.stringify({ v: facts[at].v, at });
    after = JSON.stringify([...facts.filter((f) => f.k !== o.key), { k: o.key!, v: String(value) }]);
  }

  const column = columnOf(o.field);
  const now = Date.now();
  // One transaction. The record is written only if the observation is still pending and the field still holds
  // what was just read; the two updates happen only if that record exists.
  const recorded = "EXISTS (SELECT 1 FROM estate_changes WHERE observation_id = ? AND undone_at IS NULL)";
  const pending = "EXISTS (SELECT 1 FROM observations WHERE id = ? AND status = 'pending')";
  const [record] = await db.batch([
    db
      .prepare(
        `INSERT INTO estate_changes (observation_id, source_id, estate_id, field, key, old_value, new_value, applied_at)
         SELECT ?, ?, id, ?, ?, ?, ?, ? FROM estates WHERE id = ? AND ${column} = ? AND ${pending}`,
      )
      .bind(o.id, o.source_id, o.field, o.key, oldValue, JSON.stringify(value), now, o.estate_id, before, o.id),
    db
      .prepare(`UPDATE estates SET ${column} = ?, updated_at = ? WHERE id = ? AND ${recorded} AND ${pending}`)
      .bind(after, now, o.estate_id, o.id, o.id),
    db.prepare(`UPDATE observations SET status = 'applied' WHERE id = ? AND status = 'pending' AND ${recorded}`).bind(o.id, o.id),
  ]);
  return record.meta.changes ? { ok: true } : RACED;
}

/**
 * Puts back what the field held before this observation was applied, and returns the observation to review.
 * Refuses, changing nothing, if the field has moved on since: a later observation has to be undone first.
 */
export async function undoObservation(db: D1Database, o: ObservationRow): Promise<ApplyResult> {
  const change = await db
    .prepare("SELECT * FROM estate_changes WHERE observation_id = ? AND undone_at IS NULL")
    .bind(o.id)
    .first<ChangeRow>();
  if (!change) return { ok: false, reason: "No record of the previous value: it was applied before changes were recorded" };

  const later = await db
    .prepare(
      `SELECT observation_id FROM estate_changes
       WHERE estate_id = ? AND field = ? AND key IS ? AND id > ? AND undone_at IS NULL ORDER BY id DESC LIMIT 1`,
    )
    .bind(change.estate_id, change.field, change.field === "fact" ? change.key : null, change.id)
    .first<{ observation_id: number }>();
  if (later) return { ok: false, reason: `Observation ${later.observation_id} changed this field later; undo it first` };

  const current = await currentValue(db, change.estate_id, change.field);
  if (current === null) return { ok: false, reason: "Estate no longer exists" };

  const applied = JSON.parse(change.new_value) as string | number;
  const moved = { ok: false, reason: "The estate no longer holds the value this observation set; nothing was changed" } as const;
  let restored: string | number;
  if (change.field === "fact") {
    const facts = JSON.parse(current as string) as Fact[];
    if (facts.find((f) => f.k === change.key)?.v !== String(applied)) return moved;
    const rest = facts.filter((f) => f.k !== change.key);
    if (change.old_value !== null) {
      const { v, at } = JSON.parse(change.old_value) as { v: string; at: number };
      rest.splice(at, 0, { k: change.key!, v });
    }
    restored = JSON.stringify(rest);
  } else {
    if (current !== applied) return moved;
    restored = JSON.parse(change.old_value!) as string | number;
  }

  const column = columnOf(change.field);
  const now = Date.now();
  // One transaction, same shape as applying: mark it undone only if the field is still as read, then restore.
  const undone = "EXISTS (SELECT 1 FROM estate_changes WHERE id = ? AND undone_at = ?)";
  const [mark] = await db.batch([
    db
      .prepare(
        `UPDATE estate_changes SET undone_at = ? WHERE id = ? AND undone_at IS NULL
         AND EXISTS (SELECT 1 FROM estates WHERE id = ? AND ${column} = ?)`,
      )
      .bind(now, change.id, change.estate_id, current),
    db
      .prepare(`UPDATE estates SET ${column} = ?, updated_at = ? WHERE id = ? AND ${column} = ? AND ${undone}`)
      .bind(restored, now, change.estate_id, current, change.id, now),
    db.prepare(`UPDATE observations SET status = 'pending' WHERE id = ? AND ${undone}`).bind(o.id, change.id, now),
  ]);
  return mark.meta.changes ? { ok: true } : RACED;
}
