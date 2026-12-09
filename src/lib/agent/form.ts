import type { Deal, District, Kind } from "@/lib/estate/catalog";
import { type ListingDraft, LIMITS } from "./draft";
import { type Facts, parseLayout, parseListingText, parsePrice, parseSqft, priceLabel } from "./parse";

/** The editable fields as the agent sees them: text, until it is turned into a draft. */
export type Fields = {
  /** "" until the message, the price label or the agent says sale or rent. */
  deal: Deal | "";
  estate: string;
  block: string;
  area: string;
  district: District | "";
  kind: Kind | "";
  price: string;
  sqft: string;
  layout: string;
  floor: string;
  view: string;
};

export const EMPTY_FIELDS: Fields = {
  deal: "",
  estate: "",
  block: "",
  area: "",
  district: "",
  kind: "",
  price: "",
  sqft: "",
  layout: "",
  floor: "",
  view: "",
};

/** Stands for the layout chip (3房2浴室), so it follows the 間隔 field. */
export const LAYOUT_TAG = "@layout";

export type Picks = { tags: string[]; features: string[] };

export function priceText(price: number, deal: Deal | ""): string {
  return deal !== "rent" ? `${price.toLocaleString("en-HK")}萬` : `$${price.toLocaleString("en-HK")}`;
}

export function layoutText(beds: number | null, baths: number | null, halls: number | null): string {
  const room = beds === null ? "" : beds === 0 ? "開放式" : `${beds}房`;
  return `${room}${halls === null ? "" : `${halls}廳`}${baths === null ? "" : `${baths}浴室`}`;
}

export function layoutTag(layout: string): string {
  const { beds, baths } = parseLayout(layout);
  return beds === null ? "" : layoutText(beds, baths, null);
}

export const resolveTags = (tags: string[], layout: string) => [
  ...new Set(tags.map((tag) => (tag === LAYOUT_TAG ? layoutTag(layout) : tag)).filter(Boolean)),
];

function fieldsFrom(facts: Facts, base: Fields): Fields {
  const deal = facts.deal ?? base.deal;
  const now = parseLayout(base.layout);
  const layout = layoutText(facts.beds ?? now.beds, facts.baths ?? now.baths, facts.halls ?? now.halls);
  return {
    deal,
    estate: facts.estate || base.estate,
    block: facts.block || base.block,
    area: facts.area || base.area,
    district: facts.district ?? base.district,
    kind: facts.kind ?? base.kind,
    price: facts.price === null ? base.price : priceText(facts.price, deal),
    sqft: facts.sqft === null ? base.sqft : `${facts.sqft} 呎`,
    layout: layout || base.layout,
    floor: facts.floor || base.floor,
    view: facts.view || base.view,
  };
}

/** Keeps what is already picked and adds what is new, up to the limit. */
const merge = (picked: string[], more: string[], max: number) => [...new Set([...picked, ...more])].slice(0, max);

/** First pass: what the agent typed into the manual fields wins over what the message says. */
export function readInput(message: string, typed: Partial<Fields>, deal: Deal | null) {
  const facts = parseListingText(message);
  // The agent's sale/rent choice, else what the label on their typed price says.
  const chosen = deal ?? priceLabel(typed.price ?? "");
  // Neither said: left blank, and publishing waits until the agent picks one.
  const fields = fieldsFrom(facts, { ...EMPTY_FIELDS, deal: chosen ?? facts.deal ?? "" });
  // A price is read in the deal's unit, so the agent's sale/rent choice has to be known first.
  if (chosen && facts.deal && chosen !== facts.deal) fields.price = "";
  if (chosen) fields.deal = chosen;
  for (const [key, value] of Object.entries(typed) as [keyof Fields, string][]) {
    if (value.trim()) Object.assign(fields, { [key]: value.trim() });
  }
  // The typed words count as the agent's own too, e.g. 景觀: 內園景.
  const typedFacts = parseListingText(Object.values(typed).join("\n"));
  if (!fields.district && typedFacts.district) fields.district = typedFacts.district;
  if (!fields.area && typedFacts.area) fields.area = typedFacts.area;

  const found = merge(typedFacts.tags, facts.tags, 99);
  const tags = ["代理盤", ...(layoutTag(fields.layout) ? [LAYOUT_TAG] : []), ...found].slice(0, LIMITS.tags);
  const features = merge(typedFacts.features, facts.features, LIMITS.features);
  return { fields, picks: { tags, features } satisfies Picks, offered: found, warnings: facts.warnings };
}

/** 立即更新: the agent's extra words overwrite the fields they speak about and add picks. */
export function applyAddition(message: string, fields: Fields, picks: Picks) {
  const facts = parseListingText(message);
  // Extra notes rarely restate sale or rent, and a bare first phrase is not a new building name.
  const labelled = /(?:屋苑|座數|大廈)\s*[:：]/.test(message);
  const deal = /售盤|放售|叫價|租盤|放租|出租|月租/.test(message) ? facts.deal : null;
  const next = fieldsFrom({ ...facts, deal, estate: labelled ? facts.estate : "", block: labelled ? facts.block : "" }, fields);
  const layoutPick = layoutTag(next.layout) && !layoutTag(fields.layout) ? [LAYOUT_TAG] : [];
  return {
    fields: next,
    picks: {
      tags: merge(picks.tags, [...layoutPick, ...facts.tags], LIMITS.tags),
      features: merge(picks.features, facts.features, LIMITS.features),
    },
    offered: facts.tags,
    warnings: facts.warnings,
  };
}

export type Values = {
  price: number | null;
  sqft: number | null;
  beds: number | null;
  baths: number | null;
  halls: number | null;
};

export function valuesOf(fields: Fields): Values {
  return { price: fields.deal ? parsePrice(fields.price, fields.deal) : null, sqft: parseSqft(fields.sqft), ...parseLayout(fields.layout) };
}

export type Written = { title: string; copy: { zh: string; en: string } };

/** The draft to publish, or null while something required is missing. */
export function toDraft(fields: Fields, picks: Picks, angles: string[], written: Written): ListingDraft | null {
  const { price, sqft, beds, baths, halls } = valuesOf(fields);
  const tags = resolveTags(picks.tags, fields.layout);
  const title = written.title.trim();
  if (!fields.deal || !fields.estate.trim() || !fields.district || !fields.kind || !price || !sqft || beds === null || baths === null) return null;
  if (!title || !written.copy.zh.trim() || !tags.length) return null;
  return {
    deal: fields.deal as Deal,
    estate: fields.estate.trim(),
    block: fields.block.trim(),
    area: fields.area.trim(),
    district: fields.district,
    kind: fields.kind,
    price,
    sqft,
    beds,
    baths,
    halls,
    floor: fields.floor.trim(),
    view: fields.view.trim(),
    tags,
    features: picks.features,
    angles,
    title,
    copy: { zh: written.copy.zh.trim(), en: written.copy.en.trim() },
  };
}

export function fromDraft(draft: ListingDraft): { fields: Fields; picks: Picks } {
  const fields: Fields = {
    deal: draft.deal,
    estate: draft.estate,
    block: draft.block,
    area: draft.area,
    district: draft.district,
    kind: draft.kind,
    price: priceText(draft.price, draft.deal),
    sqft: `${draft.sqft} 呎`,
    layout: layoutText(draft.beds, draft.baths, draft.halls),
    floor: draft.floor,
    view: draft.view,
  };
  const layout = layoutTag(fields.layout);
  return { fields, picks: { tags: draft.tags.map((t) => (t === layout ? LAYOUT_TAG : t)), features: draft.features } };
}
