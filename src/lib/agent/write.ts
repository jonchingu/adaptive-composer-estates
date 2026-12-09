import type { District } from "@/lib/estate/catalog";
import { LIMITS } from "./draft";
import { type Fields, resolveTags, valuesOf, type Picks } from "./form";
import { priceLabel } from "./parse";

/**
 * Titles, promo copy and the agent's checklist, built from templates over the confirmed fields.
 * Every clause comes from a field or chip the agent can see; a missing fact drops its clause.
 */
export type Lang = "zh" | "en";

export type Brief = { fields: Fields; picks: Picks; angles: string[] };

export type ListingWriter = {
  /** Three title choices; a higher `round` asks for different ones. */
  titles(brief: Brief, lang: Lang, round: number): string[];
  copy(brief: Brief, lang: Lang): string;
};

const ZH_COUNT = ["零", "一", "兩", "三", "四", "五", "六", "七", "八", "九"];
const length = (s: string) => [...s].length;

/** Joins as many parts as fit in the title limit; a single over-long part is cut. */
function fit(parts: string[], max: number, joiner = "・"): string {
  let out = "";
  for (const part of parts.filter(Boolean)) {
    const next = out ? `${out}${joiner}${part}` : part;
    if (length(next) > max) break;
    out = next;
  }
  return out || [...(parts.find(Boolean) ?? "")].slice(0, max).join("");
}

function facts({ fields, picks, angles }: Brief) {
  const tags = resolveTags(picks.tags, fields.layout);
  const has = (tag: string) => tags.includes(tag);
  return { ...valuesOf(fields), tags, has, features: picks.features, angles, fields };
}

/** A phrase per chosen angle, only where the facts back it up. */
function anglePhrases(f: ReturnType<typeof facts>): string[] {
  const rent = f.fields.deal === "rent";
  const phrases: Record<string, string> = {
    家庭自住: rent ? "家庭租住之選" : "家庭自住之選",
    投資收租: rent ? "" : "投資收租可留意",
    急售: rent ? "急租盤" : "急售盤",
    豪宅感: "格調之選",
    近交通: f.has("近地鐵站") ? "近鐵路站" : "",
    性價比: "預算之選",
    即住靚裝: f.has("有裝修") ? (f.has("即時交吉") ? "靚裝即住" : "靚裝單位") : "",
    景觀開揚: f.fields.view,
    生活配套: f.features.includes("生活配套齊全") ? "生活配套齊全" : "",
    校網家庭: f.has("名校網") ? "名校網家庭盤" : "",
  };
  return f.angles.map((angle) => phrases[angle] ?? "").filter(Boolean);
}

function zhTitles(brief: Brief): string[] {
  const f = facts(brief);
  const { estate, block, view, area, district, deal, price } = f.fields;
  const name = `${estate}${block}`.trim();
  const rooms = f.beds === null ? "" : f.beds === 0 ? "開放式" : `${ZH_COUNT[f.beds] ?? f.beds}房`;
  const baths = f.baths ? `${ZH_COUNT[f.baths] ?? f.baths}廁` : "";
  const sqft = f.sqft ? `實用${f.sqft}呎` : "";
  const kind = deal === "rent" ? "租盤" : "放盤";
  const asking = f.price ? (deal === "rent" ? `月租$${f.price.toLocaleString("en-HK")}` : `叫價${price.replace(/^HK\$?/i, "")}`) : "";
  const phrases = anglePhrases(f);
  const standout = f.tags.find((t) => !/代理盤|房|開放式/.test(t)) ?? "";
  const max = LIMITS.title;
  return [
    fit([`${name}${rooms}`, view || standout || sqft, phrases[0] ?? kind], max),
    fit([`${view}${rooms}${baths}` || kind, name], max),
    fit([`${estate}${phrases[0] ?? kind}`, `${rooms}${sqft}`], max),
    fit([`${name}${rooms}${kind}`, asking], max),
    fit([`${area || district}${name}`, `${rooms}${baths}`, standout || sqft], max),
    fit([name, sqft, asking], max),
    fit([phrases[1] ?? standout, `${name}${rooms}`, asking], max),
  ];
}

const EN_DISTRICT: Record<District, string> = {
  元朗: "Yuen Long",
  天水圍: "Tin Shui Wai",
  大埔: "Tai Po",
  沙田: "Sha Tin",
  九龍: "Kowloon",
};

const EN_WORDS: Record<string, string> = {
  內園景: "garden view",
  園景: "garden view",
  海景: "sea view",
  海景單位: "sea view",
  山景: "mountain view",
  河景: "river view",
  池景: "pool view",
  泳池景: "pool view",
  開揚景: "open view",
  街景: "street view",
  東: "east-facing",
  南: "south-facing",
  西: "west-facing",
  北: "north-facing",
  東南: "south-east facing",
  東北: "north-east facing",
  西南: "south-west facing",
  西北: "north-west facing",
  近地鐵站: "near an MTR station",
  有裝修: "renovated",
  連車位: "parking space included",
  名校網: "popular school net",
  少有戶型: "rarely available layout",
  低密度屋苑: "low-density development",
  有露台: "balcony",
  有平台: "flat roof",
  有天台: "rooftop",
  有花園: "private garden",
  套房: "en-suite",
  即時交吉: "vacant possession",
  連租約: "sold with tenancy",
  連傢俬: "furnished",
  寵物友善: "pet friendly",
  急售: "urgent sale",
  環境清靜: "quiet surroundings",
  生活配套齊全: "amenities close by",
  採光充足: "good natural light",
  間隔實用: "practical layout",
  私隱度高: "good privacy",
  空間寬敞: "spacious",
  收納充足: "ample storage",
  社區治安良好: "safe neighbourhood",
  大廈管理完善: "well-managed building",
};

/** Terms without a fixed translation are left out rather than guessed. */
const english = (terms: string[]) => [...new Set(terms.map((t) => EN_WORDS[t.trim()]).filter(Boolean))];
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function enRooms(beds: number | null) {
  return beds === null ? "" : beds === 0 ? "Studio" : `${beds}-bedroom`;
}

function enPrice(price: number, deal: string) {
  return deal === "rent"
    ? `HK$${price.toLocaleString("en-HK")}/month`
    : `HK$${(price / 100).toLocaleString("en-HK", { maximumFractionDigits: 2 })}M`;
}

function enTitles(brief: Brief): string[] {
  const f = facts(brief);
  const { estate, block, view, deal } = f.fields;
  const name = `${estate} ${block}`.trim();
  const rooms = enRooms(f.beds);
  const kind = deal === "rent" ? "for rent" : "for sale";
  const price = f.price ? enPrice(f.price, deal) : "";
  const sqft = f.sqft ? `${f.sqft} sq ft` : "";
  const seen = english(view.split(/[・,，、\s]+/))[0] ?? "";
  const max = LIMITS.title;
  return [
    fit([estate, rooms, kind], max, " "),
    fit([rooms || sqft, estate], max, " · "),
    fit([estate, price], max, " · "),
    fit([name, sqft], max, " · "),
    fit([capital(seen), estate], max, " · "),
    fit([rooms, kind, price], max, " "),
  ];
}

function zhCopy(brief: Brief): string {
  const f = facts(brief);
  const { estate, block, view, floor, area, district, deal } = f.fields;
  const rent = deal === "rent";
  // 馬鞍山新港城 already says where it is.
  const place = area || district;
  const head = [
    `${estate.startsWith(place) ? "" : place}${estate}${block}${rent ? "租盤" : "放盤"}`,
    f.sqft ? `實用面積 ${f.sqft.toLocaleString("en-HK")} 呎` : "",
    resolveTags(["@layout"], f.fields.layout)[0] ?? "",
    f.price ? (rent ? `月租 $${f.price.toLocaleString("en-HK")}` : `叫價 ${f.price.toLocaleString("en-HK")} 萬`) : "",
  ];
  const extras = f.tags.filter((t) => !/^代理盤$|房|^開放式/.test(t));
  const phrases = anglePhrases(f).filter((p) => p !== view);
  const lines = [
    floor ? `- 樓層：${floor}` : "",
    view ? `- 景觀／座向：${view}` : "",
    extras.length ? `- 特點：${extras.join("、")}` : "",
    f.features.length ? `- 居住感受：${f.features.join("、")}` : "",
    phrases.length ? `- ${phrases.join("、")}` : "",
  ].filter(Boolean);
  return [`${head.filter(Boolean).join("，")}。`, ...lines, "資料由代理提供，一切以實地視察及正式文件為準。"]
    .join("\n")
    .slice(0, LIMITS.copy);
}

function enCopy(brief: Brief): string {
  const f = facts(brief);
  const { estate, block, view, district, deal } = f.fields;
  const rent = deal === "rent";
  const where = district ? ` in ${EN_DISTRICT[district]}` : "";
  const layout = [enRooms(f.beds), f.baths === null ? "" : `${f.baths} bathroom${f.baths === 1 ? "" : "s"}`].filter(Boolean).join(", ");
  const lines = [
    `${`${estate} ${block}`.trim()}${where}, ${rent ? "for rent" : "for sale"}.`,
    f.sqft ? `- Saleable area: ${f.sqft.toLocaleString("en-HK")} sq ft` : "",
    layout ? `- Layout: ${layout}` : "",
    f.price ? `- ${rent ? "Rent" : "Asking price"}: ${enPrice(f.price, deal)}` : "",
  ];
  const seen = english(view.split(/[・,，、\s]+/));
  const extras = english(f.tags).filter((w) => !seen.includes(w));
  if (seen.length) lines.push(`- View and facing: ${seen.join(", ")}`);
  if (extras.length) lines.push(`- Highlights: ${extras.join(", ")}`);
  const living = english(f.features);
  if (living.length) lines.push(`- Living here: ${living.join(", ")}`);
  lines.push("Details are provided by the agent. Please verify them at a viewing and against formal documents.");
  return lines.filter(Boolean).join("\n").slice(0, LIMITS.copy);
}

export const templateWriter: ListingWriter = {
  titles(brief, lang, round) {
    const pool = [...new Set((lang === "zh" ? zhTitles(brief) : enTitles(brief)).map((t) => t.trim()).filter(Boolean))];
    if (pool.length <= 3) return pool;
    const start = (round * 3) % pool.length;
    return [0, 1, 2].map((i) => pool[(start + i) % pool.length]);
  },
  copy: (brief, lang) => (lang === "zh" ? zhCopy(brief) : enCopy(brief)),
};

export type Check = { required: boolean; text: string };

/** 需要經紀確認內容. Required items block publishing. */
export function checks(brief: Brief, warnings: string[] = []): Check[] {
  const f = facts(brief);
  const { fields, angles } = f;
  const out: Check[] = [];
  const need = (missing: boolean, text: string) => missing && out.push({ required: true, text });
  const note = (when: boolean, text: string) => when && out.push({ required: false, text });

  need(!fields.estate.trim(), "請填寫屋苑名稱。");
  need(!fields.district, "請選擇地區（目前只支援元朗、天水圍、大埔、沙田、九龍）。");
  need(!fields.kind, "請選擇物業類別。");
  need(!fields.deal, "請選擇售盤或租盤。");
  const label = priceLabel(fields.price);
  const clash = !!fields.deal && label !== null && label !== fields.deal;
  need(clash, `價格寫明是${label === "rent" ? "租金" : "售價"}，但放盤類別是${fields.deal === "rent" ? "租盤" : "售盤"}，請更改其中一項。`);
  need(!!fields.deal && !f.price && !clash, "請填寫價格，例如 1280萬、HK$12.8M，租盤填月租。");
  need(!f.sqft, "請填寫實用面積（呎）。");
  need(f.beds === null || f.baths === null, "請在「間隔」寫明房數及浴室數目，例如 3房2浴室。");
  need(!f.tags.length, "請最少選一個標籤。");

  note(!!fields.estate, "請核對屋苑及座數名稱。");
  note(!fields.floor.trim(), "未提供樓層／單位，發布後會顯示「未提供」，可先補填。");
  note(fields.deal === "sale" && f.halls === null, "未提供廳數，買盤頁只會顯示房數，可在「間隔」補上廳數。");
  note(f.has("近地鐵站"), "「近地鐵站」可保留，但不會自動寫步行分鐘。");
  note(f.has("名校網"), "只會寫「名校網」字眼，沒有校網資料來源，不會填校網編號。");
  note(!f.has("名校網"), "沒有校網資料來源，文案不會生成校網字眼。");
  note(angles.includes("近交通") && !f.has("近地鐵站"), "沒有交通資料，文案不會寫「近交通」。");
  note(angles.includes("即住靚裝") && !f.has("有裝修"), "沒有裝修資料，文案不會寫「靚裝」。");
  note(angles.includes("景觀開揚") && !fields.view, "沒有景觀資料，文案不會寫景觀。");
  note(angles.includes("校網家庭") && !f.has("名校網"), "沒有名校網資料，文案不會寫校網。");
  note(angles.includes("生活配套") && !f.features.includes("生活配套齊全"), "沒有生活配套資料，文案不會寫配套。");
  note(angles.includes("急售"), "文案會寫急售／急租，請確認業主同意。");
  for (const warning of warnings) out.push({ required: false, text: warning });
  return out;
}
