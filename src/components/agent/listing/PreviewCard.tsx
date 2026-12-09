import { priceLabel, unitPrice, type Listing } from "@/lib/estate/catalog";

/** How the listing will look on /estate: the cover photo, or the colour placeholder without one. */
export function PreviewCard({ listing, title, cover = null }: { listing: Listing; title: string; cover?: string | null }) {
  const price = listing.price ? priceLabel(listing) : { mark: "", amount: "未填價格" };
  return (
    <div className="max-w-[360px] overflow-hidden rounded-[18px] border border-[#eceae6] bg-white">
      <div
        className="relative h-40"
        style={{ background: `linear-gradient(145deg, hsl(${listing.hue} 42% 28%), hsl(${listing.hue} 30% 62%))` }}
      >
        {cover ? (
          <img src={cover} alt="" className="absolute inset-0 size-full object-cover" />
        ) : (
          <span className="absolute top-3 left-3 rounded-full bg-black/45 px-2 py-0.5 text-[12px] text-white">暫無相片</span>
        )}
        <span className="absolute right-3 bottom-3 left-3 truncate text-[18px] font-semibold text-white drop-shadow">
          {listing.name || "屋苑名稱"}
        </span>
      </div>
      <div className="px-3 py-3">
        <div className="flex items-start justify-between gap-3">
          <p className="min-w-0 text-[14px] leading-5 font-medium break-words">{title || "未有標題"}</p>
          <p className="shrink-0 text-right text-[#48020c]">
            <span className="mr-1 text-[11px]">{price.mark}</span>
            <span className="text-[16px] font-semibold">{price.amount}</span>
          </p>
        </div>
        <p className="mt-1 text-[12px] text-[#6d6962]">{listing.price && listing.sqft ? unitPrice(listing) : "實用面積及價格未齊"}</p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {listing.tags.map((tag) => (
            <span key={tag} className="rounded-full bg-[#eef3f2] px-2 py-1 text-[11px] text-[#3d3a36]">
              {tag}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
