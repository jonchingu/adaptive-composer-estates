import type { AgentListing } from "./types";

/** What the agent workspace shows, derived from the listings. A fact the data lacks is "-". */

export const NONE = "-";

export type Fact = { label: string; value: string };

export type ListingCounts = { published: number; rent: number; sale: number; hidden: number };

/** rent and sale count the listings on show now; hidden ones are only in `hidden`. */
export function countListings(listings: AgentListing[]): ListingCounts {
  const shown = listings.filter((l) => l.status === "published");
  return {
    published: shown.length,
    rent: shown.filter((l) => l.deal === "rent").length,
    sale: shown.filter((l) => l.deal === "sale").length,
    hidden: listings.length - shown.length,
  };
}

const hkTime = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Hong_Kong",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** Epoch milliseconds as YYYY-MM-DD HH:mm, Hong Kong time. */
export function formatTime(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0 || Number.isNaN(new Date(ms).getTime())) return NONE;
  const part = Object.fromEntries(hkTime.formatToParts(ms).map((p) => [p.type, p.value]));
  return `${part.year}-${part.month}-${part.day} ${part.hour}:${part.minute}`;
}

const amount = (n: number) => n.toLocaleString("en-HK", { maximumFractionDigits: 2 });

function price(l: AgentListing): Fact {
  const sale = l.deal === "sale";
  return { label: sale ? "售價(萬)" : "月租", value: l.price > 0 ? `$${amount(l.price)}${sale ? "萬" : ""}` : NONE };
}

/** Price per saleable square foot, in dollars. */
function perFoot(l: AgentListing): string {
  if (!(l.price > 0 && l.sqft > 0)) return NONE;
  const dollars = l.deal === "sale" ? l.price * 10_000 : l.price;
  return `@$${amount(dollars / l.sqft)}`;
}

/** The two blocks of three columns on a listing card, in the design's order. */
export function listingFacts(l: AgentListing): { property: Fact[][]; listing: Fact[][] } {
  const missing = (label: string): Fact => ({ label, value: NONE });
  return {
    property: [
      [
        price(l),
        { label: "樓盤類型", value: l.kind || NONE },
        { label: "地區", value: l.district || NONE },
        // Listing.area: null means the district.
        { label: "樓市片區", value: l.area || l.district || NONE },
      ],
      [
        { label: "放盤類型", value: l.deal === "sale" ? "放售" : "放租" },
        missing("樓盤狀態"),
        missing("顯示業主/代理盤"),
        { label: "樓盤標籤", value: l.tags.join("、") || NONE },
      ],
      [
        { label: "實用面積(呎)", value: l.sqft > 0 ? amount(l.sqft) : NONE },
        { label: "呎價(實用)", value: perFoot(l) },
        missing("建築面積(呎)"),
        missing("呎價(建築)"),
      ],
    ],
    listing: [
      [missing("付款狀態"), { label: "顯示狀態", value: l.status === "published" ? "顯示" : "隱藏" }, missing("已被下架"), missing("備註")],
      [
        missing("放盤人"),
        { label: "刊登時間", value: formatTime(l.createdAt) },
        missing("到期時間"),
        { label: "更新日期", value: l.updated || NONE },
      ],
      [missing("可重新推前次數"), missing("瀏覽人次"), missing("參考排名(預設)"), missing("參考排名(地區)")],
    ],
  };
}

/** The quick listing page, empty or loaded with one listing. */
export function listingFormHref(id?: string): string {
  return id === undefined ? "/agent/new" : `/agent/new?id=${encodeURIComponent(id)}`;
}
