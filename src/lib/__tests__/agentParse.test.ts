import { describe, expect, test } from "bun:test";
import { applyAddition, fromDraft, readInput, resolveTags, toDraft, valuesOf } from "@/lib/agent/form";
import { parseLayout, parseListingText, parsePrice, parseSqft, priceLabel } from "@/lib/agent/parse";
import { checks, templateWriter } from "@/lib/agent/write";
import { LIMITS } from "@/lib/agent/draft";

const DESIGN =
  "太古城高山台三房兩廁，實用 685 呎，業主叫 1280 萬，向東南，內園景，近港鐵站，約睇方便。可加相同 video，想突出實用兩稱、家庭客啱住。";

describe("parseListingText", () => {
  test("reads the design's example", () => {
    const f = parseListingText(DESIGN);
    expect(f).toMatchObject({
      deal: "sale",
      estate: "太古城",
      block: "高山台",
      district: null,
      kind: null,
      price: 1280,
      sqft: 685,
      beds: 3,
      baths: 2,
      halls: null,
      floor: "",
      view: "東南・內園景",
    });
    expect(f.tags).toEqual(["內園景", "近地鐵站"]);
    expect(f.features).toEqual([]);
  });

  test("reads a rental with labels", () => {
    const f = parseListingText("【租盤】屋苑：PARK YOHO\n座數：第3座\n元朗 高層 兩房一廳一廁 實用面積約512呎 月租$14,800 有裝修 可養寵物");
    expect(f).toMatchObject({
      deal: "rent",
      estate: "PARK YOHO",
      block: "第3座",
      district: "元朗",
      price: 14800,
      sqft: 512,
      beds: 2,
      baths: 1,
      halls: 1,
      floor: "高層",
    });
    expect(f.tags).toEqual(["有裝修", "寵物友善"]);
  });

  test("infers the district only from a place the text names", () => {
    expect(parseListingText("大角咀港灣豪庭 放售 608萬")).toMatchObject({ district: "九龍", area: "大角咀" });
    expect(parseListingText("深水埗大埔道唐樓 租 9500")).toMatchObject({ district: "九龍", kind: "唐樓", price: 9500, deal: "rent" });
    expect(parseListingText("港灣豪庭 放售").district).toBeNull();
  });

  test("returns nothing for what the text does not say", () => {
    const f = parseListingText("業主想盡快處理，有興趣搵我");
    expect(f).toMatchObject({
      price: null,
      sqft: null,
      beds: null,
      baths: null,
      district: null,
      kind: null,
      floor: "",
      view: "",
      estate: "",
    });
    expect(f.tags).toEqual([]);
  });

  test("respects negations", () => {
    const f = parseListingText("沙田第一城 無海景 冇車位 未有裝修 非唐樓 售 500萬");
    expect(f.tags).toEqual([]);
    expect(f.view).toBe("");
    expect(f.kind).toBeNull();
  });

  test("does not take other amounts or areas as the price or saleable size", () => {
    const f = parseListingText("嘉湖山莊 售盤 首期60萬 管理費$2,000 叫價598萬 建築面積700呎 花園200呎");
    expect(f.price).toBe(598);
    expect(f.sqft).toBeNull();
    expect(f.warnings.join()).toContain("建築面積");
    expect(parseListingText("太和中心 連租約 現收租$12,000 售 480萬")).toMatchObject({ deal: "sale", price: 480 });
  });

  test("warns about several prices and phone numbers", () => {
    const f = parseListingText("太古城 叫價1280萬，可議至1250萬，電話 9123 4567");
    expect(f.price).toBe(1280);
    expect(f.warnings).toHaveLength(2);
    expect(f.estate).toBe("太古城");
  });
});

describe("field values", () => {
  test("price, area and layout as typed", () => {
    expect(parsePrice("HK$12.8M", "sale")).toBe(1280);
    expect(parsePrice("1,280萬", "sale")).toBe(1280);
    expect(parsePrice("1.28億", "sale")).toBe(12800);
    expect(parsePrice("12800000", "sale")).toBe(1280);
    expect(parsePrice("$14,800/月", "rent")).toBe(14800);
    expect(parsePrice("1.5萬", "rent")).toBe(15000);
    expect(parsePrice("面議", "sale")).toBeNull();
    expect(parseSqft("685 sq.ft.")).toBe(685);
    expect(parseSqft("很大")).toBeNull();
    expect(parseLayout("三房兩廳兩廁")).toEqual({ beds: 3, baths: 2, halls: 2 });
    expect(parseLayout("開放式 1浴室")).toEqual({ beds: 0, baths: 1, halls: null });
    expect(parseLayout("3房")).toEqual({ beds: 3, baths: null, halls: null });
  });
});

describe("form and writer", () => {
  const read = readInput(DESIGN, {}, null);
  const brief = {
    fields: { ...read.fields, district: "九龍" as const, kind: "私人屋苑" as const },
    picks: read.picks,
    angles: ["近交通", "校網家庭", "即住靚裝"],
  };

  test("picks at most five tags, layout following the field", () => {
    expect(resolveTags(read.picks.tags, read.fields.layout)).toEqual(["代理盤", "3房2浴室", "內園景", "近地鐵站"]);
    expect(resolveTags(read.picks.tags, "2房1浴室")).toContain("2房1浴室");
    const many = readInput("X苑 3房2廁 海景 山景 開揚 有裝修 連車位 名校網", {}, null);
    expect(many.picks.tags).toHaveLength(LIMITS.tags);
  });

  test("typed fields win over the message", () => {
    const r = readInput(DESIGN, { price: "1200萬", estate: "康怡花園" }, null);
    expect(r.fields).toMatchObject({ price: "1200萬", estate: "康怡花園", sqft: "685 呎" });
  });

  test("three titles within the limit, and different ones on request", () => {
    for (const lang of ["zh", "en"] as const) {
      const first = templateWriter.titles(brief, lang, 0);
      expect(first).toHaveLength(3);
      expect(new Set(first).size).toBe(3);
      expect(first.every((t) => [...t].length <= LIMITS.title)).toBe(true);
      expect(templateWriter.titles(brief, lang, 1)).not.toEqual(first);
    }
  });

  test("copy invents no walking minutes, school net, renovation, floor or phone number", () => {
    const all = [templateWriter.copy(brief, "zh"), templateWriter.copy(brief, "en"), ...templateWriter.titles(brief, "zh", 0)].join("\n");
    expect(all).not.toMatch(/分鐘|校網|靚裝|裝修|樓層|minute|school|renovated/);
    expect(templateWriter.copy(brief, "zh")).toContain("叫價 1,280 萬");
    expect(templateWriter.copy(brief, "en")).toContain("HK$12.8M");
    const texts = checks(brief)
      .map((c) => c.text)
      .join("\n");
    expect(texts).toContain("沒有校網資料來源");
    expect(texts).toContain("不會自動寫步行分鐘");
  });

  test("a draft needs every required field", () => {
    const written = { title: "太古城高山台三房", copy: { zh: "文案", en: "" } };
    expect(toDraft(read.fields, read.picks, [], written)).toBeNull();
    const draft = toDraft(brief.fields, brief.picks, [], written)!;
    expect(draft).toMatchObject({ price: 1280, sqft: 685, beds: 3, baths: 2, halls: null });
    expect(checks({ ...brief, fields: { ...brief.fields, layout: "3房" } }).some((c) => c.required && c.text.includes("浴室"))).toBe(true);
    // Loading it again gives the same values.
    const again = fromDraft(draft);
    expect(valuesOf(again.fields)).toEqual(valuesOf(brief.fields));
    expect(toDraft(again.fields, again.picks, [], written)).toEqual(draft);
  });

  test("立即更新 changes only what the addition speaks about", () => {
    const next = applyAddition("高層，有裝修，叫價 1250 萬", brief.fields, brief.picks);
    expect(next.fields).toMatchObject({
      floor: "高層",
      price: "1,250萬",
      estate: "太古城",
      sqft: "685 呎",
      deal: "sale",
      district: "九龍",
    });
    expect(next.picks.tags).toContain("有裝修");
  });
});

describe("things the message says the property does not have", () => {
  const rent = "放租 元朗朗屏邨 1房1廁 實用300呎 月租1萬2 ";

  test.each([
    "唔包傢俬 唔連車位 不可養寵物",
    "不包傢俬，不包車位，唔可以養寵物",
    "唔連傢俬 冇車位 唔係海景",
    "不包傢俬及車位 無海景、山景 不連租約",
    "傢俬不包 海景：無 唔近地鐵站",
  ])("%s adds no tag", (denial) => {
    const f = parseListingText(rent + denial);
    expect(f.tags).toEqual([]);
    expect(f.deal).toBe("rent");
  });

  test("still reads what is there, next to what is not", () => {
    expect(parseListingText("唔包傢俬 但有露台 連車位 無敵海景").tags).toEqual(["海景單位", "連車位", "有露台"]);
    expect(parseListingText("非常開揚 連租約").tags).toEqual(["開揚景", "連租約"]);
  });

  test("不連租約 alone does not decide sale or rent", () => {
    expect(parseListingText("港灣豪庭 不連租約").deal).toBeNull();
    expect(parseListingText("港灣豪庭 放售 608萬 不連租約").deal).toBe("sale");
  });
});

describe("spoken amounts", () => {
  test.each([
    ["月租1萬2", 12_000],
    ["月租1萬2千", 12_000],
    ["月租1萬2500", 12_500],
    ["租 1萬半", 15_000],
    ["月租一萬二", null],
    ["月租2萬8，包差餉", 28_000],
    ["月租1.5萬", 15_000],
    ["月租1萬2房1廳", 10_000],
    ["月租1萬 實用300呎", 10_000],
  ] as const)("rent: %s", (text, price) => {
    expect(parseListingText(text).price).toBe(price);
  });

  test.each([
    ["售價1億2千萬", 12_000],
    ["售 1億2000萬", 12_000],
    ["叫價1億2,000萬", 12_000],
    ["叫價1億2", 12_000],
    ["售價1億二千萬", 12_000],
    ["叫價1億2千5百萬", 12_500],
    ["叫價1.2億", 12_000],
    ["叫價1億", 10_000],
    ["叫價1億3房2廳", 10_000],
    ["叫價500萬3房", 500],
    ["叫價500萬三房", 500],
    ["叫價1千2百萬", 1200],
  ] as const)("sale: %s", (text, price) => {
    expect(parseListingText(text).price).toBe(price);
  });

  test("the price field reads the same forms", () => {
    expect(parsePrice("1萬2", "rent")).toBe(12_000);
    expect(parsePrice("1億2千萬", "sale")).toBe(12_000);
    expect(parsePrice("1億2000萬", "sale")).toBe(12_000);
  });
});

describe("labelled prices in the price field", () => {
  const typed = { estate: "太古城", sqft: "500", layout: "2房1廁" };

  test("reads the amount after 月租, 租金, 叫價 and 售價", () => {
    for (const text of ["月租 15000", "月租15000", "月租：$15,000", "租金 15000", "月租金 1萬5"])
      expect(parsePrice(text, "rent")).toBe(15_000);
    for (const text of ["叫價 438萬", "叫價438萬", "售價: HK$4.38M"]) expect(parsePrice(text, "sale")).toBe(438);
    expect(priceLabel("15000")).toBeNull();
  });

  test("a label for the other deal is not a price", () => {
    expect(parsePrice("月租 15000", "sale")).toBeNull();
    expect(parsePrice("叫價 438萬", "rent")).toBeNull();
  });

  test("the label decides sale or rent when the agent chose neither", () => {
    expect(readInput("", { ...typed, price: "月租 15000" }, null).fields.deal).toBe("rent");
    expect(readInput("放租", { ...typed, price: "叫價 438萬" }, null).fields.deal).toBe("sale");
  });

  test("a label against the agent's choice is reported and blocks the price", () => {
    const { fields, picks } = readInput("", { ...typed, price: "月租 15000" }, "sale");
    expect(fields.deal).toBe("sale");
    expect(valuesOf(fields).price).toBeNull();
    const required = checks({ fields, picks, angles: [] }).filter((c) => c.required);
    expect(required.map((c) => c.text)).toContain("價格寫明是租金，但放盤類別是售盤，請更改其中一項。");
    expect(required.some((c) => c.text.startsWith("請填寫價格"))).toBe(false);
  });
});

describe("sale or rent left unsaid", () => {
  const typed = { estate: "太古城", price: "1280萬", sqft: "500", layout: "2房1廁" };

  test("stays blank, asks the agent, and blocks publishing", () => {
    const { fields, picks } = readInput("", typed, null);
    expect(fields.deal).toBe("");
    expect(valuesOf(fields).price).toBeNull();
    const required = checks({ fields, picks, angles: [] }).filter((c) => c.required).map((c) => c.text);
    expect(required).toContain("請選擇售盤或租盤。");
    expect(required.some((t) => t.startsWith("請填寫價格"))).toBe(false);
    const written = { title: "太古城兩房", copy: { zh: "太古城放盤。", en: "" } };
    const ready = { ...fields, district: "九龍" as const, kind: "私人屋苑" as const };
    expect(toDraft(ready, picks, [], written)).toBeNull();
    expect(toDraft({ ...ready, deal: "sale" }, picks, [], written)?.price).toBe(1280);
  });

  test("the message still decides it when it says so", () => {
    expect(readInput("太古城放租，月租 15000", {}, null).fields.deal).toBe("rent");
    expect(readInput("太古城叫價 1280萬", {}, null).fields.deal).toBe("sale");
  });
});

describe("place and building names", () => {
  test("a place in front of the estate is the area, not part of the name", () => {
    expect(parseListingText("馬鞍山新港城兩房一廁，實用 450 呎，叫價 520萬")).toMatchObject({ estate: "新港城", area: "馬鞍山", district: "沙田" });
    expect(parseListingText("將軍澳 新都城 三房兩廁，實用 700 呎，叫價 900萬")).toMatchObject({ estate: "新都城", area: "將軍澳", district: null });
    // A short rest is the name itself.
    expect(parseListingText("大埔中心 兩房 叫價 500萬").estate).toBe("大埔中心");
    expect(parseListingText("太古城高山台三房").estate).toBe("太古城");
  });

  test("a street with a building type is left for the agent", () => {
    const facts = parseListingText("大埔道 唐樓 兩房，實用 400 呎，叫價 400萬");
    expect(facts).toMatchObject({ estate: "", block: "", district: null, kind: "唐樓" });
    expect(facts.warnings).toContain("「大埔道」似是街道，請填寫大廈名稱。");
  });

  test("the copy does not repeat the area", () => {
    const { fields, picks } = readInput("新港城兩房，實用 450 呎，叫價 520萬", {}, null);
    const copy = templateWriter.copy({ fields: { ...fields, estate: "馬鞍山新港城", area: "馬鞍山" }, picks, angles: [] }, "zh");
    expect(copy).toStartWith("馬鞍山新港城放盤");
  });
});
