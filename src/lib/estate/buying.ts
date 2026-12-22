import type { District, Listing } from "@/lib/estate/catalog";

/**
 * The buying detail page's view of a sale listing. Pure: the API builds it from a listing row,
 * that listing's hand-written copy (overrides) and its development's transactions, and the
 * page only renders it. Rent listings never use this.
 */

export type BuyingChip = {
  label: string;
  text: string;
  highlights: string[];
};

export type EstateSale = {
  date: string;
  address: string;
  price: string;
  area: string;
  psf: string;
};

/** One past sale in a development, as stored (transactions table). */
export type Transaction = {
  development: string;
  /** YYYY-MM-DD */
  date: string;
  address: string;
  priceWan: number;
  /** Saleable area; null when the source doesn't give it. */
  sqft: number | null;
  /** Where the row came from, e.g. "sample" or "land-registry". */
  source: string;
  sample: boolean;
};

export type BuyingView = {
  kicker: string;
  title: string;
  unit: string;
  area: string;
  code: string;
  /** Living/dining rooms; null when nobody said, so the page shows the bedrooms alone. */
  halls: number | null;
  floorBand: string;
  floorNo: string;
  primaryNet: string;
  secondaryNet: string;
  source: string;
  agent: string;
  agentPlace: string;
  listedOn: string;
  /** Demo rows only: a real listing has no expiry date to show. */
  expiresOn: string | null;
  updatedAgo: string;
  chips: BuyingChip[];
  intro: string;
  introMore: string;
  profile: { label: string; value: string }[];
  sales: EstateSale[];
  downPayment: string;
  loan: string;
};

/** Hand-written copy for one listing (listings.buying in D1). Sales and money figures are always computed. */
export type BuyingOverrides = Partial<Omit<BuyingView, "sales" | "updatedAgo" | "downPayment" | "loan">>;

const NETS: Record<District, string> = {
  九龍: "油尖旺區校網",
  大埔: "大埔區校網",
  元朗: "元朗區校網",
  沙田: "沙田區校網",
  天水圍: "元朗區校網",
};

export function salePsf(listing: Listing): number {
  return Math.round((listing.price * 10_000) / listing.sqft);
}

export function buyingView(
  listing: Listing,
  overrides: BuyingOverrides | null = null,
  sales: Transaction[] = [],
  now = Date.now(),
): BuyingView {
  const area = listing.area ?? listing.district;
  const { band, no } = splitFloor(listing.floor);
  const net = listing.schoolNet ?? NETS[listing.district];
  const base = {
    area,
    // The demo rows keep their made-up figures; a real listing shows only what the agent gave.
    halls: listing.sample ? 1 : null,
    floorBand: band,
    floorNo: no,
    primaryNet: net,
    secondaryNet: net,
    source: "代理盤",
    code: codeFor(listing.id),
    agent: `示例代理（${listing.district}）`,
    agentPlace: `${listing.district} · 代理盤`,
    listedOn: listing.updated,
    expiresOn: listing.sample ? addDays(listing.updated, 30) : null,
    updatedAgo: daysAgo(listing.updated, now),
    chips: defaultChips(listing, area),
    intro: defaultIntro(listing, area),
    introMore: "睇樓時請核對間隔、景觀、樓層同是否連租約。叫價未計印花稅、律師費同代理佣金。",
    profile: defaultProfile(listing, area),
    sales: [...sales].sort((a, b) => b.date.localeCompare(a.date) || b.address.localeCompare(a.address)).map(formatSale),
  };

  const view: BuyingView = {
    kicker: `適合自住或投資的${listing.kind}`,
    title: `${area}${listing.name} ${listing.beds} 房，${band}，叫價 $${listing.price.toLocaleString("en-HK")} 萬`,
    unit: `${listing.name} · ${listing.address}`,
    ...base,
    downPayment: formatWan(listing.price * 0.3),
    loan: formatWan(listing.price * 0.7),
  };

  // Overrides never carry sales or money figures (see BuyingOverrides), so those stay computed.
  return overrides ? { ...view, ...overrides } : view;
}

function defaultChips(listing: Listing, area: string): BuyingChip[] {
  const psf = salePsf(listing).toLocaleString("en-HK");
  const price = listing.price.toLocaleString("en-HK");
  return [
    {
      label: "完整概要",
      highlights: [listing.name, "自住或投資"],
      text: `${listing.name}位於${area}，叫價 ${price} 萬，實用面積 ${listing.sqft.toLocaleString("en-HK")} 呎，呎價約 ${psf} 元。${listing.summary}適合自住或投資，建議睇樓時核對間隔、景觀同樓層。`,
    },
    {
      label: "環境清靜",
      highlights: [],
      text: `${area}${listing.name}屬${listing.kind}，${listing.floor}。實際寧靜程度要到場聽。`,
    },
    {
      label: "生活配套齊全",
      highlights: [],
      text: `${listing.address}。標籤：${listing.tags.join("、")}。`,
    },
    {
      label: "採光充足",
      highlights: [],
      text: `${listing.floor}，外望要現場確認，卡片上的描述未核對窗向。`,
    },
    {
      label: "間隔實用",
      highlights: [],
      text: `${listing.beds} 房 ${listing.baths} 浴室，實用 ${listing.sqft.toLocaleString("en-HK")} 呎。`,
    },
    {
      label: "私隱度高",
      highlights: [],
      text: listing.kind === "村屋" || listing.kind === "豪宅" ? "低密度，私隱較一般屋苑單位高。" : "屋苑單位，私隱要睇對向同走廊。",
    },
  ];
}

function defaultIntro(listing: Listing, area: string): string {
  return `${listing.sqft.toLocaleString("en-HK")} 呎、${listing.beds} 房，叫價 $${listing.price.toLocaleString("en-HK")} 萬。${area}${listing.name}，${listing.summary}`;
}

function defaultProfile(listing: Listing, area: string): { label: string; value: string }[] {
  const transit = listing.tags.includes("近地鐵站") ? "近地鐵站" : "交通待核實";
  return [
    { label: "地區", value: `${area} · ${listing.address}` },
    { label: "物業類型", value: listing.kind },
    { label: "盤源類型", value: "代理盤" },
    { label: "交通", value: transit },
    { label: "景觀 / 裝修", value: "需現場核實" },
    { label: "樓齡 / 樓層", value: listing.floor },
    { label: "寵物政策", value: "待核實" },
    { label: "管理費 / 差餉", value: "待核實" },
  ];
}

/** 2 房，1廳 · 開放式 · 3 房: only the rooms that were given. */
export function roomsText(beds: number, halls: number | null): string {
  const rooms = beds === 0 ? "開放式" : `${beds} 房`;
  return halls === null ? rooms : `${rooms}，${halls}廳`;
}

function splitFloor(floor: string): { band: string; no: string } {
  const [band, no] = floor.split("·").map((part) => part.trim());
  return { band: band || floor, no: no || "" };
}

function formatWan(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  const text = Number.isInteger(rounded)
    ? rounded.toLocaleString("en-HK")
    : rounded.toLocaleString("en-HK", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return `約 HK$${text}萬`;
}

function codeFor(id: string): string {
  let n = 0;
  for (const char of id) n = (n * 33 + char.charCodeAt(0)) % 9_000_000;
  return String(1_000_000 + n);
}

function addDays(iso: string, days: number): string {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** A transaction as the page shows it: 24/09/2026 · $1,043.8萬 · 1005呎/--呎 · $10386/--. */
export function formatSale(t: Transaction): EstateSale {
  const [y, m, d] = t.date.split("-");
  const price = t.priceWan.toLocaleString("en-HK", { maximumFractionDigits: 1 });
  const psf = t.sqft ? String(Math.round((t.priceWan * 10_000) / t.sqft)) : "--";
  return {
    date: `${d}/${m}/${y}`,
    address: t.address,
    price: `$${price}萬`,
    area: `${t.sqft ?? "--"}呎/--呎`,
    psf: `$${psf}/--`,
  };
}

export function daysAgo(iso: string, now: number): string {
  const then = new Date(`${iso}T00:00:00Z`).getTime();
  const days = Math.max(0, Math.round((now - then) / 86_400_000));
  if (days === 0) return "今天";
  return `${days} 日前`;
}
