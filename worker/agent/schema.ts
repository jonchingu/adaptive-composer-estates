import { z } from "zod";
import { type ListingDraft, LIMITS } from "@/lib/agent/draft";
import { DISTRICTS, KINDS } from "@/lib/estate/catalog";

/** One line of text: trimmed, no control characters. */
const line = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .regex(/^[^\p{Cc}]*$/u);
const prose = z
  .string()
  .trim()
  .max(LIMITS.copy)
  .regex(/^(?:[^\p{Cc}]|[\n\r\t])*$/u);
const chips = (max: number) => z.array(line(LIMITS.tag).min(1)).max(max);
const rooms = z.number().int().min(0).max(20);

export const draftSchema = z.strictObject({
  deal: z.enum(["sale", "rent"]),
  estate: line(LIMITS.estate).min(1),
  block: line(LIMITS.block),
  area: line(LIMITS.area),
  district: z.enum(DISTRICTS as [ListingDraft["district"], ...ListingDraft["district"][]]),
  kind: z.enum(KINDS as [ListingDraft["kind"], ...ListingDraft["kind"][]]),
  price: z.number().positive().max(10_000_000),
  sqft: z.number().int().positive().max(100_000),
  beds: rooms,
  baths: rooms,
  halls: rooms.nullable(),
  floor: line(LIMITS.floor),
  view: line(LIMITS.view),
  tags: chips(LIMITS.tags),
  features: chips(LIMITS.features),
  angles: chips(LIMITS.angles),
  title: line(LIMITS.title).min(1),
  copy: z.strictObject({ zh: prose.min(1), en: prose }),
}) satisfies z.ZodType<ListingDraft>;

const status = z.enum(["published", "hidden"]);

export const createSchema = z.strictObject({ draft: draftSchema, status: status.default("published") });

export const patchSchema = z
  .strictObject({ draft: draftSchema.optional(), status: status.optional() })
  .refine((body) => body.draft || body.status, "Nothing to change");
