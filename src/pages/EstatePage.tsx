import { useEffect, useMemo, useState } from "react";
import { Search, Sparkles, X } from "lucide-react";
import { FilterBar } from "@/components/estate/FilterBar";
import { EstateTopBar } from "@/components/estate/TopBar";
import { BuyDetail } from "@/pages/estate/BuyDetail";
import { useListingDetail, useListings } from "@/lib/estate/api";
import {
  applyFilters,
  EMPTY_FILTERS,
  filtersFromQuery,
  hasActiveFilters,
  photoUrl,
  priceLabel,
  unitPrice,
  type DealFilter,
  type Filters,
  type Listing,
} from "@/lib/estate/catalog";
import { cn } from "@/lib/utils";

const DEALS: { id: DealFilter; label: string }[] = [
  { id: "all", label: "所有樓盤" },
  { id: "sale", label: "買樓" },
  { id: "rent", label: "租屋" },
];

function saleIdFromLocation(): string | null {
  const path = window.location.pathname.replace(/\/+$/, "");
  const match = path.match(/^\/estate\/([^/]+)$/);
  return match ? decodeURIComponent(match[1]) : null;
}

export function EstatePage() {
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [draft, setDraft] = useState("");
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [selected, setSelected] = useState<Listing | null>(null);
  const [saleId, setSaleId] = useState<string | null>(saleIdFromLocation);
  const list = useListings();
  const all = useMemo(() => (list.status === "ok" ? list.data.listings : []), [list]);
  const sale = useListingDetail(saleId);
  const saleListing = sale?.status === "ok" && sale.data.buying ? sale.data.listing : null;

  useEffect(() => {
    document.title = saleListing ? `${saleListing.name} · One Say` : "One Say 壹居";
  }, [saleListing]);

  useEffect(() => {
    const sync = () => setSaleId(saleIdFromLocation());
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, []);

  const results = useMemo(() => applyFilters(all, filters, searching ? query : ""), [all, filters, query, searching]);
  const showCount = filters.deal !== "all" || hasActiveFilters(filters) || searching;

  const openSale = (id: string) => {
    setSelected(null);
    window.history.pushState({ sale: id }, "", `/estate/${id}`);
    setSaleId(id);
  };

  const closeSale = () => {
    if (window.history.state?.sale) {
      window.history.back();
      return;
    }
    window.history.pushState(null, "", "/estate");
    setSaleId(null);
  };

  const submitSearch = () => {
    const text = draft.trim();
    if (!text) return;
    setQuery(text);
    setFilters((current) => filtersFromQuery(text, current));
    setSearching(true);
    setSelected(null);
  };

  if (saleId) {
    return (
      <div className="min-h-full bg-white text-[#1f1f1f]">
        <EstateTopBar onHome={closeSale} />
        {sale?.status === "ok" && saleListing && sale.data.buying ? (
          <BuyDetail listing={saleListing} view={sale.data.buying} onBack={closeSale} />
        ) : sale?.status === "loading" ? (
          <p className="mx-auto max-w-3xl px-6 py-16 text-[16px] text-[#70757a]" role="status">
            載入中…
          </p>
        ) : sale?.status === "error" && !sale.notFound ? (
          <div className="mx-auto max-w-3xl px-6 py-16">
            <p className="text-[16px]">暫時載入唔到這個買盤。</p>
            <button type="button" onClick={sale.retry} className="mt-4 text-[14px] text-[#48020c] underline">
              再試一次
            </button>
          </div>
        ) : (
          <div className="mx-auto max-w-3xl px-6 py-16">
            <p className="text-[16px]">找不到這個買盤。</p>
            <button type="button" onClick={closeSale} className="mt-4 text-[14px] text-[#48020c] underline">
              返回樓盤
            </button>
          </div>
        )}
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
                  <ListingCard listing={listing} onOpen={() => (listing.deal === "sale" ? openSale(listing.id) : setSelected(listing))} />
                </li>
              ))}
            </ul>
          )}
        </section>
        {searching && <Assistant query={query} results={results} />}
      </main>

      {selected && <Detail listing={selected} onClose={() => setSelected(null)} />}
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

function ListingCard({ listing, onOpen }: { listing: Listing; onOpen: () => void }) {
  const price = priceLabel(listing);
  const cover = listing.photos?.[0];
  return (
    <button
      type="button"
      onClick={onOpen}
      className="block w-full overflow-hidden rounded-2xl bg-white text-left shadow-[0_8px_24px_rgba(40,30,20,0.06)]"
    >
      <span
        className="relative block h-40"
        style={{ background: `linear-gradient(145deg, hsl(${listing.hue} 42% 28%), hsl(${listing.hue} 30% 62%))` }}
      >
        {cover && <img src={photoUrl(cover)} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" />}
        <span className="absolute top-3 left-3 rounded-full bg-black/45 px-2 py-0.5 text-[12px] text-white">{listing.tags[0]}</span>
        {listing.sample && <SampleMark className="absolute top-3 right-3" />}
        {/* 0 means nobody compared it with the market, so nothing is claimed. */}
        {listing.belowMarket > 0 && (
          <span className="absolute right-3 bottom-3 rounded-full bg-[#1f7a4d] px-2 py-1 text-[12px] text-white">
            低於同區均價 {listing.belowMarket}%
          </span>
        )}
      </span>
      <span className="block px-3 py-3">
        <span className="flex items-start justify-between gap-3">
          <span className="min-w-0">
            <span className="block text-[16px] font-medium break-words">{listing.title || listing.name}</span>
            {listing.title && listing.title !== listing.name && (
              <span className="block text-[12px] text-[#6d6962]">{listing.name}</span>
            )}
          </span>
          <span className="shrink-0 text-right">
            <span className="mr-1 text-[11px] text-[#6d6962]">{price.mark}</span>
            <span className="text-[16px] font-semibold">{price.amount}</span>
          </span>
        </span>
        <span className="mt-1 block text-[13px] text-[#6d6962]">{unitPrice(listing)}</span>
        <span className="mt-2 inline-flex rounded-full bg-[#f3f1ec] px-2 py-1 text-[12px] text-[#3d3a36]">
          {listing.beds} 房 {listing.baths} 浴室
        </span>
      </span>
    </button>
  );
}

function SampleMark({ className }: { className?: string }) {
  return (
    <span
      className={cn("inline-block rounded-full border border-[#e0b252] bg-[#fff7e3] px-2 py-0.5 text-[12px] text-[#6b4700]", className)}
    >
      示例
    </span>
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

function Detail({ listing, onClose }: { listing: Listing; onClose: () => void }) {
  const price = priceLabel(listing);
  const sale = listing.deal === "sale";
  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-black/30" onClick={onClose}>
      <article className="h-full w-full max-w-[560px] overflow-y-auto bg-white p-6 shadow-2xl" onClick={(event) => event.stopPropagation()}>
        <div className="flex items-start justify-between gap-4">
          <p className="text-[13px] text-[#6d6962]">
            {sale ? "買樓" : "租屋"} / {listing.district} / {listing.kind}
          </p>
          <button
            type="button"
            aria-label="關閉"
            onClick={onClose}
            className="grid size-9 place-items-center rounded-full hover:bg-[#f3f1ec]"
          >
            <X className="size-4" />
          </button>
        </div>
        <DrawerPhotos listing={listing} />
        <h2 className="mt-5 text-[28px] leading-9 font-semibold break-words">{listing.title || listing.name}</h2>
        {listing.sample && <SampleMark className="mt-2" />}
        <p className="mt-1 text-[14px] text-[#6d6962]">
          {listing.address} · 最後更新於 {listing.updated}
        </p>
        <p className="mt-3 text-[24px] font-semibold">
          <span className="mr-1 text-[14px] font-normal text-[#6d6962]">{price.mark}</span>
          {price.amount}
        </p>
        <p className="mt-4 text-[15px] leading-7">{listing.summary}</p>
        <div className="mt-5 flex flex-wrap gap-2">
          {listing.tags.map((tag) => (
            <span key={tag} className="rounded-full bg-[#f3f1ec] px-3 py-1 text-[13px]">
              {tag}
            </span>
          ))}
        </div>
        <h3 className="mt-8 text-[18px] font-semibold">詳情</h3>
        <dl className="mt-3 grid grid-cols-3 gap-3">
          <Fact k="實用面積" v={`${listing.sqft.toLocaleString("en-HK")} 呎`} />
          <Fact k="間隔" v={`${listing.beds} 房 ${listing.baths} 浴室`} />
          <Fact k="樓層" v={listing.floor} />
        </dl>
        <p className="mt-4 text-[13px] text-[#6d6962]">
          {unitPrice(listing)}
          {/* Only the demo rentals state that rates are included. */}
          {sale ? " · 自住 / 投資" : listing.sample ? " · 月租已包差餉" : ""}
        </p>
      </article>
    </div>
  );
}

/** The drawer's photo: the cover large, the rest in a row to pick from. The colour block without photos. */
function DrawerPhotos({ listing }: { listing: Listing }) {
  const photos = listing.photos ?? [];
  const [shown, setShown] = useState(0);
  const current = photos[shown] ?? photos[0];
  return (
    <div className="mt-4">
      <div
        className="relative h-48 overflow-hidden rounded-2xl sm:h-64"
        style={{ background: `linear-gradient(145deg, hsl(${listing.hue} 42% 28%), hsl(${listing.hue} 30% 62%))` }}
      >
        {current ? (
          <img src={photoUrl(current)} alt={`${listing.name} 相片 ${shown + 1}`} className="size-full object-cover" />
        ) : (
          <span className="absolute right-3 bottom-3 rounded-full bg-white px-2 py-1 text-[12px] text-[#1f1f1f]">暫無相片</span>
        )}
      </div>
      {photos.length > 1 && (
        <div className="mt-2 flex gap-2 overflow-x-auto">
          {photos.map((id, index) => (
            <button
              key={id}
              type="button"
              aria-label={`查看相片 ${index + 1}`}
              aria-pressed={index === shown}
              onClick={() => setShown(index)}
              className={cn("h-14 w-20 shrink-0 overflow-hidden rounded-lg border-2", index === shown ? "border-[#48020c]" : "border-transparent")}
            >
              <img src={photoUrl(id)} alt="" loading="lazy" className="size-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function Fact({ k, v }: { k: string; v: string }) {
  return (
    <div className="rounded-xl bg-[#f7f6f3] p-3">
      <dt className="text-[12px] text-[#6d6962]">{k}</dt>
      <dd className="mt-1 text-[15px] font-medium">{v}</dd>
    </div>
  );
}
