import { useEffect } from "react";
import { MapPin } from "lucide-react";
import type { Deal, Listing } from "@/lib/estate/catalog";
import { ListingCard } from "@/pages/estate/ListingCard";

const GROUPS: { deal: Deal; title: string; empty: string }[] = [
  { deal: "sale", title: "買樓", empty: "暫時未有放售樓盤。" },
  { deal: "rent", title: "租樓", empty: "暫時未有放租樓盤。" },
];

/** One residential estate and every published listing in it. `listings` is never empty. */
export function EstateGroup({ listings, onOpen }: { listings: Listing[]; onOpen: (listing: Listing) => void }) {
  const { name } = listings[0];
  const places = [...new Set(listings.map((listing) => listing.area || listing.district))];
  const kinds = [...new Set(listings.map((listing) => listing.kind))];
  const sale = listings.filter((listing) => listing.deal === "sale");
  const rent = listings.filter((listing) => listing.deal === "rent");

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [name]);

  return (
    <article className="px-4 pt-6 pb-16 md:px-6">
      <p className="flex items-center gap-1 text-[13px] leading-5">
        <MapPin className="size-4 shrink-0" />
        {places.join("、")} · {kinds.join("、")}
      </p>
      <h1 className="mt-2 text-[24px] leading-8 font-semibold break-words">{name}</h1>
      <p className="mt-1 text-[14px] leading-6 text-[#70757a]">
        共 {listings.length} 個放盤 · {sale.length} 個放售 · {rent.length} 個放租
      </p>

      {listings.some((listing) => listing.sample) && (
        <p role="note" className="mt-4 rounded-[12px] border border-[#e0b252] bg-[#fff7e3] px-3 py-2 text-[13px] leading-5 text-[#6b4700]">
          <strong className="font-semibold">示例資料</strong>：標有「示例」的樓盤並非真實放盤，價格同資料只供展示。
        </p>
      )}

      <dl className="mt-5 grid gap-2 sm:grid-cols-3">
        <Range label="叫價" values={sale.map((listing) => listing.price)} format={(text) => `HK$${text}萬`} />
        <Range label="月租" values={rent.map((listing) => listing.price)} format={(text) => `HK$${text}`} />
        <Range label="實用面積" values={listings.map((listing) => listing.sqft)} format={(text) => `${text} 呎`} />
      </dl>

      {GROUPS.map(({ deal, title, empty }) => {
        const rows = deal === "sale" ? sale : rent;
        return (
          <section key={deal} className="mt-10">
            <h2 className="mb-3 text-[18px] leading-7 font-semibold">
              {title}（{rows.length}）
            </h2>
            {rows.length ? (
              <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
                {rows.map((listing) => (
                  <li key={listing.id}>
                    <ListingCard listing={listing} onOpen={() => onOpen(listing)} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="rounded-[16px] border border-dashed border-[#dadce0] px-4 py-8 text-center text-[14px] text-[#70757a]">
                {empty}
              </p>
            )}
          </section>
        );
      })}
    </article>
  );
}

/** Lowest to highest across the listings; one number when they agree. */
function Range({ label, values, format }: { label: string; values: number[]; format: (text: string) => string }) {
  const known = values.filter((value) => value > 0);
  const text = [...new Set([Math.min(...known), Math.max(...known)])].map((value) => value.toLocaleString("en-HK")).join(" – ");
  return (
    <div className="rounded-[16px] border border-[#f1f3f4] p-3">
      <dt className="text-[13px] leading-5 text-[#70757a]">{label}</dt>
      <dd className="mt-1.5 text-[16px] leading-6 font-semibold">{known.length ? format(text) : "暫無"}</dd>
    </div>
  );
}
