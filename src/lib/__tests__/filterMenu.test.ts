import { describe, expect, test } from "bun:test";
import { EMPTY_FILTERS, type Filters } from "@/lib/estate/catalog";
import {
  choiceLabel,
  GROUPS,
  groupOptions,
  menuReducer,
  pillLabel,
  type Group,
  type MenuAction,
  type MenuState,
} from "@/lib/estate/filterMenu";

const run = (...actions: MenuAction[]) => actions.reduce<MenuState>(menuReducer, null);
const pick = (filters: Filters, group: Group, label: string) => {
  const option = groupOptions(filters, group).find((item) => item.label === label);
  if (!option) throw new Error(`no option ${label}`);
  return option.apply(filters);
};

describe("menuReducer", () => {
  test("所有篩選條件 opens level 1 and a pill opens its own level 2", () => {
    expect(run({ type: "press", opener: "all" })?.group).toBeNull();
    expect(run({ type: "press", opener: "area" })?.group).toBe("area");
  });

  test("pressing the same opener closes; another one moves the box", () => {
    expect(run({ type: "press", opener: "area" }, { type: "press", opener: "area" })).toBeNull();
    expect(run({ type: "press", opener: "area" }, { type: "press", opener: "tag" })).toMatchObject({ opener: "tag", group: "tag" });
  });

  test("back goes to level 1 and remembers where it came from", () => {
    expect(run({ type: "press", opener: "beds" }, { type: "back" })).toMatchObject({ opener: "beds", group: null, last: "beds" });
    const atList = run({ type: "press", opener: "all" });
    expect(menuReducer(atList, { type: "back" })).toBe(atList);
  });

  test("a single choice closes a box opened by its pill", () => {
    expect(run({ type: "press", opener: "district" }, { type: "chose" })).toBeNull();
  });

  test("a single choice reached from level 1 returns there", () => {
    const state = run({ type: "press", opener: "all" }, { type: "enter", group: "price" }, { type: "chose" });
    expect(state).toMatchObject({ group: null, last: "price" });
    const viaBack = run({ type: "press", opener: "area" }, { type: "back" }, { type: "enter", group: "tag" }, { type: "chose" });
    expect(viaBack).toMatchObject({ group: null, last: "tag" });
  });

  test("類別 stays open however it was reached", () => {
    expect(run({ type: "press", opener: "kind" }, { type: "chose" })?.group).toBe("kind");
    expect(run({ type: "press", opener: "all" }, { type: "enter", group: "kind" }, { type: "chose" })?.group).toBe("kind");
  });

  test("nothing but a press opens a closed box", () => {
    for (const action of [{ type: "back" }, { type: "chose" }, { type: "enter", group: "tag" }, { type: "close" }] as const) {
      expect(menuReducer(null, action)).toBeNull();
    }
  });
});

describe("groupOptions", () => {
  test("每組一開始都冇限制", () => {
    expect(GROUPS.map((group) => choiceLabel(EMPTY_FILTERS, group))).toEqual(["全港", "不限", "不限", "不限", "不限", "全部標籤"]);
  });

  test("price options and name follow the deal", () => {
    const rent: Filters = { ...EMPTY_FILTERS, deal: "rent" };
    expect(groupOptions(rent, "price")[1].label).toBe("$12,000 以下");
    expect(groupOptions(EMPTY_FILTERS, "price")[1].label).toBe("800萬以下");
    expect(pillLabel(rent, "price")).toBe("租金");
    expect(pillLabel(EMPTY_FILTERS, "price")).toBe("售價");
  });

  test("類別 toggles several choices; the others replace one", () => {
    const two = pick(pick(EMPTY_FILTERS, "kind", "村屋"), "kind", "唐樓");
    expect(two.kinds).toEqual(["村屋", "唐樓"]);
    expect(choiceLabel(two, "kind")).toBe("村屋、唐樓");
    expect(pillLabel(two, "kind")).toBe("類別(2)");
    expect(pick(two, "kind", "村屋").kinds).toEqual(["唐樓"]);
    expect(pick(pick(EMPTY_FILTERS, "district", "沙田"), "district", "大埔").district).toBe("大埔");
    expect(pick(pick(EMPTY_FILTERS, "district", "沙田"), "district", "全港").district).toBeNull();
  });
});
