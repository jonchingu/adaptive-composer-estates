import { useEffect, useMemo, useState } from "react";
import { Search, Sparkles, X } from "lucide-react";
import { FilterBar } from "@/components/estate/FilterBar";
import { EstateTopBar } from "@/components/estate/TopBar";
import { BuyDetail } from "@/pages/estate/BuyDetail";
import { EstateGroup } from "@/pages/estate/EstateGroup";
import { ListingCard } from "@/pages/estate/ListingCard";
import { RentDetail } from "@/pages/estate/RentDetail";
import { ListingShell } from "@/pages/estate/ListingShell";
import { useListingDetail, useListings } from "@/lib/estate/api";
import {
  applyFilters,
  EMPTY_FILTERS,
  filtersFromQuery,
  hasActiveFilters,
  priceLabel,
  type DealFilter,
  type Filters,
  type Listing,
} from "@/lib/estate/catalog";
import { estatePath, listingPath, placeFromPath, resolveEstate } from "@/lib/estate/paths";
import { cn } from "@/lib/utils";

const DEALS: { id: DealFilter; label: string }[] = [
  { id: "all", label: "所有樓盤" },
  { id: "sale", label: "買樓" },
  { id: "rent", label: "租屋" },
];

const placeFromLocation = () => placeFromPath(window.location.pathname);

export function EstatePage() {
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [draft, setDraft] = useState("");
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [place, setPlace] = useState(placeFromLocation);
  const list = useListings();
  const all = useMemo(() => (list.status === "ok" ? list.data.listings : []), [list]);
  const estate = place?.page === "estate" && list.status === "ok" ? resolveEstate(list.data.listings, place.slug) : null;
  const moved = estate && "moved" in estate ? estate.moved : null;
  const group = estate && "listings" in estate ? estate.listings : null;
  const detail = useListingDetail(place?.page === "listing" ? place.id : (moved?.id ?? null));
  const listing = detail?.status === "ok" ? detail.data.listing : null;
  const heading = listing ? listing.title || listing.name : group?.[0].name;
  // An old /estate/<listing id> link, or an id under the wrong section, moves to the page's own address.
  const address = listing ? listingPath(listing) : group ? estatePath(group[0].name) : null;

  useEffect(() => {
    document.title = heading ? `${heading} · One Say` : "One Say 壹居";
  }, [heading]);

  useEffect(() => {
    if (address && window.location.pathname !== address) window.history.replaceState(window.history.state, "", address);
  }, [address]);

  useEffect(() => {
    const sync = () => setPlace(placeFromLocation());
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, []);

  const results = useMemo(() => applyFilters(all, filters, searching ? query : ""), [all, filters, query, searching]);
  const showCount = filters.deal !== "all" || hasActiveFilters(filters) || searching;

  const open = (target: Listing) => {
    // Only the browse page counts as the list: closing a listing opened from an estate goes to browse, too.
    window.history.pushState(place ? null : { fromList: true }, "", listingPath(target));
    setPlace({ page: "listing", id: target.id });
  };

  const openEstate = (name: string) => {
    window.history.pushState(null, "", estatePath(name));
    setPlace(placeFromLocation());
  };

  const close = () => {
    if (window.history.state?.fromList) {
      window.history.back();
      return;
    }
    window.history.pushState(null, "", "/estate");
    setPlace(null);
  };

  const browse = (deal: DealFilter) => {
    setFilters({ ...EMPTY_FILTERS, deal });
    setSearching(false);
    setQuery("");
    setDraft("");
    window.history.pushState(null, "", "/estate");
    setPlace(null);
    window.scrollTo(0, 0);
  };

  const submitSearch = () => {
    const text = draft.trim();
    if (!text) return;
    setQuery(text);
    setFilters((current) => filtersFromQuery(text, current));
    setSearching(true);
  };

  if (place) {
    const load = detail ?? list;
    const page = group ? (
      <EstateGroup listings={group} onOpen={open} />
    ) : listing?.deal === "rent" ? (
      <RentDetail listing={listing} onEstate={() => openEstate(listing.name)} />
    ) : listing && detail?.status === "ok" && detail.data.buying ? (
      <BuyDetail listing={listing} view={detail.data.buying} onBack={close} onEstate={() => openEstate(listing.name)} />
    ) : load.status === "loading" ? (
      <p className="mx-auto max-w-3xl px-6 py-16 text-[16px] text-[#70757a]" role="status">
        載入中…
      </p>
    ) : load.status === "error" && !load.notFound ? (
      <div className="mx-auto max-w-3xl px-6 py-16">
        <p className="text-[16px]">暫時載入唔到這個樓盤。</p>
        <button type="button" onClick={load.retry} className="mt-4 text-[14px] text-[#48020c] underline">
          再試一次
        </button>
      </div>
    ) : (
      <div className="mx-auto max-w-3xl px-6 py-16">
        <p className="text-[16px]">{place.page === "estate" ? "這個屋苑暫時未有放盤。" : "找不到這個樓盤。"}</p>
        <button type="button" onClick={close} className="mt-4 text-[14px] text-[#48020c] underline">
          返回樓盤
        </button>
      </div>
    );
    // Until the listing loads, the address says which page this will be.
    if (listing ? listing.deal === "rent" : !window.location.pathname.startsWith("/buylistings/")) {
      return (
        <ListingShell section={place.page === "estate" && !listing ? "屋苑專頁" : "租樓"} onHome={close} onBrowse={browse}>
          {page}
        </ListingShell>
      );
    }
    return (
      <div className="min-h-full bg-white text-[#1f1f1f]">
        <EstateTopBar onHome={close} />
        {page}
      </div>
    );
  }

  return (
    <div className="min-h-full bg-[#f7f6f3] text-[#1c1b19]">
      <EstateTopBar />

      {searching ? (
        <SearchBar
          query={query}
          onClose={() => {
            setSearching(false);
            setQuery("");
            setDraft("");
          }}
        />
      ) : (
        <Hero value={draft} onChange={setDraft} onSubmit={submitSearch} />
      )}

      {list.status === "ok" && list.data.sample && (
        <p
          role="note"
          className="mx-auto my-3 w-[calc(100%-2rem)] max-w-[1215px] rounded-[12px] border border-[#e0b252] bg-[#fff7e3] px-3 py-2 text-[14px] leading-6 text-[#6b4700]"
        >
          <strong className="font-semibold">示例資料</strong>：
          {list.data.listings.every((listing) => listing.sample)
            ? "以下樓盤並非真實放盤，價格同資料只供展示。"
            : "標有「示例」的樓盤並非真實放盤，價格同資料只供展示。"}
        </p>
      )}

      <main className={cn("mx-auto w-full max-w-[1247px] px-4 pb-24", searching && "grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]")}>
        <section>
          {!searching && (
            <>
              <div className="mt-2 grid grid-cols-3 gap-2 sm:gap-5" role="tablist" aria-label="樓盤類別">
                {DEALS.map((deal) => {
                  const on = filters.deal === deal.id;
                  return (
                    <button
                      key={deal.id}
                      type="button"
                      role="tab"
                      aria-selected={on}
                      onClick={() => setFilters((current) => ({ ...current, deal: deal.id }))}
                      className={cn(
                        "h-[52px] border-b-2 text-[18px] font-medium text-[#3c4043] sm:text-[20px]",
                        on ? "border-[#48020c]" : "border-[#e0e0e0]",
                      )}
                    >
                      {deal.label}
                    </button>
                  );
                })}
              </div>
              <FilterBar filters={filters} onChange={setFilters} resultCount={list.status === "ok" ? results.length : null} />
            </>
          )}

          {showCount && list.status === "ok" && (
            <p className="pt-1 pb-5 text-[15px] font-semibold text-[#48020c]">{results.length} 個結果 · 已按最近更新及低於市價排序</p>
          )}

          {list.status === "loading" ? (
            <p
              role="status"
              className="rounded-2xl border border-dashed border-[#ddd9d2] bg-white px-6 py-16 text-center text-[15px] text-[#6d6962]"
            >
              載入樓盤中…
            </p>
          ) : list.status === "error" ? (
            <div className="rounded-2xl border border-dashed border-[#ddd9d2] bg-white px-6 py-16 text-center text-[15px] text-[#6d6962]">
              <p>暫時載入唔到樓盤。</p>
              <button type="button" onClick={list.retry} className="mt-3 text-[14px] text-[#48020c] underline">
                再試一次
              </button>
            </div>
          ) : results.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-[#ddd9d2] bg-white px-6 py-16 text-center text-[15px] text-[#6d6962]">
              沒有符合的樓盤。清除選項或改一個篩選，結果會即時更新。
            </p>
          ) : (
            <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {results.map((listing) => (
                <li key={listing.id}>
                  <ListingCard listing={listing} onOpen={() => open(listing)} />
                </li>
              ))}
            </ul>
          )}
        </section>
        {searching && <Assistant query={query} results={results} />}
      </main>
    </div>
  );
}

function Hero({ value, onChange, onSubmit }: { value: string; onChange: (value: string) => void; onSubmit: () => void }) {
  return (
    <section className="relative h-[400px] overflow-hidden bg-[#12343c]">
      <div className="absolute inset-0 bg-[radial-gradient(90%_80%_at_70%_20%,#d7e7ea_0%,transparent_42%),linear-gradient(115deg,#0e2c33_0%,#1d4c4a_38%,#8f6a45_72%,#c4b39a_100%)]" />
      <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#f7f6f3] to-transparent" />
      <div className="relative mx-auto flex h-full max-w-[572px] flex-col items-center justify-center px-4 text-center text-white">
        <div className="flex items-center gap-2">
          <span className="text-[40px] font-semibold tracking-tight">One Say</span>
          <span className="mt-2 rounded-full bg-white/20 px-2 py-0.5 text-[11px] tracking-wide">BETA</span>
        </div>
        <p className="mt-3 text-[22px] leading-8">AI 搵樓，AI 放盤，香港地產更快一步。</p>
        <form
          className="mt-5 flex h-12 w-full max-w-[520px] items-center gap-2 rounded-full bg-white/95 px-4 text-left text-[#1c1b19] shadow-lg"
          onSubmit={(event) => {
            event.preventDefault();
            onSubmit();
          }}
        >
          <Sparkles className="size-4 shrink-0 text-[#7a2430]" />
          <input
            value={value}
            onChange={(event) => onChange(event.target.value)}
            placeholder="您理想的住宿，一句完美搭配。"
            aria-label="搜尋樓盤"
            className="h-full min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-[#9a958c]"
          />
          <button type="submit" aria-label="搜尋" className="grid size-9 place-items-center rounded-full bg-[#f3f1ec]">
            <Search className="size-4" />
          </button>
        </form>
      </div>
    </section>
  );
}

function SearchBar({ query, onClose }: { query: string; onClose: () => void }) {
  return (
    <div className="flex items-center justify-end gap-3 border-b border-[#eceae6] bg-white px-6 py-3">
      <p className="mr-auto max-w-[50%] truncate text-[15px] text-[#3d3a36]">{query}</p>
      <button
        type="button"
        aria-label="關閉搜尋"
        onClick={onClose}
        className="grid size-9 place-items-center rounded-full hover:bg-[#f3f1ec]"
      >
        <X className="size-4" />
      </button>
    </div>
  );
}

function Assistant({ query, results }: { query: string; results: Listing[] }) {
  const sample = results.slice(0, 2);
  return (
    <aside className="sticky top-20 h-fit rounded-2xl border border-[#eceae6] bg-white p-4">
      <p className="rounded-2xl bg-[#f3f1ec] px-3 py-2 text-[13px] leading-5">{query}</p>
      <p className="mt-4 flex items-center gap-2 text-[14px] font-semibold">
        <Sparkles className="size-4 text-[#7a2430]" />
        One Says
      </p>
      <div className="mt-2 space-y-3 text-[13px] leading-6 text-[#3d3a36]">
        <p>篩選已經套用，結果會隨着類別、租金或售價即時更新。今次有 {results.length} 個樓盤符合。</p>
        {sample.map((listing, index) => (
          <p key={listing.id}>
            {index + 1}. {listing.name} · {listing.district} · {priceLabel(listing).amount} · {listing.beds} 房 {listing.sqft} 呎
          </p>
        ))}
        {results.length === 0 && <p>沒有對得上的盤。放寬地區或價錢，列表會立刻重排。</p>}
      </div>
    </aside>
  );
}
