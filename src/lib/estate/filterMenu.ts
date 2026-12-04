/**
 * The browse page's filter menu: one box with two levels. Level 1 lists the filter groups,
 * level 2 one group's options. This module holds what is in it and how it moves; the box
 * itself is components/estate/FilterBar.tsx.
 */
import { DISTRICTS, KINDS, TAGS, type DealFilter, type Filters } from "@/lib/estate/catalog";

export const PRICE_OPTIONS = {
  sale: [
    { id: "any" as const, label: "不限" },
    { id: "low" as const, label: "800萬以下" },
    { id: "mid" as const, label: "800–1,500萬" },
    { id: "high" as const, label: "1,500萬以上" },
  ],
  rent: [
    { id: "any" as const, label: "不限" },
    { id: "low" as const, label: "$12,000 以下" },
    { id: "mid" as const, label: "$12,000–20,000" },
    { id: "high" as const, label: "$20,000 以上" },
  ],
};

export const AREA_OPTIONS = [
  { id: "any" as const, label: "不限" },
  { id: "small" as const, label: "500 呎以下" },
  { id: "mid" as const, label: "500–800 呎" },
  { id: "large" as const, label: "800 呎以上" },
];

export const BED_OPTIONS = [
  { id: 0 as const, label: "不限" },
  { id: 1 as const, label: "1 房" },
  { id: 2 as const, label: "2 房" },
  { id: 3 as const, label: "3 房或以上" },
];

export const GROUPS = ["district", "kind", "price", "area", "beds", "tag"] as const;
export type Group = (typeof GROUPS)[number];

/** 類別 takes several choices; every other group takes one. */
export const isMulti = (group: Group) => group === "kind";

const priceOptions = (deal: DealFilter) => PRICE_OPTIONS[deal === "rent" ? "rent" : "sale"];

export function groupLabel(group: Group, deal: DealFilter): string {
  const labels: Record<Group, string> = {
    district: "區域",
    kind: "類別",
    price: deal === "rent" ? "租金" : "售價",
    area: "面積",
    beds: "房間數量",
    tag: "標籤",
  };
  return labels[group];
}

export type Option = { label: string; on: boolean; apply: (current: Filters) => Filters };

export function groupOptions(filters: Filters, group: Group): Option[] {
  const option = (label: string, on: boolean, patch: Partial<Filters>): Option => ({
    label,
    on,
    apply: (current) => ({ ...current, ...patch }),
  });

  switch (group) {
    case "district":
      return [null, ...DISTRICTS].map((district) => option(district ?? "全港", filters.district === district, { district }));
    case "kind":
      return KINDS.map((kind) => ({
        label: kind,
        on: filters.kinds.includes(kind),
        apply: (current) => ({
          ...current,
          kinds: current.kinds.includes(kind) ? current.kinds.filter((item) => item !== kind) : [...current.kinds, kind],
        }),
      }));
    case "price":
      return priceOptions(filters.deal).map(({ id, label }) => option(label, filters.price === id, { price: id }));
    case "area":
      return AREA_OPTIONS.map(({ id, label }) => option(label, filters.area === id, { area: id }));
    case "beds":
      return BED_OPTIONS.map(({ id, label }) => option(label, filters.beds === id, { beds: id }));
    case "tag":
      return [null, ...TAGS].map((tag) => option(tag ?? "全部標籤", filters.tag === tag, { tag }));
  }
}

export function isSet(filters: Filters, group: Group): boolean {
  const set: Record<Group, boolean> = {
    district: filters.district !== null,
    kind: filters.kinds.length > 0,
    price: filters.price !== "any",
    area: filters.area !== "any",
    beds: filters.beds !== 0,
    tag: filters.tag !== null,
  };
  return set[group];
}

/** The current choice, as level 1 shows it beside the group's name. */
export function choiceLabel(filters: Filters, group: Group): string {
  const chosen = groupOptions(filters, group)
    .filter((option) => option.on)
    .map((option) => option.label);
  return chosen.length ? chosen.join("、") : "不限";
}

/** The text on a group's own pill in the filter row. */
export function pillLabel(filters: Filters, group: Group): string {
  const name = groupLabel(group, filters.deal);
  if (group === "district") return filters.district ?? name;
  if (group === "kind") return filters.kinds.length ? `${name}(${filters.kinds.length})` : name;
  if (group === "beds") return filters.beds === 0 ? name : choiceLabel(filters, group);
  if (group === "tag") return filters.tag ?? name;
  return name;
}

/** Which button opened the box: 所有篩選條件, or one group's pill. */
export type Opener = "all" | Group;

export type MenuState = {
  opener: Opener;
  /** null: level 1, the list of groups. */
  group: Group | null;
  /** Level 2 was reached from level 1, so a single choice goes back there. */
  fromList: boolean;
  /** The group just left, where focus lands on level 1. */
  last: Group | null;
} | null;

export type MenuAction =
  { type: "press"; opener: Opener } | { type: "enter"; group: Group } | { type: "back" } | { type: "chose" } | { type: "close" };

export function menuReducer(state: MenuState, action: MenuAction): MenuState {
  if (action.type === "press") {
    // Pressing the opener again closes; pressing another one moves the same box.
    if (state?.opener === action.opener) return null;
    return { opener: action.opener, group: action.opener === "all" ? null : action.opener, fromList: false, last: null };
  }
  if (!state || action.type === "close") return null;
  if (action.type === "enter") return { ...state, group: action.group, fromList: true };
  const toList = { ...state, group: null, fromList: false, last: state.group };
  if (action.type === "back") return state.group ? toList : state;
  // A choice was made. Several-choice groups stay put so more can be ticked.
  if (!state.group || isMulti(state.group)) return state;
  return state.fromList ? toList : null;
}
