import type { AgentListing, AgentListingStatus, AgentListingsResponse } from "./types";

/** Browser side of /api/agent/listings. Every call carries the agent's token. */

/** The API refused the token (401): ask for it again. */
export class UnauthorizedError extends Error {}

/** Any other refusal, with its status so the page can say what went wrong. */
export class AgentRequestError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

async function call(path: string, token: string, init: RequestInit = {}): Promise<Response> {
  const res = await fetch(path, {
    ...init,
    headers: { accept: "application/json", authorization: `Bearer ${token}`, ...init.headers },
    cache: "no-store",
  });
  if (res.status === 401) throw new UnauthorizedError();
  if (!res.ok) throw new AgentRequestError(res.status, `${path}: ${res.status}`);
  return res;
}

export async function fetchAgentListings(token: string, signal?: AbortSignal): Promise<AgentListing[]> {
  const res = await call("/api/agent/listings", token, { signal });
  const body = (await res.json()) as Partial<AgentListingsResponse> | null;
  if (!Array.isArray(body?.listings)) throw new Error("/api/agent/listings: unexpected response");
  return body.listings;
}

export async function setListingStatus(token: string, id: string, status: AgentListingStatus): Promise<void> {
  await call(`/api/agent/listings/${encodeURIComponent(id)}`, token, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ status }),
  });
}

/** Deletes the listing and its photos for good. */
export async function deleteListing(token: string, id: string): Promise<void> {
  await call(`/api/agent/listings/${encodeURIComponent(id)}`, token, { method: "DELETE" });
}
