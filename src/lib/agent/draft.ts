import type { Deal, District, Kind } from "@/lib/estate/catalog";

/**
 * What an agent confirms before publishing, and what POST/PATCH /api/agent/listings take.
 * Shared by the browser and the Worker (worker/agent/schema.ts validates it).
 */
export type ListingDraft = {
  deal: Deal;
  /** 屋苑 */
  estate: string;
  /** 座數 / 大廈; "" when there is none. */
  block: string;
  /** Neighbourhood, e.g. 大角咀; "" when not given. */
  area: string;
  district: District;
  kind: Kind;
  /** Sale: 萬. Rent: HKD per month. */
  price: number;
  /** Saleable area. */
  sqft: number;
  beds: number;
  baths: number;
  /** Living/dining rooms; null when the agent didn't say. */
  halls: number | null;
  floor: string;
  /** 景觀 / 座向 */
  view: string;
  tags: string[];
  features: string[];
  angles: string[];
  title: string;
  copy: { zh: string; en: string };
};

export const LIMITS = {
  estate: 40,
  block: 40,
  area: 20,
  floor: 20,
  view: 40,
  tag: 12,
  tags: 5,
  features: 5,
  angles: 10,
  title: 28,
  copy: 2000,
} as const;

/** Chips for 樓盤居住體驗感覺特色. Only ever preselected from the agent's own words. */
export const FEATURES = [
  "環境清靜",
  "生活配套齊全",
  "採光充足",
  "間隔實用",
  "私隱度高",
  "空間寬敞",
  "收納充足",
  "社區治安良好",
  "大廈管理完善",
] as const;

export const ANGLES = [
  "家庭自住",
  "投資收租",
  "急售",
  "豪宅感",
  "近交通",
  "性價比",
  "即住靚裝",
  "景觀開揚",
  "生活配套",
  "校網家庭",
] as const;
