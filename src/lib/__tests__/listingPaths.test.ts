import { describe, expect, test } from "bun:test";
import type { Listing } from "@/lib/estate/catalog";
import { estatePath, listingPath, placeFromPath, resolveEstate } from "@/lib/estate/paths";

const row = (id: string, name: string, deal: "sale" | "rent" = "rent") => ({ id, name, deal }) as Listing;

describe("addresses", () => {
  test("rentals, sales and estates have their own section", () => {
    expect(listingPath({ id: "yoho-west", deal: "rent" })).toBe("/rentals/yoho-west");
    expect(listingPath({ id: "harbour-plaza", deal: "sale" })).toBe("/buylistings/harbour-plaza");
    expect(estatePath("PARK  YOHO ")).toBe("/estate/park-yoho");
  });

  test("an address gives back what it names", () => {
    expect(placeFromPath("/rentals/yoho-west")).toEqual({ page: "listing", id: "yoho-west" });
    expect(placeFromPath("/buylistings/harbour-plaza/")).toEqual({ page: "listing", id: "harbour-plaza" });
    expect(placeFromPath(listingPath({ id: "a b/c", deal: "rent" }))).toEqual({ page: "listing", id: "a b/c" });
    expect(placeFromPath(estatePath("港灣豪庭"))).toEqual({ page: "estate", slug: "港灣豪庭" });
  });

  test("other pages and malformed keys don't break", () => {
    for (const path of ["/", "/estate", "/estate/", "/estates", "/rentals", "/agent/new", "/rentals/a/b"]) {
      expect(placeFromPath(path)).toBeNull();
    }
    expect(placeFromPath("/rentals/%E0%A4%A")).toEqual({ page: "listing", id: "%E0%A4%A" });
  });
});

describe("estate grouping", () => {
  const rows = [
    row("a1", "Yoho West"),
    row("a2", "yoho  west ", "sale"),
    row("yoho-west", "別處"),
    row("harbour-plaza", "港灣豪庭", "sale"),
  ];

  test("groups sale and rent listings of one estate, whatever the case and spacing", () => {
    expect(resolveEstate(rows, "yoho-west")).toEqual({ listings: [rows[0], rows[1]] });
    expect(resolveEstate(rows, "Yoho West")).toEqual({ listings: [rows[0], rows[1]] });
  });

  test("an old sale link gives the listing, and an unknown key nothing", () => {
    expect(resolveEstate(rows, "harbour-plaza")).toEqual({ moved: rows[3] });
    expect(resolveEstate(rows, "nowhere")).toBeNull();
  });
});
