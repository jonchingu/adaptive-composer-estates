import type { ListingDraft } from "@/lib/agent/draft";
import type { AgentListing, AgentListingStatus } from "@/lib/agent/types";
import type { BuyingOverrides } from "@/lib/estate/buying";
import { LIST_COLS, type ListingRow, toListing } from "../listings/repo";

/** Agent reads and writes on the listings table (migrations 0005, 0007). D1 only. */

type AgentRow = ListingRow & { status: AgentListingStatus; title: string | null; created_at: number; draft: string | null };

const AGENT_COLS = `${LIST_COLS}, status, title, created_at`;

const toAgentListing = (r: AgentRow): AgentListing => ({
  ...toListing(r),
  status: r.status,
  title: r.title ?? r.name,
  createdAt: r.created_at,
});

/** Seeded rows were never drafted, so build one from the columns. */
function draftOf(r: AgentRow): ListingDraft {
  if (r.draft) return JSON.parse(r.draft) as ListingDraft;
  const l = toListing(r);
  return {
    deal: l.deal,
    estate: l.name,
    block: "",
    area: l.area ?? "",
    district: l.district,
    kind: l.kind,
    price: l.price,
    sqft: l.sqft,
    beds: l.beds,
    baths: l.baths,
    halls: null,
    floor: l.floor,
    view: "",
    tags: l.tags,
    features: [],
    angles: [],
    title: r.title ?? l.name,
    copy: { zh: l.summary, en: "" },
  };
}

/** Hand-written buying-page copy, so the page shows the agent's words instead of the demo defaults. */
function buyingFrom(d: ListingDraft): BuyingOverrides {
  const area = d.area || d.district;
  const name = [d.estate, d.block].filter(Boolean).join(" ");
  const unknown = "待核實";
  return {
    kicker: `代理放盤 · ${d.kind}`,
    title: d.title,
    unit: name,
    area,
    ...(d.halls === null ? {} : { halls: d.halls }),
    floorBand: d.floor || "未提供",
    floorNo: "",
    primaryNet: unknown,
    secondaryNet: unknown,
    source: "代理盤",
    agent: "放盤代理",
    agentPlace: `${d.district} · 代理盤`,
    chips: [
      { label: "完整概要", highlights: [d.estate], text: d.copy.zh },
      ...d.features.map((label) => ({ label, highlights: [], text: `代理形容：${label}。實際情況請到場核實。` })),
    ],
    intro: d.copy.zh,
    profile: [
      { label: "地區", value: `${area} · ${name}` },
      { label: "物業類型", value: d.kind },
      { label: "盤源類型", value: "代理盤" },
      { label: "交通", value: d.tags.includes("近地鐵站") ? "近地鐵站" : unknown },
      { label: "景觀 / 座向", value: d.view || unknown },
      { label: "樓層", value: d.floor || "未提供" },
      { label: "寵物政策", value: d.tags.includes("寵物友善") ? "寵物友善" : unknown },
      { label: "管理費 / 差餉", value: unknown },
    ],
  };
}

/** Hong Kong's date, YYYY-MM-DD. */
const today = (now: number) => new Date(now + 8 * 3_600_000).toISOString().slice(0, 10);

const hueOf = (id: string) => [...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 360, 0);

/** The columns a draft decides, in the order the statements below bind them. */
const DRAFT_COLS = [
  "deal",
  "name",
  "district",
  "area",
  "kind",
  "price",
  "sqft",
  "beds",
  "baths",
  "tags",
  "floor",
  "address",
  "summary",
  "buying",
  "title",
  "draft",
  "updated",
  "updated_at",
] as const;

function draftValues(d: ListingDraft, now: number): (string | number | null)[] {
  return [
    d.deal,
    d.estate,
    d.district,
    d.area || null,
    d.kind,
    d.price,
    d.sqft,
    d.beds,
    d.baths,
    JSON.stringify(d.tags),
    d.floor || "未提供",
    [d.area || d.district, [d.estate, d.block].filter(Boolean).join(" ")].join(" · "),
    // The list and the rent drawer show one paragraph, so the bullet marks go.
    d.copy.zh.replace(/^\s*[-•]\s*/gm, "").replace(/\s*\n\s*/g, " "),
    JSON.stringify(buyingFrom(d)),
    d.title,
    JSON.stringify(d),
    today(now),
    now,
  ];
}

export function agentRepo(db: D1Database) {
  const row = (id: string) => db.prepare(`SELECT ${AGENT_COLS}, draft FROM listings WHERE id = ?`).bind(id).first<AgentRow>();

  const get = async (id: string) => {
    const r = await row(id);
    return r ? { listing: toAgentListing(r), draft: draftOf(r) } : null;
  };

  return {
    get,

    async list(): Promise<AgentListing[]> {
      const { results } = await db
        .prepare(`SELECT ${AGENT_COLS} FROM listings ORDER BY updated_at DESC, created_at DESC, id`)
        .bind()
        .all<AgentRow>();
      return results.map(toAgentListing);
    },

    async create(draft: ListingDraft, status: AgentListingStatus, now = Date.now()) {
      const id = `agent-${crypto.randomUUID().replaceAll("-", "").slice(0, 12)}`;
      const cols = ["id", ...DRAFT_COLS, "status", "created_at", "hue", "below_market", "sample"];
      await db
        .prepare(`INSERT INTO listings (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`)
        // Nothing here is compared with the market, and it is not demo data.
        .bind(id, ...draftValues(draft, now), status, now, hueOf(id), 0, 0)
        .run();
      return (await get(id))!;
    },

    /** Null when there is no such listing. */
    async update(id: string, change: { draft?: ListingDraft; status?: AgentListingStatus }, now = Date.now()) {
      if (!(await row(id))) return null;
      const sets: string[] = [];
      const args: (string | number | null)[] = [];
      if (change.draft) {
        sets.push(...DRAFT_COLS.map((col) => `${col} = ?`));
        args.push(...draftValues(change.draft, now));
      }
      // Hiding or showing is not a content update, so the dates stay.
      if (change.status) {
        sets.push("status = ?");
        args.push(change.status);
      }
      await db
        .prepare(`UPDATE listings SET ${sets.join(", ")} WHERE id = ?`)
        .bind(...args, id)
        .run();
      return get(id);
    },
  };
}
