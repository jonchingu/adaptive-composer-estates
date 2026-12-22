import type { Deal, Listing } from "./catalog";

/**
 * The public addresses. A listing's own page is /rentals/<id> or /buylistings/<id>. /estate/<slug> is a
 * residential estate with all its listings, for sale and for rent; /estate alone is the browse page.
 */
const SECTION: Record<Deal, string> = { rent: "rentals", sale: "buylistings" };

export const listingPath = (listing: Pick<Listing, "id" | "deal">) => `/${SECTION[listing.deal]}/${encodeURIComponent(listing.id)}`;

/** Listings carry an estate name and no estate id, so the name, tidied, is the address: "PARK YOHO" is park-yoho. */
export const estateSlug = (name: string) =>
  name
    .normalize("NFKC")
    .trim()
    .toLowerCase()
    .replace(/[\s/\\?#%]+/g, "-");

export const estatePath = (name: string) => `/estate/${encodeURIComponent(estateSlug(name))}`;

export type Place = { page: "listing"; id: string } | { page: "estate"; slug: string };

/** The listing or estate an address names. Null: neither. */
export function placeFromPath(pathname: string): Place | null {
  const match = pathname.match(/^\/(rentals|buylistings|estate)\/([^/]+)\/*$/);
  if (!match) return null;
  let key = match[2];
  try {
    key = decodeURIComponent(key);
  } catch {
    // Malformed: look it up as it is, and find nothing.
  }
  return match[1] === "estate" ? { page: "estate", slug: key } : { page: "listing", id: key };
}

/**
 * What /estate/<key> shows: the estate's listings, or a listing whose old address this was (sale pages
 * lived at /estate/<id> until 2026-12), or neither. An estate wins over a listing id that looks the same.
 */
export function resolveEstate(listings: Listing[], key: string): { listings: Listing[] } | { moved: Listing } | null {
  const slug = estateSlug(key);
  const group = listings.filter((listing) => estateSlug(listing.name) === slug);
  if (group.length) return { listings: group };
  const moved = listings.find((listing) => listing.id === key);
  return moved ? { moved } : null;
}
