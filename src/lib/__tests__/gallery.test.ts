import { describe, expect, test } from "bun:test";
import { galleryTiles } from "@/lib/estate/catalog";

describe("sale page gallery", () => {
  test("one or two photos get that many tiles, with no blank one", () => {
    expect(galleryTiles(1, 0)).toEqual([0]);
    expect(galleryTiles(2, 0)).toEqual([0, 1]);
    expect(galleryTiles(2, 1)).toEqual([1, 0]);
  });

  test("three or more show three, from the picked one, wrapping round", () => {
    expect(galleryTiles(3, 0)).toEqual([0, 1, 2]);
    expect(galleryTiles(10, 9)).toEqual([9, 0, 1]);
  });

  test("none keeps the three colour blocks", () => {
    expect(galleryTiles(0, 0)).toEqual([0, 1, 2]);
    expect(galleryTiles(0, 2)).toEqual([2, 0, 1]);
  });
});
