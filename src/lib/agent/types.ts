import type { Listing } from "@/lib/estate/catalog";

export type AgentListingStatus = "published" | "hidden";
export type AgentListing = Listing & { status: AgentListingStatus; title: string; createdAt: number };
export type AgentListingsResponse = { listings: AgentListing[] };
