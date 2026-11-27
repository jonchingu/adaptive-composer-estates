/** Listings for the One Say browse flow. Prices are 萬 for sale and monthly HKD for rent. */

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
  updated: string;
  hue: number;
};

export const DISTRICTS: District[] = ["元朗", "天水圍", "大埔", "沙田", "九龍"];
export const KINDS: Kind[] = ["村屋", "私人屋苑", "豪宅", "唐樓"];
export const TAGS = ["少有戶型", "低密度屋苑", "海景單位", "名校網", "連車位", "近地鐵站"] as const;

export const LISTINGS: Listing[] = [
  {
    id: "fanling-village",
    deal: "sale",
    name: "粉嶺村屋",
    district: "元朗",
    kind: "村屋",
    price: 820,
    sqft: 630,
    beds: 3,
    baths: 2,
    tags: ["少有戶型", "連車位"],
    belowMarket: 8,
    floor: "全幢",
    address: "粉嶺 · 門口小巴、有車位",
    summary: "新界村屋，門口有小巴，自設車位。適合想要空間同泊車的買家。",
    updated: "2026-11-20",
    hue: 28,
  },
  {
    id: "wetland-3",
    deal: "rent",
    name: "Wetland Seasons Park 第 3 期",
    district: "天水圍",
    kind: "私人屋苑",
    price: 14800,
    sqft: 768,
    beds: 3,
    baths: 2,
    tags: ["近地鐵站", "低密度屋苑"],
    belowMarket: 8,
    floor: "中層",
    address: "天水圍濕地公園路",
    summary: "近濕地公園，間隔方正，步行可到輕鐵。",
    updated: "2026-11-18",
    hue: 210,
  },
  {
    id: "park-yoho",
    deal: "rent",
    name: "PARK YOHO",
    district: "元朗",
    kind: "豪宅",
    price: 14800,
    sqft: 512,
    beds: 2,
    baths: 1,
    tags: ["海景單位", "低密度屋苑"],
    belowMarket: 8,
    floor: "高層",
    address: "元朗十八鄉",
    summary: "低密度屋苑，外望開揚，適合想要景觀的租客。",
    updated: "2026-11-22",
    hue: 150,
  },
  {
    id: "wetland-road",
    deal: "rent",
    name: "濕地公園路 1 號",
    district: "天水圍",
    kind: "豪宅",
    price: 14800,
    sqft: 1024,
    beds: 5,
    baths: 3,
    tags: ["名校網", "低密度屋苑"],
    belowMarket: 8,
    floor: "低層",
    address: "天水圍濕地公園路 1 號",
    summary: "大單位，名校網，適合家庭長租。",
    updated: "2026-11-12",
    hue: 168,
  },
  {
    id: "yoho-west",
    deal: "rent",
    name: "Yoho West",
    district: "元朗",
    kind: "私人屋苑",
    price: 14800,
    sqft: 445,
    beds: 1,
    baths: 1,
    tags: ["連車位", "近地鐵站"],
    belowMarket: 8,
    floor: "中層",
    address: "元朗朗日路",
    summary: "一房連車位，鄰近西鐵，適合首次租樓。",
    updated: "2026-11-21",
    hue: 200,
  },
  {
    id: "harbour-plaza",
    deal: "sale",
    name: "港灣豪庭",
    district: "九龍",
    kind: "私人屋苑",
    price: 608,
    sqft: 348,
    beds: 1,
    baths: 1,
    tags: ["近地鐵站"],
    belowMarket: 3,
    floor: "中層 · 24樓",
    address: "大角咀福利街 8 號",
    summary: "中層開揚，適合自住或投資。",
    updated: "2026-09-30",
    hue: 222,
  },
  {
    id: "tai-po-centre",
    deal: "sale",
    name: "太和中心",
    district: "大埔",
    kind: "私人屋苑",
    price: 980,
    sqft: 620,
    beds: 3,
    baths: 2,
    tags: ["名校網", "近地鐵站"],
    belowMarket: 5,
    floor: "高層",
    address: "大埔太和邨對出",
    summary: "三房向南，步行到太和站。",
    updated: "2026-11-15",
    hue: 190,
  },
  {
    id: "sha-tin-villa",
    deal: "rent",
    name: "沙田第一城",
    district: "沙田",
    kind: "私人屋苑",
    price: 22000,
    sqft: 780,
    beds: 3,
    baths: 2,
    tags: ["名校網", "近地鐵站"],
    belowMarket: 4,
    floor: "高層",
    address: "沙田銀城街",
    summary: "名校網三房，月租高於入門盤。",
    updated: "2026-11-19",
    hue: 250,
  },
  {
    id: "kowloon-tong",
    deal: "sale",
    name: "九龍塘獨立屋",
    district: "九龍",
    kind: "豪宅",
    price: 6800,
    sqft: 2400,
    beds: 5,
    baths: 4,
    tags: ["低密度屋苑", "名校網", "連車位"],
    belowMarket: 2,
    floor: "全幢",
    address: "九龍塘劍橋道",
    summary: "低密度獨立屋，車位同花園。",
    updated: "2026-11-08",
    hue: 12,
  },
  {
    id: "tai-po-tong",
    deal: "rent",
    name: "大埔唐樓",
    district: "大埔",
    kind: "唐樓",
    price: 9800,
    sqft: 320,
    beds: 1,
    baths: 1,
    tags: ["近地鐵站"],
    belowMarket: 6,
    floor: "中層",
    address: "大埔廣福道",
    summary: "實用一房，月租低於屋苑。",
    updated: "2026-11-23",
    hue: 40,
  },
];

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

/** Pull a deal and a budget out of a free-text search, then keep the explicit filters. */
export function filtersFromQuery(query: string, base: Filters): Filters {
  const next: Filters = { ...base, kinds: [...base.kinds] };
  if (/租/.test(query)) next.deal = "rent";
  else if (/買/.test(query)) next.deal = "sale";
  for (const district of DISTRICTS) {
    if (query.includes(district)) next.district = district;
  }
  const wan = query.match(/(\d+(?:\.\d+)?)\s*萬/);
  const monthly = query.match(/\$?\s*(\d{1,3}(?:,\d{3})+|\d{4,6})/);
  if (wan) {
    next.deal = next.deal === "all" ? "sale" : next.deal;
    const n = Number(wan[1]);
    next.price = n < 800 ? "low" : n <= 1500 ? "mid" : "high";
  } else if (monthly && next.deal !== "sale") {
    const n = Number(monthly[1].replace(/,/g, ""));
    if (n >= 3000) {
      next.deal = "rent";
      next.price = n < 12_000 ? "low" : n <= 20_000 ? "mid" : "high";
    }
  }
  return next;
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
