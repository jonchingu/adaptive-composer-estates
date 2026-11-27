import type { District, Listing } from "@/lib/estate/catalog";

/** Sale-only fields for the buying detail page. Rent listings never use this. */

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

export type BuyingView = {
  kicker: string;
  title: string;
  unit: string;
  area: string;
  code: string;
  halls: number;
  floorBand: string;
  floorNo: string;
  primaryNet: string;
  secondaryNet: string;
  source: string;
  agent: string;
  agentPlace: string;
  listedOn: string;
  expiresOn: string;
  updatedAgo: string;
  chips: BuyingChip[];
  intro: string;
  introMore: string;
  profile: { label: string; value: string }[];
  sales: EstateSale[];
  downPayment: string;
  loan: string;
};

const AREAS: Record<string, string> = {
  "harbour-plaza": "大角咀",
  "fanling-village": "粉嶺",
  "tai-po-centre": "太和",
  "kowloon-tong": "九龍塘",
};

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

export function buyingView(listing: Listing): BuyingView {
  const area = AREAS[listing.id] ?? listing.district;
  const { band, no } = splitFloor(listing.floor);
  const net = listing.id === "harbour-plaza" ? "34校網(九龍城區)" : NETS[listing.district];
  const base = {
    area,
    halls: 1,
    floorBand: band,
    floorNo: no,
    primaryNet: net,
    secondaryNet: net,
    source: "代理盤",
    code: codeFor(listing.id),
    agent: `示例代理（${listing.district}）`,
    agentPlace: `${listing.district} · 代理盤`,
    listedOn: listing.updated,
    expiresOn: addDays(listing.updated, 30),
    updatedAgo: daysAgo(listing.updated),
    chips: defaultChips(listing, area),
    intro: defaultIntro(listing, area),
    introMore: "睇樓時請核對間隔、景觀、樓層同是否連租約。叫價未計印花稅、律師費同代理佣金。",
    profile: defaultProfile(listing, area),
    sales: [] as EstateSale[],
  };

  const view: BuyingView = {
    kicker: `適合自住或投資的${listing.kind}`,
    title: `${area}${listing.name} ${listing.beds} 房，${band}，叫價 $${listing.price.toLocaleString("en-HK")} 萬`,
    unit: `${listing.name} · ${listing.address}`,
    ...base,
    downPayment: formatWan(listing.price * 0.3),
    loan: formatWan(listing.price * 0.7),
  };

  if (listing.id !== "harbour-plaza") return view;
  return { ...view, ...harbour(listing) };
}

function harbour(listing: Listing): Partial<BuyingView> {
  return {
    kicker: "適合自住或投資、想近奧運站的買家",
    title: "大角咀港灣豪庭 1 房，中層開揚靚裝，叫價 $608 萬",
    unit: "港灣豪庭 10座（2期）中層 H室 · 福利街8號",
    code: "8525513",
    halls: 1,
    floorBand: "中層",
    floorNo: "24樓",
    primaryNet: "34校網(九龍城區)",
    secondaryNet: "34校網(九龍城區)",
    agent: "示例代理（旺角舖）",
    agentPlace: "旺角舖 · 代理盤",
    listedOn: "2026-10-05",
    expiresOn: "2026-11-04",
    updatedAgo: "8 日前",
    chips: [
      {
        label: "完整概要",
        highlights: ["中層開揚", "實用一房", "生活配套齊全", "自住或投資", "採光充足"],
        text: "單位以中層開揚同實用一房為核心，叫價 608 萬，呎價約 17,471 元。福利街步行可到奧運站，生活配套齊全，適合自住或投資。實用面積 348 呎，間隔屬一房一廳，採光充足，但空間緊湊，家具要現場睇。代理盤寫開揚靚裝，建議睇樓時核對景觀、裝修同樓層。",
      },
      {
        label: "環境清靜",
        highlights: ["住宅為主"],
        text: "港灣豪庭屬大型屋苑，座與座之間有平台花園。中層 24 樓比地面街舖遠，但大角咀街道人流多，寧靜程度要現場聽。屋苑以住宅為主。",
      },
      {
        label: "生活配套齊全",
        highlights: ["奧運站", "福利街"],
        text: "福利街有街市、食肆同日常店舖，步行可到奧運站，巴士路線亦多。日常生活配套齊全，適合自住。",
      },
      {
        label: "採光充足",
        highlights: ["中層", "開揚"],
        text: "代理描述為中層開揚。24 樓比低層少受對面平台遮擋，實際採光同景觀要睇座向。",
      },
      {
        label: "間隔實用",
        highlights: ["348 呎", "一房一廳"],
        text: "實用面積 348 呎，一房一廳。間隔夠自住或收租，但沒有多餘房間，大家俬要量過。",
      },
      {
        label: "私隱度高",
        highlights: ["中層"],
        text: "中層單位私隱一般，要睇對向距離同走廊。這不是低密度村屋，私隱不及獨立屋。",
      },
    ],
    intro:
      "348 呎、1 房，叫價 $608 萬。大角咀港灣豪庭中層單位，賣點在開揚同近奧運站，適合自住，亦可以作投資收租。",
    introMore: `房間
- 一房一廳，實用面積 348 呎
- 代理描述為開揚靚裝，需現場核實
- 中層 24 樓

附近
- 福利街一帶有街市、食肆同日常店舖
- 步行可到奧運站，附近多巴士

交易
- 此為代理盤，叫價未計印花稅、律師費同佣金
- 校網、景觀同寵物條款請向代理確認
- 最後更新於 ${listing.updated}`,
    profile: [
      { label: "地區", value: "大角咀福利街8號" },
      { label: "物業類型", value: "屋苑" },
      { label: "盤源類型", value: "代理盤" },
      { label: "交通", value: "近奧運地鐵站，附近多巴士" },
      { label: "景觀 / 裝修", value: "開揚靚景靚裝，需現場核實" },
      { label: "樓齡 / 樓層", value: "20" },
      { label: "寵物政策", value: "可養寵物" },
      { label: "管理費 / 差餉", value: "包差餉地租､管理費" },
    ],
    sales: [
      { date: "24/09/2026", address: "港灣豪庭 2期C 領凱 11座 16樓 LB室", price: "$1,043.8萬", area: "1005呎/--呎", psf: "$10386/--" },
      { date: "07/09/2026", address: "港灣豪庭 2期C 領凱 10座 43樓 RD室", price: "$780萬", area: "730呎/--呎", psf: "$10685/--" },
      { date: "04/09/2026", address: "港灣豪庭 2期C 領凱 9座 30樓 RA室", price: "$780萬", area: "676呎/--呎", psf: "$11538/--" },
      { date: "21/07/2026", address: "港灣豪庭 2期C 領凱 11座 33樓 RC室", price: "$860萬", area: "727呎/--呎", psf: "$11829/--" },
      { date: "17/07/2026", address: "港灣豪庭 2期C 領凱 11座 47樓 RC室", price: "$790萬", area: "727呎/--呎", psf: "$10867/--" },
      { date: "17/07/2026", address: "港灣豪庭 2期C 領凱 10座 10樓 RA室", price: "$725萬", area: "672呎/--呎", psf: "$10789/--" },
    ],
  };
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

function daysAgo(iso: string): string {
  const then = new Date(`${iso}T00:00:00Z`).getTime();
  const now = Date.now();
  const days = Math.max(0, Math.round((now - then) / 86_400_000));
  if (days === 0) return "今天";
  return `${days} 日前`;
}
