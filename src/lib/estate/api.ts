import { useEffect, useState } from "react";
import type { BuyingView } from "./buying";
import type { Listing } from "./catalog";

/** Browser side of /api/listings (worker/routes/listings.ts). */

export type ListingsResponse = { listings: Listing[]; sample: boolean };
export type ListingDetailResponse = { listing: Listing; buying: BuyingView | null };

export type Load<T> = { status: "loading" } | { status: "error"; notFound: boolean; retry: () => void } | { status: "ok"; data: T };

async function getJson<T>(path: string, signal: AbortSignal): Promise<T> {
  const res = await fetch(path, { signal, headers: { accept: "application/json" } });
  if (!res.ok) throw Object.assign(new Error(`${path}: ${res.status}`), { status: res.status });
  return (await res.json()) as T;
}

/** Fetch once per key; abort on unmount or key change; retry on demand. null path: nothing to load. */
function useJson<T>(path: string | null): Load<T> | null {
  const [state, setState] = useState<{ path: string | null; load: Load<T> | null }>({ path: null, load: null });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!path) return;
    const ctrl = new AbortController();
    const retry = () => {
      setState({ path: null, load: null });
      setAttempt((n) => n + 1);
    };
    getJson<T>(path, ctrl.signal)
      .then((data) => setState({ path, load: { status: "ok", data } }))
      .catch((err: { status?: number }) => {
        if (!ctrl.signal.aborted) setState({ path, load: { status: "error", notFound: err.status === 404, retry } });
      });
    return () => ctrl.abort();
  }, [path, attempt]);

  if (!path) return null;
  // A result for an older path (or an earlier attempt still pending) shows as loading.
  return state.path === path && state.load ? state.load : { status: "loading" };
}

export function useListings(): Load<ListingsResponse> {
  return useJson<ListingsResponse>("/api/listings")!;
}

/** A listing and, for a sale, its buying page. A 404 comes back as an error with notFound: true. */
export function useListingDetail(id: string | null): Load<ListingDetailResponse> | null {
  return useJson<ListingDetailResponse>(id ? `/api/listings/${encodeURIComponent(id)}` : null);
}
