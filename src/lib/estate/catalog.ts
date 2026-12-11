/**
 * Listing types and the browse page's filters. The listings themselves come from the API
 * (GET /api/listings, worker/listings/); the demo rows live in ./fixtures.ts.
 * Prices are 萬 for sale and monthly HKD for rent.
 */

export type Deal = "sale" | "rent";
export type District = "元朗" | "天水圍" | "大埔" | "沙田" | "九龍";
export type Kind = "村屋" | "私人屋苑" | "豪宅" | "唐樓";

export type Listing = {
  id: string;
  deal: Deal;
  name: string;
  district: District;
  kind: Kind;
  /** Sale: 萬. Rent: HKD per month. */
  price: number;
  sqft: number;
  beds: number;
  baths: number;
  tags: string[];
  belowMarket: number;
  floor: string;
  address: string;
  summary: string;
  /** YYYY-MM-DD the listing was last updated. */
  updated: string;
  hue: number;
  /** Neighbourhood shown on the buying page, e.g. 大角咀. Null: the district. */
  area: string | null;
  /** Primary school net. Null: the district's default (see buying.ts). */
  schoolNet: string | null;
  /** Made-up demo listing. The UI labels these; real rows have false. */
  sample: boolean;
  /** The headline the agent chose. Null or missing: show the name. */
  title?: string | null;
  /** Photo ids, cover first (photoUrl turns one into its address). Missing or empty: no photos. */
  photos?: string[];
};

/** Where a listing's photo is served (worker/routes/photos.ts). Only published listings' photos are. */
export const photoUrl = (id: string) => `/api/photos/${encodeURIComponent(id)}`;

/**
 * The sale page's gallery: up to three tiles starting from the picked one, as photo indexes. A listing
 * with one or two photos gets that many tiles, never a blank one beside real photos. One with none gets
 * three, drawn as colour blocks.
 */
export function galleryTiles(photoCount: number, hero: number): number[] {
  const count = photoCount || 3;
  return Array.from({ length: Math.min(3, count) }, (_, i) => (hero + i) % count);
}

export const DISTRICTS: District[] = ["元朗", "天水圍", "大埔", "沙田", "九龍"];
export const KINDS: Kind[] = ["村屋", "私人屋苑", "豪宅", "唐樓"];
export const TAGS = ["少有戶型", "低密度屋苑", "海景單位", "名校網", "連車位", "近地鐵站"] as const;

export type DealFilter = "all" | Deal;

export type Filters = {
  deal: DealFilter;
  district: District | null;
  kinds: Kind[];
  /** Interpreted against the active deal. "all" uses each listing's own scale. */
  price: "any" | "low" | "mid" | "high";
  area: "any" | "small" | "mid" | "large";
  beds: 0 | 1 | 2 | 3;
  tag: string | null;
};

export const EMPTY_FILTERS: Filters = {
  deal: "all",
  district: null,
  kinds: [],
  price: "any",
  area: "any",
  beds: 0,
  tag: null,
};

function priceOk(listing: Listing, price: Filters["price"]): boolean {
  if (price === "any") return true;
  if (listing.deal === "sale") {
    if (price === "low") return listing.price < 800;
    if (price === "mid") return listing.price >= 800 && listing.price <= 1500;
    return listing.price > 1500;
  }
  if (price === "low") return listing.price < 12_000;
  if (price === "mid") return listing.price >= 12_000 && listing.price <= 20_000;
  return listing.price > 20_000;
}

function areaOk(sqft: number, area: Filters["area"]): boolean {
  if (area === "any") return true;
  if (area === "small") return sqft < 500;
  if (area === "mid") return sqft >= 500 && sqft <= 800;
  return sqft > 800;
}

export function applyFilters(listings: Listing[], filters: Filters, query = ""): Listing[] {
  const q = query.trim().toLowerCase();
  return listings
    .filter((listing) => {
      if (filters.deal !== "all" && listing.deal !== filters.deal) return false;
      if (filters.district && listing.district !== filters.district) return false;
      if (filters.kinds.length && !filters.kinds.includes(listing.kind)) return false;
      if (!priceOk(listing, filters.price)) return false;
      if (!areaOk(listing.sqft, filters.area)) return false;
      if (filters.beds === 3 && listing.beds < 3) return false;
      if (filters.beds > 0 && filters.beds < 3 && listing.beds !== filters.beds) return false;
      if (filters.tag && !listing.tags.includes(filters.tag)) return false;
      if (!q) return true;
      const hay = `${listing.name} ${listing.district} ${listing.kind} ${listing.tags.join(" ")} ${listing.address}`.toLowerCase();
      return hay.includes(q) || q.split(/\s+/).every((part) => hay.includes(part) || /\d/.test(part));
    })
    .slice()
    .sort((a, b) => b.updated.localeCompare(a.updated) || b.belowMarket - a.belowMarket);
}

/** English names for the districts, so "rent in Sha Tin" reads like "租 沙田". */
const DISTRICT_NAMES: Record<District, string[]> = {
  元朗: ["yuen long"],
  天水圍: ["tin shui wai"],
  大埔: ["tai po"],
  沙田: ["sha tin", "shatin"],
  九龍: ["kowloon"],
};

/** Filler words left after the filters are read: not worth matching against listing text. */
const FILLER = new Set([
  "in",
  "at",
  "near",
  "around",
  "the",
  "a",
  "an",
  "for",
  "with",
  "to",
  "of",
  "and",
  "my",
  "我想",
  "想",
  "搵",
  "找",
  "喺",
  "嘅",
  "的",
  "或",
  "和",
  "同",
]);

export type ParsedQuery = { filters: Filters; rest: string };

/**
 * Read a free-text search: deal, district, budget and bedrooms become filters on top of `base`;
 * what is left (`rest`) is matched against the listing text. Words that set a filter are taken out
 * of `rest`, so "租 元朗" filters by rent and 元朗 instead of looking for "租" in the listings.
 */
export function parseQuery(query: string, base: Filters): ParsedQuery {
  const next: Filters = { ...base, kinds: [...base.kinds] };
  let rest = ` ${query.toLowerCase()} `;
  const take = (pattern: RegExp) => {
    const match = rest.match(pattern);
    if (match) rest = rest.replace(pattern, " ");
    return match;
  };

  if (take(/租(?:屋|盤|樓)?|\b(?:rental|renting|rent|lease|to let)\b/)) next.deal = "rent";
  else if (take(/買(?:樓|盤)?|\b(?:for sale|buying|buy|sale|purchase)\b/)) next.deal = "sale";

  for (const district of DISTRICTS) {
    const names = [district, ...DISTRICT_NAMES[district]];
    if (names.some((name) => take(new RegExp(name.replace(/ /g, "\\s*"))))) next.district = district;
  }

  const beds = take(/(\d+)\s*(?:房|bedrooms?|beds?|br|bd)(?![a-z])/);
  if (beds) next.beds = Math.min(3, Math.max(1, Number(beds[1]))) as Filters["beds"];

  // A sale budget in 萬. "以下" (under) and "以上" (over) pick the side of the 800 and 1,500 bands.
  const wan = take(/(\d+(?:\.\d+)?)\s*萬\s*(或?以下|以內|內|或?以上)?/);
  const monthly = !wan && next.deal !== "sale" ? take(/\$?\s*(\d{1,3}(?:,\d{3})+|\d{4,6})\s*(或?以下|以內|或?以上)?/) : null;
  if (wan) {
    next.deal = next.deal === "all" ? "sale" : next.deal;
    next.price = band(Number(wan[1]), wan[2], 800, 1500);
  } else if (monthly) {
    const n = Number(monthly[1].replace(/,/g, ""));
    if (n >= 3000) {
      next.deal = "rent";
      next.price = band(n, monthly[2], 12_000, 20_000);
    }
  }

  rest = rest
    .replace(/以下|以上|以內|左右|預算|budget|under|below|over|above|max|within/g, " ")
    .split(/\s+/)
    .filter((word) => word && !FILLER.has(word))
    .join(" ");
  return { filters: next, rest };
}

/**
 * The price band a budget means. The bands are low < lowTop, mid lowTop–midTop, high > midTop.
 * "Under X" is low only when X is at or under lowTop; past that no single band holds every
 * cheaper home, so the price stays open rather than hide them. "Over X" works the same way down.
 */
function band(n: number, side: string | undefined, lowTop: number, midTop: number): Filters["price"] {
  if (side && /下|內/.test(side)) return n <= lowTop ? "low" : "any";
  if (side && /上/.test(side)) return n >= midTop ? "high" : "any";
  return n < lowTop ? "low" : n <= midTop ? "mid" : "high";
}

/** The filters a free-text search sets, on top of `base`. */
export function filtersFromQuery(query: string, base: Filters): Filters {
  return parseQuery(query, base).filters;
}

export function priceLabel(listing: Listing): { mark: string; amount: string } {
  if (listing.deal === "sale") return { mark: "HK$", amount: `${listing.price.toLocaleString("en-HK")}萬` };
  return { mark: "HK$", amount: `${listing.price.toLocaleString("en-HK")}/月租` };
}

export function unitPrice(listing: Listing): string {
  if (listing.deal === "sale") {
    const psf = Math.round((listing.price * 10_000) / listing.sqft);
    return `實用面積: ${listing.sqft.toLocaleString("en-HK")} 呎 @${psf.toLocaleString("en-HK")} 元`;
  }
  const psf = Math.round(listing.price / listing.sqft);
  return `實用面積: ${listing.sqft.toLocaleString("en-HK")} 呎 @${psf.toLocaleString("en-HK")} 元/呎`;
}

export function hasActiveFilters(filters: Filters): boolean {
  return (
    filters.district !== null ||
    filters.kinds.length > 0 ||
    filters.price !== "any" ||
    filters.area !== "any" ||
    filters.beds !== 0 ||
    filters.tag !== null
  );
}
