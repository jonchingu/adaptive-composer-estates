import { type BuyingOverrides, type BuyingView, buyingView, type Transaction } from "@/lib/estate/buying";
import type { Deal, District, Kind, Listing } from "@/lib/estate/catalog";
import { BUYING, LISTINGS, TRANSACTIONS } from "@/lib/estate/fixtures";
import type { Env } from "../env";
import { photosOf } from "../photos/repo";

/**
 * Storage for the One Say page (/estate). Same switch as the composer's estates:
 *   d1:       the listings and transactions tables (migrations 0005–0008); published rows only
 *   fixtures: src/lib/estate/fixtures.ts, no database (the Vercel function, tests)
 */

export type ListingFilter = { deal?: Deal; district?: District };

export type ListingDetail = {
  listing: Listing;
  /** The buying page, for sale listings. Null for rent. */
  buying: BuyingView | null;
};

export type ListingsRepo = {
  list(filter: ListingFilter): Promise<Listing[]>;
  detail(id: string): Promise<ListingDetail | null>;
};

export function listingsRepo(env: Env): ListingsRepo {
  return env.ESTATES_SOURCE === "fixtures" ? fixturesRepo() : d1Repo(env.DB);
}

/** Newest first, then the biggest discount: the order the page shows. */
const byUpdated = (a: Listing, b: Listing) => b.updated.localeCompare(a.updated) || b.belowMarket - a.belowMarket;

const matches = (l: Listing, f: ListingFilter) => (!f.deal || l.deal === f.deal) && (!f.district || l.district === f.district);

function detailOf(listing: Listing, overrides: BuyingOverrides | null, sales: Transaction[]): ListingDetail {
  return { listing, buying: listing.deal === "sale" ? buyingView(listing, overrides, sales) : null };
}

/** The fixtures as the database serves them: no chosen title, no photos. */
const asStored = (l: Listing): Listing => ({ ...l, title: null, photos: [] });

function fixturesRepo(): ListingsRepo {
  return {
    async list(filter) {
      return LISTINGS.filter((l) => matches(l, filter)).sort(byUpdated).map(asStored);
    },
    async detail(id) {
      const found = LISTINGS.find((l) => l.id === id);
      if (!found) return null;
      const listing = asStored(found);
      return detailOf(
        listing,
        BUYING[id] ?? null,
        TRANSACTIONS.filter((t) => t.development === listing.name),
      );
    },
  };
}

export type ListingRow = {
  id: string;
  deal: Deal;
  name: string;
  district: District;
  area: string | null;
  kind: Kind;
  price: number;
  sqft: number;
  beds: number;
  baths: number;
  tags: string;
  below_market: number;
  floor: string;
  address: string;
  summary: string;
  school_net: string | null;
  buying: string | null;
  hue: number;
  sample: number;
  updated: string;
  /** The headline the agent chose (migration 0007); null: the name. */
  title: string | null;
};

type TransactionRow = {
  development: string;
  date: string;
  address: string;
  price_wan: number;
  sqft: number | null;
  source: string;
  sample: number;
};

export function toListing(r: ListingRow, photos: string[] = []): Listing {
  return {
    id: r.id,
    deal: r.deal,
    name: r.name,
    district: r.district,
    kind: r.kind,
    price: r.price,
    sqft: r.sqft,
    beds: r.beds,
    baths: r.baths,
    tags: JSON.parse(r.tags),
    belowMarket: r.below_market,
    floor: r.floor,
    address: r.address,
    summary: r.summary,
    updated: r.updated,
    hue: r.hue,
    area: r.area,
    schoolNet: r.school_net,
    sample: r.sample === 1,
    title: r.title,
    photos,
  };
}

function toTransaction(r: TransactionRow): Transaction {
  return {
    development: r.development,
    date: r.date,
    address: r.address,
    priceWan: r.price_wan,
    sqft: r.sqft,
    source: r.source,
    sample: r.sample === 1,
  };
}

/** Columns the browse list needs: everything but the buying-page copy. */
export const LIST_COLS =
  "id, deal, name, district, area, kind, price, sqft, beds, baths, tags, below_market, floor, address, summary, school_net, NULL AS buying, hue, sample, updated, title";

function d1Repo(db: D1Database): ListingsRepo {
  return {
    async list(filter) {
      const where: string[] = ["status = 'published'"];
      const args: string[] = [];
      if (filter.deal) {
        where.push("deal = ?");
        args.push(filter.deal);
      }
      if (filter.district) {
        where.push("district = ?");
        args.push(filter.district);
      }
      const sql = `SELECT ${LIST_COLS} FROM listings WHERE ${where.join(" AND ")} ORDER BY updated DESC, below_market DESC`;
      const { results } = await db
        .prepare(sql)
        .bind(...args)
        .all<ListingRow>();
      const photos = await photosOf(db, results.map((r) => r.id));
      return results.map((r) => toListing(r, photos.get(r.id)));
    },

    async detail(id) {
      const row = await db.prepare("SELECT * FROM listings WHERE id = ? AND status = 'published'").bind(id).first<ListingRow>();
      if (!row) return null;
      const listing = toListing(row, (await photosOf(db, [id])).get(id));
      if (listing.deal !== "sale") return detailOf(listing, null, []);
      const { results } = await db
        // A real listing never shows made-up sales, even when its development shares a demo name.
        .prepare("SELECT * FROM transactions WHERE development = ? AND sample <= ? ORDER BY date DESC, address DESC LIMIT 20")
        .bind(listing.name, listing.sample ? 1 : 0)
        .all<TransactionRow>();
      return detailOf(listing, row.buying ? (JSON.parse(row.buying) as BuyingOverrides) : null, results.map(toTransaction));
    },
  };
}
