import { describe, expect, test } from "bun:test";
import { roomsText } from "@/lib/estate/buying";

describe("roomsText", () => {
  test("shows only the rooms given", () => {
    expect(roomsText(2, null)).toBe("2 房");
    expect(roomsText(3, 2)).toBe("3 房，2廳");
    expect(roomsText(0, null)).toBe("開放式");
  });
});
