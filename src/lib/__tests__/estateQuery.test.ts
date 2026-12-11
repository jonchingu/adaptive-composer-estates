import { describe, expect, test } from "bun:test";
import { applyFilters, EMPTY_FILTERS, parseQuery } from "@/lib/estate/catalog";
import { LISTINGS } from "@/lib/estate/fixtures";

const search = (text: string) => {
  const { filters, rest } = parseQuery(text, EMPTY_FILTERS);
  return applyFilters(LISTINGS, filters, rest);
};

describe("parseQuery", () => {
  test("words that set a filter are not matched as listing text", () => {
    const { filters, rest } = parseQuery("租 元朗", EMPTY_FILTERS);
    expect(filters.deal).toBe("rent");
    expect(filters.district).toBe("元朗");
    expect(rest).toBe("");
    const found = search("租 元朗");
    expect(found.length).toBeGreaterThan(0);
    expect(found.every((l) => l.deal === "rent" && l.district === "元朗")).toBe(true);
  });

  test("以下 means under: 800萬以下 keeps 608萬 and drops 820萬 and 980萬", () => {
    expect(parseQuery("800萬以下", EMPTY_FILTERS).filters.price).toBe("low");
    const prices = search("800萬以下").map((l) => l.price);
    expect(prices).toContain(608);
    expect(prices.every((p) => p < 800)).toBe(true);
  });

  test("an 'under' budget past the lowest band leaves the price open instead of hiding cheaper homes", () => {
    expect(parseQuery("1000萬以下", EMPTY_FILTERS).filters.price).toBe("any");
    expect(parseQuery("1500萬以上", EMPTY_FILTERS).filters.price).toBe("high");
    expect(parseQuery("1000萬", EMPTY_FILTERS).filters.price).toBe("mid");
  });

  test("bedrooms are read in Chinese and English", () => {
    expect(parseQuery("沙田 3房", EMPTY_FILTERS).filters.beds).toBe(3);
    expect(parseQuery("2 bedroom flat", EMPTY_FILTERS).filters.beds).toBe(2);
    expect(parseQuery("5房", EMPTY_FILTERS).filters.beds).toBe(3);
  });

  test("English deal words and district names", () => {
    const { filters, rest } = parseQuery("rent in Sha Tin", EMPTY_FILTERS);
    expect(filters.deal).toBe("rent");
    expect(filters.district).toBe("沙田");
    expect(rest).toBe("");
    expect(parseQuery("buy Yuen Long", EMPTY_FILTERS).filters).toMatchObject({ deal: "sale", district: "元朗" });
  });

  test("a monthly rent budget", () => {
    expect(parseQuery("租 $12,000以下", EMPTY_FILTERS).filters).toMatchObject({ deal: "rent", price: "low" });
  });

  test("other words still narrow by listing text", () => {
    const { rest } = parseQuery("元朗 村屋", EMPTY_FILTERS);
    expect(rest).toBe("村屋");
    expect(search("元朗 村屋").every((l) => l.kind === "村屋")).toBe(true);
  });

  test("filters already chosen stay unless the search sets them", () => {
    const base = { ...EMPTY_FILTERS, area: "large" as const };
    expect(parseQuery("沙田", base).filters).toMatchObject({ area: "large", district: "沙田" });
  });
});
