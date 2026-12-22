import { useEffect, useState } from "react";
import { MapPin, Phone, Upload, UserRound } from "lucide-react";
import { daysAgo, roomsText } from "@/lib/estate/buying";
import type { Listing } from "@/lib/estate/catalog";
import { cn } from "@/lib/utils";
import { PhotoStrip } from "@/pages/estate/PhotoStrip";

const MISSING = "未提供";

const CHECKS = [
  { title: "必問費用", items: ["車位是否另租", "管理費、差餉、地租由誰付", "水電煤按錶或分錶"] },
  { title: "簽約前檢查", items: ["查冊確認業主身份", "拍片記錄入伙狀態", "租約打釐印"] },
];

/**
 * The rental page. Listings don't hold the design's agent, listing code, dates, floor plans, transport or
 * fees yet (columns requested in docs/plan listing-details-data), so those say 未提供 and nothing is made up.
 */
export function RentDetail({ listing, onEstate }: { listing: Listing; onEstate: () => void }) {
  const area = listing.area || listing.district;
  const [band, floorNo] = listing.floor.split("·").map((part) => part.trim());
  const rooms = `${listing.beds ? `${listing.beds}房` : "開放式"}${listing.baths}浴室`;
  const chips = [...new Set(["代理盤", rooms, ...listing.tags])];
  const has = (tag: string) => (listing.tags.includes(tag) ? tag : MISSING);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [listing.id]);

  return (
    <article className="pt-3 pb-16 pl-4 md:pl-6">
      <PhotoStrip key={listing.id} listing={listing} />

      {listing.sample && (
        <p
          role="note"
          className="mt-4 mr-4 rounded-[12px] border border-[#e0b252] bg-[#fff7e3] px-3 py-2 text-[13px] leading-5 text-[#6b4700] md:mr-6"
        >
          <strong className="font-semibold">示例資料</strong>：此頁並非真實放盤，價格同資料只供展示。
        </p>
      )}

      <div className="mt-6 mr-4 grid grid-cols-[minmax(0,1fr)] items-start gap-x-6 gap-y-10 md:mr-6 lg:grid-cols-2 lg:gap-y-14">
        <header>
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] leading-5">
            <span className="inline-flex items-center gap-1">
              <MapPin className="size-4 shrink-0" />
              {area}
              {listing.kind}
            </span>
            <span aria-hidden>•</span>
            <span>代理盤</span>
            <span aria-hidden>•</span>
            <span className="text-[#70757a]">最後更新於 {listing.updated}</span>
          </p>
          <h1 className="mt-3 text-[20px] leading-7 font-semibold break-words">{listing.title || listing.name}</h1>
          <ul className="mt-4 flex flex-wrap gap-2">
            {chips.map((chip) => (
              <li key={chip} className="rounded-full bg-[#f8f9fa] px-3 py-1.5 text-[12px] leading-4">
                {chip}
              </li>
            ))}
          </ul>
          <p className="mt-4 font-semibold">
            <span className="text-[14px]">HK$</span>
            <span className="text-[30px] leading-10">{listing.price.toLocaleString("en-HK")}/月租</span>
          </p>
        </header>

        <AgentCard key={listing.id} listing={listing} />

        <Section title="樓盤介紹">
          <Intro key={listing.id} text={listing.summary} />
        </Section>

        <Section title="詳情">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <Fact
              label="實用面積"
              value={`${listing.sqft.toLocaleString("en-HK")} 呎`}
              hint={listing.sqft > 0 ? `約 $${Math.round(listing.price / listing.sqft).toLocaleString("en-HK")}/呎` : undefined}
            />
            <Fact label="間隔" value={roomsText(listing.beds, null)} hint={`${listing.baths} 浴室`} />
            <Fact label="樓層" value={band || MISSING} hint={floorNo} />
            <Fact label="小學校網" value={listing.schoolNet || MISSING} />
            <Fact label="中學校網" value={MISSING} />
            <Fact label="地區屋苑" value={listing.name} hint="查看同屋苑樓盤" onHint={onEstate} />
          </div>
        </Section>

        <Section title="完整樓盤資料">
          <dl className="grid grid-cols-2 gap-x-4 gap-y-4 sm:grid-cols-3">
            <Item label="地區" value={area === listing.district ? area : `${listing.district} ${area}`} />
            <Item label="物業類型" value={`${listing.kind} / 住宅租盤`} />
            <Item label="盤源類型" value="代理盤" />
            <Item label="交通" value={has("近地鐵站")} />
            <Item label="景觀 / 裝修" value={has("海景單位")} />
            <Item label="樓齡" value={MISSING} />
            <Item label="寵物政策" value="未提供，建議先問代理" />
            {/* Only the demo rentals state that rates are included. */}
            <Item label="管理費 / 差餉" value={listing.sample ? "月租已包差餉" : "未提供，需租約列明"} />
            <Item label="地址" value={listing.address} />
          </dl>
        </Section>

        <Section title="平面圖">
          <p className="grid h-[120px] place-items-center rounded-[16px] border border-dashed border-[#dadce0] text-[14px] text-[#70757a] lg:h-[200px]">
            平面圖未提供
          </p>
        </Section>

        <Section title="租前費用與合約提醒">
          <div className="grid gap-2 sm:grid-cols-3">
            <Fact
              label="預計入場成本"
              value={`約 HK$${(listing.price * 3).toLocaleString("en-HK")}+`}
              hint="以一般「兩按一上」估算，不包括代理佣金。"
            />
            {CHECKS.map((group) => (
              <div key={group.title} className="rounded-[16px] border border-[#f1f3f4] p-3">
                <h3 className="text-[13px] leading-5">{group.title}</h3>
                <ul className="mt-1.5 list-disc pl-5 text-[13px] leading-5 font-medium">
                  {group.items.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </Section>
      </div>
    </article>
  );
}

function AgentCard({ listing }: { listing: Listing }) {
  const [shareNote, setShareNote] = useState("");
  const [updatedAgo] = useState(() => daysAgo(listing.updated, Date.now()));

  const share = async () => {
    const url = window.location.href;
    try {
      await navigator.clipboard.writeText(url);
      setShareNote("已複製連結");
    } catch {
      setShareNote(url);
    }
  };

  const button = "inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-2xl px-5 text-[14px] font-medium whitespace-nowrap";
  return (
    <section aria-label="代理及刊登資料" className="rounded-[20px] border border-[#f1f3f4] p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-4">
        <span aria-hidden className="grid size-14 shrink-0 place-items-center rounded-full bg-[#f1f3f4] text-[#70757a]">
          <UserRound className="size-6" />
        </span>
        <div className="min-w-0">
          <p className="text-[16px] leading-6 font-semibold">代理資料未提供</p>
          <p className="text-[13px] leading-5 text-[#70757a]">{listing.district} · 代理盤</p>
        </div>
        <div className="flex w-full gap-2 xl:ml-auto xl:w-auto">
          <button type="button" disabled title="代理聯絡方式未提供" className={cn(button, "bg-[#3c4043] text-white disabled:opacity-40")}>
            <Phone className="size-4" />
            聯絡代理
          </button>
          <button type="button" onClick={share} className={cn(button, "border border-[#3c4043] hover:bg-[#f8f9fa]")}>
            <Upload className="size-4" />
            分享比人
          </button>
        </div>
      </div>
      <p role="status" className={cn("text-[13px] leading-5 break-all text-[#70757a]", shareNote && "mt-3")}>
        {shareNote}
      </p>
      <h2 className="mt-4 text-[15px] leading-6 font-semibold">樓盤刊登資料</h2>
      <dl className="mt-2 grid gap-x-6 gap-y-2 text-[13px] leading-5 sm:grid-cols-2">
        <Row k="樓盤編號：" v={MISSING} />
        <Row k="放盤到期日：" v={MISSING} />
        <Row k="刊登/續期日：" v={MISSING} />
        <Row k="記錄更新：" v={updatedAgo} />
      </dl>
    </section>
  );
}

function Intro({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const long = text.length > 180 || text.split("\n").length > 7;
  if (!text) return <p className="text-[14px] text-[#70757a]">{MISSING}</p>;
  return (
    <>
      <p className={cn("text-[14px] leading-[22px] break-words whitespace-pre-wrap", long && !open && "line-clamp-7")}>{text}</p>
      {long && (
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
          className="mt-4 rounded-[12px] bg-[#f8f9fa] px-3 py-2 text-[14px] font-medium"
        >
          {open ? "收合" : "顯示更多"}
        </button>
      )}
    </>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-2 text-[16px] leading-6 font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function Fact({ label, value, hint, onHint }: { label: string; value: string; hint?: string; onHint?: () => void }) {
  return (
    <div className="rounded-[16px] border border-[#f1f3f4] p-3">
      <p className="text-[13px] leading-5 text-[#70757a]">{label}</p>
      <p className="mt-1.5 text-[16px] leading-6 font-semibold break-words">{value}</p>
      {onHint ? (
        <button type="button" onClick={onHint} className="mt-1.5 text-left text-[12px] leading-[18px] text-[#70757a] underline">
          {hint}
        </button>
      ) : (
        hint && <p className="mt-1.5 text-[12px] leading-[18px] text-[#70757a]">{hint}</p>
      )}
    </div>
  );
}

function Item({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[13px] leading-5 text-[#70757a]">{label}</dt>
      <dd className="mt-1 text-[14px] leading-5 font-semibold break-words">{value}</dd>
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between gap-2">
      <dt>{k}</dt>
      <dd className="font-semibold">{v}</dd>
    </div>
  );
}
