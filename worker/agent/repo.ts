import type { ListingDraft } from "@/lib/agent/draft";
import type { AgentListing, AgentListingStatus } from "@/lib/agent/types";
import type { BuyingOverrides } from "@/lib/estate/buying";
import { LIST_COLS, type ListingRow, toListing } from "../listings/repo";
import { photosOf } from "../photos/repo";

/**
 * Agent reads and writes on the listings table (migrations 0005, 0007, 0008). D1 only.
 * The demo rows (sample = 1) are not the agent's: they are neither listed nor editable here.
 */

type AgentRow = ListingRow & { status: AgentListingStatus; created_at: number; draft: string | null };

const AGENT_COLS = `${LIST_COLS}, status, created_at`;
const OWN = "sample = 0";

const toAgentListing = (r: AgentRow, photos: string[] = []): AgentListing => ({
  ...toListing(r, photos),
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

/**
 * The list and the rent drawer show one paragraph, so the bullet marks go and each line ends as a
 * sentence: "樓層：高層。景觀／座向：內園景。" rather than one run-on line.
 */
export function summaryOf(copy: string): string {
  return copy
    .split("\n")
    .map((line) => line.replace(/^\s*[-•]\s*/, "").trim())
    .filter(Boolean)
    .map((line) => (/[。！？!?.；;]$/.test(line) ? line : `${line}。`))
    .join("");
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
    summaryOf(d.copy.zh),
    JSON.stringify(buyingFrom(d)),
    d.title,
    JSON.stringify(d),
    today(now),
    now,
  ];
}

export type CreateOptions = { status: AgentListingStatus; key?: string };

export function agentRepo(db: D1Database) {
  const row = (id: string) =>
    db.prepare(`SELECT ${AGENT_COLS}, draft FROM listings WHERE id = ? AND ${OWN}`).bind(id).first<AgentRow>();

  const get = async (id: string) => {
    const r = await row(id);
    if (!r) return null;
    const photos = (await photosOf(db, [id])).get(id) ?? [];
    return { listing: toAgentListing(r, photos), draft: draftOf(r) };
  };

  const byKey = async (key: string) => {
    const found = await db.prepare(`SELECT id FROM listings WHERE create_key = ? AND ${OWN}`).bind(key).first<{ id: string }>();
    return found ? get(found.id) : null;
  };

  return {
    get,

    /** Whether a listing was already made with this one-off key. */
    hasKey: async (key: string) => !!(await db.prepare(`SELECT 1 FROM listings WHERE create_key = ? AND ${OWN}`).bind(key).first()),

    async list(): Promise<AgentListing[]> {
      const { results } = await db
        .prepare(`SELECT ${AGENT_COLS} FROM listings WHERE ${OWN} ORDER BY updated_at DESC, created_at DESC, id`)
        .bind()
        .all<AgentRow>();
      const photos = await photosOf(db, results.map((r) => r.id));
      return results.map((r) => toAgentListing(r, photos.get(r.id)));
    },

    /** `created` is false when `key` names a listing already made, which is returned unchanged. */
    async create(draft: ListingDraft, { status, key }: CreateOptions, now = Date.now()) {
      const made = key ? await byKey(key) : null;
      if (made) return { ...made, created: false };
      const id = `agent-${crypto.randomUUID().replaceAll("-", "").slice(0, 12)}`;
      const cols = ["id", ...DRAFT_COLS, "status", "created_at", "hue", "below_market", "sample", "create_key"];
      try {
        await db
          .prepare(`INSERT INTO listings (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`)
          // Nothing here is compared with the market, and it is not demo data.
          .bind(id, ...draftValues(draft, now), status, now, hueOf(id), 0, 0, key ?? null)
          .run();
      } catch (err) {
        // Two requests with one key at once: the other one made it.
        const other = key ? await byKey(key) : null;
        if (other) return { ...other, created: false };
        throw err;
      }
      return { ...(await get(id))!, created: true };
    },

    /** False when there is no such listing (or it is a demo row). Delete its photos first. */
    async remove(id: string) {
      const { meta } = await db.prepare(`DELETE FROM listings WHERE id = ? AND ${OWN}`).bind(id).run();
      return meta.changes > 0;
    },

    /** Null when there is no such listing. */
    async update(id: string, change: { draft?: ListingDraft; status?: AgentListingStatus }, now = Date.now()) {
      if (!(await row(id))) return null;
      if (!change.draft && !change.status) return get(id);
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
