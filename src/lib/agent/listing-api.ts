import type { ListingDraft } from "./draft";
import type { AgentListing } from "./types";

/**
 * Browser side of /api/agent/listings (worker/routes/agent.ts). The agent types the token; it is kept
 * for this tab only, sent in a header, and never part of the bundle or a URL.
 */
export const TOKEN_KEY = "onesay.agentToken";

export type AgentListingResponse = { listing: AgentListing; draft: ListingDraft };

export function savedToken(): string {
  try {
    return sessionStorage.getItem(TOKEN_KEY) ?? "";
  } catch {
    return "";
  }
}

export function saveToken(token: string) {
  try {
    if (token) sessionStorage.setItem(TOKEN_KEY, token);
    else sessionStorage.removeItem(TOKEN_KEY);
  } catch {
    // Storage blocked: the token lives only as long as the page.
  }
}

export class AgentApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

const MESSAGES: Record<number, string> = {
  401: "代理密碼不正確。",
  404: "找不到這個樓盤。",
  400: "內容未能接受，請檢查後再試。",
  413: "內容太長。",
  429: "操作太頻密，請一分鐘後再試。",
  503: "代理功能暫時未開放。",
};

async function call<T>(token: string, path: string, init: { method?: string; body?: unknown; signal?: AbortSignal } = {}): Promise<T> {
  // A header can't carry other characters; such a token can't be right anyway.
  if (!/^[\x21-\x7e]+$/.test(token)) throw new AgentApiError(401, MESSAGES[401]);
  const res = await fetch(`/api/agent/listings${path}`, {
    method: init.method ?? "GET",
    signal: init.signal,
    cache: "no-store",
    headers: {
      authorization: `Bearer ${token}`,
      accept: "application/json",
      ...(init.body === undefined ? {} : { "content-type": "application/json" }),
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  if (!res.ok) throw new AgentApiError(res.status, MESSAGES[res.status] ?? `未能完成（${res.status}），請再試。`);
  return (await res.json()) as T;
}

export const agentApi = {
  /** Cheapest way to find out whether the token works. */
  check: (token: string) => call<unknown>(token, ""),
  load: (token: string, id: string, signal?: AbortSignal) => call<AgentListingResponse>(token, `/${encodeURIComponent(id)}`, { signal }),
  /** `key` is this page's one-off key: sending the same one again returns the listing already made. */
  create: (token: string, body: { draft: ListingDraft; photos: string[]; key: string }) =>
    call<AgentListingResponse>(token, "", { method: "POST", body }),
  update: (token: string, id: string, body: { draft?: ListingDraft; status?: AgentListing["status"]; photos?: string[] }) =>
    call<AgentListingResponse>(token, `/${encodeURIComponent(id)}`, { method: "PATCH", body }),
};
