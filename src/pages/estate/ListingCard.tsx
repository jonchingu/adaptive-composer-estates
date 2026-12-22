import { type Listing, photoUrl, priceLabel, unitPrice } from "@/lib/estate/catalog";
import { cn } from "@/lib/utils";

/** A listing in a grid: the browse page and the estate page. */
export function ListingCard({ listing, onOpen }: { listing: Listing; onOpen: () => void }) {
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
            {listing.title && listing.title !== listing.name && <span className="block text-[12px] text-[#6d6962]">{listing.name}</span>}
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
