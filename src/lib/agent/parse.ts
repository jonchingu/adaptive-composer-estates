import type { Deal, District, Kind } from "@/lib/estate/catalog";

/**
 * Reads a WhatsApp / owner message into listing facts. Pure and deterministic, no model calls.
 * A value is only returned when the text says it; anything unsure is left empty for the agent.
 */
export type Facts = {
  deal: Deal | null;
  estate: string;
  block: string;
  area: string;
  district: District | null;
  kind: Kind | null;
  /** Sale: 萬. Rent: HKD per month. */
  price: number | null;
  sqft: number | null;
  beds: number | null;
  baths: number | null;
  halls: number | null;
  floor: string;
  view: string;
  /** Tags the text supports, most telling first (the layout tag is added by the form). */
  tags: string[];
  features: string[];
  /** Things the agent should look at, found while reading. */
  warnings: string[];
};

const DIGITS: Record<string, number> = { 一: 1, 二: 2, 兩: 2, 两: 2, 雙: 2, 單: 1, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
const N = "(\\d{1,2}|[一二兩两雙單三四五六七八九])";
const toCount = (s: string) => DIGITS[s] ?? Number(s);
const toNumber = (s: string) => Number(s.replace(/,/g, ""));

/**
 * "No" in front of a word: 唔包傢俬, 不可養寵物, 唔係海景, 冇車位, and lists such as 不包傢俬及車位.
 * When unsure, a missed tag is better than advertising something the property doesn't have.
 */
const NEGATION =
  /(?:無|冇|沒有|没有|沒|没|唔|不|非|未|免)(?:係|是|可以|可|能|准|得|包|連|設|有|帶|送|提供|享|近)*\s*(?:(?:傢[俬私]|車位|海景|山景|園景|露台|平台|天台|花園|裝修|寵物)[、及和同或\/])*\s*$/;
/** "No" written after the word: 海景：無, 傢俬不包. */
const DENIED_AFTER = /^\s*(?:[:：]\s*(?:無|冇|沒有|没有|不|否)|不包|唔包|欠奉)/;

/** True when the pattern appears at least once without being denied. */
function says(text: string, pattern: RegExp): boolean {
  for (const m of text.matchAll(new RegExp(pattern.source, "gi"))) {
    const before = text.slice(Math.max(0, m.index - 12), m.index);
    if (!NEGATION.test(before) && !DENIED_AFTER.test(text.slice(m.index + m[0].length))) return true;
  }
  return false;
}

const CHINESE_DIGIT_AFTER_UNIT = /(?<=\d\s?[億萬万]|\d千)[一二兩两三四五六七八九](?![房睡廳廁浴衛個套邊面年成線號])/g;
/** What may not follow a lone digit for it to be part of the amount: 500萬3房 is not 503萬. */
const NOT_AMOUNT = "(?!,\\d|[\\d.房睡廳呎尺廁浴衛個期座樓年月日號成%])";

/**
 * Spoken amounts become plain figures before anything reads them, so no part is silently dropped:
 * 1億2千萬 and 1億2000萬 → 12000萬, 1千2百萬 → 1200萬. For rent, 1萬2 → 12000.
 */
function expandAmounts(input: string, deal: Deal): string {
  const thousands = (a?: string, b?: string) => Number(a ?? 0) * 1000 + Number(b ?? 0) * 100;
  let text = input.replace(CHINESE_DIGIT_AFTER_UNIT, (d) => String(DIGITS[d]));

  const yi = new RegExp(
    `(\\d+(?:\\.\\d+)?)\\s*億\\s*(?:(半)|(\\d)千(?:(\\d)百?${NOT_AMOUNT})?|(\\d{1,3},?\\d{3}|\\d{3,4})(?![\\d呎尺])|(\\d)${NOT_AMOUNT})?\\s*[萬万]?`,
    "g",
  );
  text = text.replace(yi, (_, n, half, qian, bai, wan, lone) => {
    const rest = half ? 5000 : wan ? toNumber(wan) : thousands(qian ?? lone, bai);
    return `${Math.round(Number(n) * 10_000 + rest)}萬`;
  });
  text = text.replace(/(\d)千(?:(\d)百)?\s*(?=[萬万])/g, (_, qian, bai) => String(thousands(qian, bai)));

  if (deal === "rent") {
    const wan = new RegExp(`(\\d+)[萬万](?:(半)|(\\d)千(?:(\\d)百?${NOT_AMOUNT})?|(\\d{3,4})(?![\\d呎尺])|(\\d)${NOT_AMOUNT})`, "g");
    text = text.replace(wan, (_, n, half, qian, bai, rest, lone) => {
      const extra = half ? 5000 : rest ? Number(rest) : thousands(qian ?? lone, bai);
      return String(Number(n) * 10_000 + extra);
    });
  }
  return text;
}

/** Amounts that are about something other than the asking price or rent. */
const NOT_THE_PRICE =
  /(?:首期|按金|訂金|佣金|管理費|差餉|地價|印花稅|裝修費|呎價|呎租|原價|買入價?|估價|現收租|現租|收租|回報)[^\d,。;\n]{0,5}$/;

function amounts(text: string, pattern: RegExp) {
  const found: RegExpExecArray[] = [];
  for (const m of text.matchAll(pattern)) {
    if (!NOT_THE_PRICE.test(text.slice(Math.max(0, m.index - 10), m.index))) found.push(m);
  }
  return found;
}

const unique = (values: number[]) => [...new Set(values)];

function salePrices(input: string): number[] {
  const text = expandAmounts(input, "sale");
  const units = amounts(text, /(?:HK)?\$?\s*(\d[\d,]*(?:\.\d+)?)\s*(億|萬|万|million\b|M\b)/gi).map((m) => {
    const unit = m[2].toLowerCase();
    return toNumber(m[1]) * (unit === "億" ? 10_000 : unit === "m" || unit === "million" ? 100 : 1);
  });
  const dollars = amounts(text, /\$\s*(\d{1,3}(?:,\d{3}){2,}|\d{7,})/g).map((m) => toNumber(m[1]) / 10_000);
  const bare = amounts(text, /(?:叫價|售價|放盤價)\s*:?\s*(?:HK)?\$?\s*(\d{3,5})(?![\d,.]|\s*(?:億|萬|万|M\b|呎|尺))/gi).map((m) =>
    toNumber(m[1]),
  );
  // Under 100萬 is a rent written in 萬 (月租 1.5萬) or not a price at all.
  return unique([...units, ...dollars, ...bare].filter((v) => v >= 100 && v < 10_000_000));
}

function rentPrices(input: string): number[] {
  const text = expandAmounts(input, "rent");
  const scale = (unit: string | undefined) => (!unit ? 1 : unit.toLowerCase() === "k" ? 1000 : 10_000);
  const labelled = amounts(
    text,
    /(?:月租|租金|叫租|放租|租價|租)\s*(?:約|為|:)?\s*(?:HK)?\$?\s*(\d[\d,]*(?:\.\d+)?)\s*(萬|万|k)?(?!\s*(?:呎|尺))/gi,
  );
  const monthly = amounts(text, /(?:HK)?\$?\s*(\d[\d,]*(?:\.\d+)?)\s*(萬|万|k)?\s*(?:元|蚊)?\s*(?:\/\s*月|每月|\/\s*month|per month)/gi);
  const dollars = amounts(text, /\$\s*(\d[\d,]*(?:\.\d+)?)\s*(萬|万|k)?/gi);
  const pick = labelled.length || monthly.length ? [...labelled, ...monthly] : dollars;
  return unique(pick.map((m) => toNumber(m[1]) * scale(m[2])).filter((v) => v >= 1000 && v < 1_000_000));
}

function dealOf(text: string): Deal | null {
  if (says(text, /連租約|收租|回報/)) return "sale";
  if (/租盤|放租|出租|招租|for rent|to let/i.test(text)) return "rent";
  if (/售|賣|叫價|for sale/i.test(text) || salePrices(text).length) return "sale";
  // 不連租約 is about a tenancy, not an offer to rent out.
  if (/租(?!約)|rent/i.test(text)) return "rent";
  return null;
}

/** The words that may go before a typed price, each saying which kind of listing it is. */
const PRICE_LABEL = /^(?:(月租金?|租金)|叫價|售價)\s*:?\s*/;

/** Sale or rent as the typed price's own label says it; null when it has none. */
export function priceLabel(input: string): Deal | null {
  const m = PRICE_LABEL.exec(input.normalize("NFKC").trim());
  return m ? (m[1] ? "rent" : "sale") : null;
}

/** A price typed into the price field, in the deal's unit. Null when its label says the other deal. */
export function parsePrice(input: string, deal: Deal): number | null {
  const label = priceLabel(input);
  if (label && label !== deal) return null;
  const text = expandAmounts(input.normalize("NFKC").trim().replace(PRICE_LABEL, ""), deal);
  const m = /^(?:HK)?\$?\s*(\d[\d,]*(?:\.\d+)?)\s*(億|萬|万|million|M|k)?\s*(?:元|蚊)?\s*(?:\/\s*月(?:租)?)?$/i.exec(text);
  if (!m) return null;
  const value = toNumber(m[1]);
  const unit = m[2]?.toLowerCase();
  const dollars =
    unit === "億" ? value * 1e8 : unit === "萬" || unit === "万" ? value * 1e4 : unit === "m" || unit === "million" ? value * 1e6 : null;
  let out: number;
  if (deal === "rent") out = dollars ?? (unit === "k" ? value * 1000 : value);
  // A bare sale figure is 萬 (1280), unless it is clearly in dollars (12,800,000).
  else if (dollars !== null) out = dollars / 1e4;
  else out = unit === "k" ? value / 10 : value >= 100_000 ? value / 1e4 : value;
  out = Math.round(out * 100) / 100;
  return out > 0 ? out : null;
}

export function parseSqft(input: string): number | null {
  const m = /^(?:約)?\s*(\d[\d,]*)\s*(?:呎|尺|平方呎|方呎|sq\.?\s*f(?:ee)?t\.?)?$/i.exec(input.normalize("NFKC").trim());
  const value = m ? toNumber(m[1]) : 0;
  return value > 0 && value <= 100_000 ? value : null;
}

/** 3房2浴室, 三房兩廳兩廁, 開放式 */
export function parseLayout(input: string): { beds: number | null; baths: number | null; halls: number | null } {
  const text = input.normalize("NFKC");
  const count = (pattern: string) => {
    const m = new RegExp(`${N}\\s*(?:個)?(?:${pattern})`, "i").exec(text);
    return m ? toCount(m[1]) : null;
  };
  const beds = count("睡?房|bed(?:room)?s?\\b|br\\b");
  return {
    beds: beds ?? (/開放式|studio/i.test(text) ? 0 : null),
    baths: count("浴室|廁所|廁|衞生間|洗手間|衞|衛|浴|bath(?:room)?s?\\b"),
    halls: count("廳"),
  };
}

function sqftOf(text: string): { sqft: number | null; builtOnly: boolean } {
  const unit = "(?:平方呎|方呎|呎(?![價租])|尺|sq\\.?\\s*f(?:ee)?t\\.?)";
  const labelled = new RegExp(`實用(?:面積)?\\s*(?:約|為|:)?\\s*(\\d[\\d,]*)\\s*${unit}?`, "i").exec(text);
  if (labelled) return { sqft: toNumber(labelled[1]) || null, builtOnly: false };
  for (const m of text.matchAll(new RegExp(`(\\d[\\d,]*)\\s*${unit}`, "gi"))) {
    const before = text.slice(Math.max(0, m.index - 7), m.index);
    if (/(?:建築|建|花園|天台|平台|露台|呎價|呎租|@|\$)[^\d,。;\n]{0,4}$/.test(before)) continue;
    const value = toNumber(m[1]);
    if (value >= 50 && value <= 100_000) return { sqft: value, builtOnly: false };
  }
  return { sqft: null, builtOnly: /建築(?:面積)?[^\d\n]{0,4}\d/.test(text) };
}

/** Neighbourhoods that name their district. Longest first, so 九龍塘 wins over 九龍. */
const AREAS: [string, District][] = (
  [
    ["九龍", "大角咀 旺角 尖沙咀 深水埗 長沙灣 佐敦 油麻地 紅磡 土瓜灣 九龍塘 何文田 太子 石硤尾 九龍城 啟德"],
    ["沙田", "大圍 火炭 馬鞍山 石門"],
    ["大埔", "太和 白石角"],
    ["元朗", "洪水橋 屏山 錦田"],
  ] as const
)
  .flatMap(([district, names]) => names.split(" ").map((name): [string, District] => [name, district]))
  .sort((a, b) => b[0].length - a[0].length);

const DISTRICT_NAMES: District[] = ["天水圍", "元朗", "大埔", "沙田", "九龍"];

/** Places outside the districts the site covers. Read as the area so they don't become the estate. */
const OTHER_PLACES =
  "將軍澳 坑口 調景嶺 西貢 荃灣 屯門 葵涌 青衣 東涌 上水 粉嶺 北角 鰂魚涌 灣仔 銅鑼灣 中環 上環 西環 西營盤 香港仔 柴灣 筲箕灣 黃埔 觀塘 藍田 油塘 牛頭角 九龍灣 鑽石山 黃大仙 新蒲崗 美孚 荔枝角 跑馬地 薄扶林 馬灣".split(" ");

/** The name appears as a place, not as part of a road (大埔道 is in 深水埗). */
const asPlace = (text: string, name: string) => new RegExp(`${name}(?!道|公路)`).test(text);

function placeOf(text: string): { area: string; district: District | null; warnings: string[] } {
  const area = AREAS.find(([name]) => asPlace(text, name));
  if (area) return { area: area[0], district: area[1], warnings: [] };
  const found = DISTRICT_NAMES.filter((name) => asPlace(text, name));
  return {
    area: "",
    district: found[0] ?? null,
    warnings: found.length > 1 ? [`訊息提及多個地區（${found.join("、")}），請核對地區。`] : [],
  };
}

function kindOf(text: string): Kind | null {
  if (says(text, /村屋|丁屋/)) return "村屋";
  if (says(text, /唐樓/)) return "唐樓";
  if (says(text, /豪宅/)) return "豪宅";
  if (says(text, /私人屋苑|大型屋苑|私樓/)) return "私人屋苑";
  return null;
}

function floorOf(text: string): string {
  const band = /中高層|中低層|高層|中層|低層|頂層|全幢|地下(?!鐵)/.exec(text);
  if (band) return band[0];
  const no = /(?<!\d)(\d{1,2})\s*(?:樓|\/F)(?![宇\d])/i.exec(text);
  return no ? `${no[1]}樓` : "";
}

function viewOf(text: string): string {
  const parts: string[] = [];
  const facing =
    /(?:座向|向)\s*:?\s*(東南|東北|西南|西北|東|南|西|北)/.exec(text) ??
    /(東南|東北|西南|西北|[東南西北])向/.exec(text) ??
    /(?:^|[\s,、。·・|])(東南|東北|西南|西北)(?=$|[\s,、。·・|])/.exec(text);
  if (facing) parts.push(facing[1]);
  for (const view of ["內園景", "泳池景", "園景", "海景", "山景", "河景", "池景", "開揚景", "街景"]) {
    // 內園景 already covers 園景, 泳池景 covers 池景.
    if (!parts.some((p) => p.includes(view)) && says(text, new RegExp(view))) parts.push(view);
  }
  if (!parts.includes("開揚景") && says(text, /開揚/)) parts.push("開揚景");
  return parts.join("・");
}

const TAG_RULES: [string, RegExp][] = [
  ["內園景", /內園景/],
  ["海景單位", /海景/],
  ["山景", /山景/],
  ["開揚景", /開揚/],
  ["近地鐵站", /(?:近|鄰近|步行[^,。;\n]{0,6})(?:港鐵|地鐵|鐵路)|(?:港鐵|地鐵)(?:站)?(?:上蓋|旁)/],
  ["有裝修", /有裝修|靚裝|新裝修|全新裝修|豪裝|精裝|剛裝修|裝修新淨/],
  ["連車位", /連車位|連(?:一個)?車位|有車位|包車位|自設車位/],
  ["名校網", /名校網/],
  ["少有戶型", /少有戶型|罕有戶型|罕有單位/],
  ["低密度屋苑", /低密度/],
  ["有露台", /露台/],
  ["有平台", /(?:連|有|大)平台/],
  ["有天台", /(?:連|有)天台/],
  ["有花園", /(?:連|私家|有)花園/],
  ["套房", /套房|[一二兩三1-3]套/],
  ["即時交吉", /交吉/],
  ["連租約", /連租約/],
  ["連傢俬", /連(?:全屋)?傢[俬私]|包傢[俬私]/],
  ["寵物友善", /可養寵物|寵物友善/],
  ["急售", /急售|急放|急讓/],
];

const FEATURE_RULES: [string, RegExp][] = [
  ["環境清靜", /清靜|寧靜|安靜/],
  ["生活配套齊全", /配套齊|生活配套|配套完善/],
  ["採光充足", /採光|光猛|陽光充足/],
  ["間隔實用", /間隔實用|間隔四正|間隔方正|方正實用/],
  ["私隱度高", /私隱(?:度)?(?:高|好|十足)/],
  ["空間寬敞", /寬敞|寬闊/],
  ["收納充足", /收納|儲物(?:空間)?(?:多|充足)/],
  ["社區治安良好", /治安(?:好|良好)/],
  ["大廈管理完善", /管理(?:完善|良好|好)/],
];

export const supportedBy = <T extends string>(text: string, rules: [T, RegExp][]) =>
  rules.filter(([, pattern]) => says(text, pattern)).map(([name]) => name);

/** Where a building name stops: punctuation, a spec (3房, 685呎) or a word about price, floor or facing. */
const HEAD_END =
  /[\s,，。、;；|/·・!！:：()（）]|(?:\d[\d,.]*|[一二兩三四五六七八九])\s*(?:睡?房|呎|尺|萬|廳|億)|開放式|實用|建築|高層|中層|低層|向[東南西北]|[東南西北]{1,2}向|叫價|售價|月租|租金|放租|出租|放售|租盤|售盤|\$|HK/;
const LEAD = /^(?:\s|[^\p{L}\p{N}]|急售|急租|急放|筍盤|靚盤|新盤|放盤|放售|放租|出售|出租|租盤|售盤|業主|代理)+/u;
const BLOCK_LIKE = /^(?:第?[\d一二三四五六七八九十A-Z]{1,3}\s*[期座].*|.{1,6}(?:台|閣|軒|座|樓))$/;
const NOT_A_NAME = /房|呎|裝修|近|業主|你好|港鐵|地鐵|景$|^向|[想盡搵請睇]|有興趣|價|唐樓|村屋|丁屋|豪宅|洋房/;
/** A road, not a building: 大埔道, 彌敦道, 廣東道. */
const STREET = /(?:道|路|街|里)$/;

type Name = { estate: string; block: string; area: string; warnings: string[] };

function nameOf(text: string): Name {
  const label = (names: string) => new RegExp(`(?:${names})\\s*[:：]\\s*([^,，。;；\\n]+)`).exec(text)?.[1].trim() ?? "";
  let estate = label("屋苑|屋苑名稱|樓盤名稱");
  let block = label("座數|大廈|座數\\s*\\/\\s*大廈");
  if (estate) return { estate, block, area: "", warnings: [] };

  const first = text.split("\n").find((line) => line.trim()) ?? "";
  let rest = first.replace(LEAD, "");
  const take = () => {
    // A Latin name keeps its spaces (PARK YOHO).
    const latin = /^[A-Za-z][A-Za-z0-9.'&-]*(?: [A-Za-z0-9.'&-]*[A-Za-z][A-Za-z0-9.'&-]*)*/.exec(rest)?.[0];
    const end = latin ? latin.length : (HEAD_END.exec(rest)?.index ?? rest.length);
    const head = rest.slice(0, end).trim();
    rest = rest.slice(end).replace(/^[\s·・]+/, "");
    return head;
  };
  const isPlace = (name: string) =>
    DISTRICT_NAMES.includes(name as District) || AREAS.some(([place]) => place === name) || OTHER_PLACES.includes(name);

  let head = take();
  let area = "";
  // 將軍澳 新都城: the place first, then the name.
  if (isPlace(head)) {
    area = head;
    head = take();
  }
  // 馬鞍山新港城: the place is not part of the name. A short rest is (大埔中心, 啟德1號).
  const prefix = [...AREAS.map(([place]) => place), ...DISTRICT_NAMES, ...OTHER_PLACES]
    .sort((a, b) => b.length - a.length)
    .find((place) => head.startsWith(place) && [...head].length - [...place].length >= 3);
  if (prefix) {
    area ||= prefix;
    head = head.slice(prefix.length);
  }
  const none = (warnings: string[] = []): Name => ({ estate: "", block, area, warnings });
  if (head.length < 2 || head.length > 16 || isPlace(head) || NOT_A_NAME.test(head)) return none();
  if (STREET.test(head)) return none([`「${head}」似是街道，請填寫大廈名稱。`]);

  // 太古城高山台 → 太古城 + 高山台
  const joined = /^(.+?(?:城|花園|苑|邨|灣|中心|豪庭|山莊|新村))(.{1,5}(?:台|閣|軒|座)|第?[\d一二三四五六七八九十]{1,3}[期座].*)$/.exec(
    head,
  );
  if (joined) return { estate: joined[1], block: block || joined[2], area, warnings: [] };

  estate = head;
  const next = rest.split(HEAD_END)[0]?.trim() ?? "";
  const seat = /^第?[\d一二三四五六七八九十A-Z]{1,3}\s*[期座]/.exec(rest)?.[0];
  if (!block) block = seat ?? (BLOCK_LIKE.test(next) && !NOT_A_NAME.test(next) ? next : "");
  return { estate, block, area, warnings: [] };
}

export function parseListingText(input: string): Facts {
  const text = input.normalize("NFKC");
  const deal = dealOf(text);
  const prices = deal === "rent" ? rentPrices(text) : salePrices(text);
  const { sqft, builtOnly } = sqftOf(text);
  const place = placeOf(text);
  const name = nameOf(text);
  const warnings = [...place.warnings, ...name.warnings];

  if (prices.length > 1) warnings.push(`訊息有多個價格（${prices.join("、")}），只取第一個，請核對。`);
  if (builtOnly) warnings.push("訊息只有建築面積，請補填實用面積。");
  if (/(?<![\d,$])[2-9]\d{3}[ -]?\d{4}(?![\d,])/.test(text)) warnings.push("訊息內有電話號碼，不會寫入公開內容。");

  return {
    deal,
    estate: name.estate,
    block: name.block,
    area: place.area || name.area,
    district: place.district,
    kind: kindOf(text),
    price: prices[0] ?? null,
    sqft,
    ...parseLayout(text),
    floor: floorOf(text),
    view: viewOf(text),
    tags: supportedBy(text, TAG_RULES),
    features: supportedBy(text, FEATURE_RULES),
    warnings,
  };
}
