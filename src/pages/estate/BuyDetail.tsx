import { useEffect, useState } from "react";
import { Building2, ChevronLeft, Globe, Image, MapPin, Phone } from "lucide-react";
import { type BuyingView, roomsText, salePsf } from "@/lib/estate/buying";
import { galleryTiles, type Listing, photoUrl } from "@/lib/estate/catalog";
import { cn } from "@/lib/utils";

const CHECKS = [
  { title: "財務", items: ["銀行估價是否到價", "壓測是否通過", "印花稅與律師費預算", "是否需要按揭保險"] },
  { title: "物業", items: ["漏水、窗台、冷氣、電線", "裝修是否包含違規改動", "大廈維修/管理費", "平面圖與實際間隔是否一致"] },
  { title: "交易", items: ["查冊確認業權", "是否連租約或交吉", "臨約條款", "成交期與按揭批核時間"] },
];

/** The buying page. The API builds `view` (worker/listings/repo.ts); this only renders it. */
export function BuyDetail({
  listing,
  view,
  onBack,
  onEstate,
}: {
  listing: Listing;
  view: BuyingView;
  onBack: () => void;
  onEstate: () => void;
}) {
  const [hero, setHero] = useState(0);
  const [chip, setChip] = useState(0);
  const [more, setMore] = useState(false);
  const [dealTab, setDealTab] = useState<"sale" | "rent">("sale");
  const [note, setNote] = useState("");
  const [asking, setAsking] = useState(false);
  const [shared, setShared] = useState(false);
  const active = view.chips[chip] ?? view.chips[0];
  const psf = salePsf(listing);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [listing.id]);

  const share = async () => {
    const url = window.location.href;
    try {
      await navigator.clipboard.writeText(url);
      setShared(true);
    } catch {
      setNote(url);
    }
  };

  return (
    <article className="mx-auto w-full max-w-[1352px] px-4 pt-6 pb-16 sm:px-6 lg:px-10">
      <button type="button" onClick={onBack} className="inline-flex items-center gap-1 text-[14px] text-[#70757a] hover:text-[#1f1f1f]">
        <ChevronLeft className="size-4" />
        返回樓盤
      </button>

      {listing.sample && (
        <p role="note" className="mt-4 rounded-[12px] border border-[#e0b252] bg-[#fff7e3] px-3 py-2 text-[14px] leading-6 text-[#6b4700]">
          <strong className="font-semibold">示例資料</strong>：此頁並非真實放盤，價格、成交紀錄同代理資料只供展示。
        </p>
      )}

      <nav aria-label="麵包屑" className="mt-4 flex items-center gap-2 text-[#48020c]">
        <Building2 className="size-6 shrink-0" />
        <p className="text-[16px] leading-6 font-semibold">
          <button type="button" onClick={onBack} className="hover:underline">
            買樓
          </button>
          {` / ${listing.district} / ${view.area} / ${listing.kind} / Property #${view.code}`}
        </p>
      </nav>

      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] items-start gap-x-3 gap-y-10 lg:grid-cols-[minmax(0,1fr)_397px]">
        <Gallery listing={listing} hero={hero} onPick={setHero} />

        <div className="flex flex-col gap-16">
          <header className="flex flex-wrap items-start justify-between gap-6">
            <div className="max-w-[553px]">
              <p className="text-[16px] leading-6 text-[#1f1f1f]">{view.kicker}</p>
              <h1 className="mt-2 text-[32px] leading-10 font-semibold text-[#3c4043]">{view.title}</h1>
              <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[16px] leading-6 text-[#70757a]">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="size-5 shrink-0" />
                  {view.unit}
                </span>
                <span aria-hidden>•</span>
                <span>{view.source}</span>
                <span aria-hidden>•</span>
                <span>最後更新於 {listing.updated}</span>
              </p>
            </div>
            <p className="flex items-baseline font-semibold whitespace-nowrap text-[#48020c]">
              <span className="text-[16px] leading-6">HK$</span>
              <span className="text-[40px] leading-[48px]">{listing.price.toLocaleString("en-HK")}萬</span>
            </p>
          </header>

          <section>
            <h2 className="text-[24px] leading-8 font-semibold text-[#3c4043]">評合總結</h2>
            <div className="mt-2 rounded-[20px] border border-[#e8eaed] bg-[#fafafa] p-3">
              <p className="text-[12px] leading-5 text-[#70757a]">此 AI 生成摘要旨在提供簡介，建議向經紀確認重要資料。</p>
              <div className="mt-2 flex flex-wrap gap-2" role="tablist" aria-label="評合總結">
                {view.chips.map((item, index) => {
                  const on = index === chip;
                  return (
                    <button
                      key={item.label}
                      type="button"
                      role="tab"
                      aria-selected={on}
                      onClick={() => setChip(index)}
                      className={cn(
                        "rounded-[12px] border px-3 py-2 text-[14px] leading-[22px]",
                        on ? "border-[#48020c] bg-[#48020c] text-white" : "border-[#cbd5e1] bg-white text-[#1f1f1f]",
                      )}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
              {active && (
                <p className="mt-2 text-[16px] leading-6 text-[#1f1f1f]">
                  <Rich text={active.text} highlights={active.highlights} />
                </p>
              )}
            </div>
          </section>

          <section>
            <h2 className="text-[24px] leading-8 font-semibold text-[#3c4043]">詳情</h2>
            <div className="mt-2 grid gap-2 sm:grid-cols-3">
              <Fact label="實用面積" value={`${listing.sqft.toLocaleString("en-HK")} 呎`} hint={`約 $${psf.toLocaleString("en-HK")}/呎`} />
              <Fact label="間隔" value={roomsText(listing.beds, view.halls)} hint="自住 / 投資" />
              <Fact label="樓層" value={view.floorBand} hint={view.floorNo || listing.kind} />
              <Fact label="小學校網" value={view.primaryNet} hint="查看校網" />
              <Fact label="中學校網" value={view.secondaryNet} hint="查看校網" />
              <Fact label="地區屋苑" value={listing.name} hint="查看同屋苑樓盤" onHint={onEstate} />
            </div>
            {note && <p className="mt-3 text-[14px] text-[#70757a]">{note}</p>}
          </section>

          <section>
            <h2 className="text-[24px] leading-8 font-semibold text-[#3c4043]">樓盤介紹</h2>
            <div className={cn("mt-2 text-[16px] leading-6 whitespace-pre-wrap text-[#1f1f1f]", !more && "max-h-[9.5rem] overflow-hidden")}>
              <p>{view.intro}</p>
              {more && <p className="mt-4">{view.introMore}</p>}
            </div>
            <button
              type="button"
              onClick={() => setMore((open) => !open)}
              className="mt-3 rounded-[12px] bg-[#faf9f6] px-3 py-2 text-[16px] font-semibold"
            >
              {more ? "收合" : "顯示更多"}
            </button>
          </section>

          <section>
            <h2 className="text-[24px] leading-8 font-semibold text-[#3c4043]">完整樓盤資料</h2>
            <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-5 lg:grid-cols-4">
              {view.profile.map((item) => (
                <div key={item.label}>
                  <dt className="text-[16px] leading-6 text-[#1f1f1f]">{item.label}</dt>
                  <dd className="mt-2 text-[20px] leading-7 font-semibold text-[#3c4043]">{item.value}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section>
            <h2 className="text-[24px] leading-8 font-semibold text-[#3c4043]">成本與按揭估算</h2>
            <div className="mt-2 grid gap-2 md:grid-cols-3">
              <Fact label="首期粗估" value={view.downPayment} hint="以 70% 按揭估算" />
              <Fact label="貸款額粗估" value={view.loan} hint="未計壓測、估價及收入審批" />
              <div className="rounded-[20px] border border-[#e8eaed] bg-[#fafafa] p-3 text-[16px] leading-6">
                <p className="text-[#1f1f1f]">額外成本</p>
                <ul className="mt-2 list-disc pl-5 font-medium text-[#3c4043]">
                  <li>印花稅</li>
                  <li>律師費</li>
                  <li>代理佣金</li>
                  <li>按揭保險 / 雜費</li>
                </ul>
              </div>
            </div>
          </section>

          <section>
            <div className="flex items-center justify-between">
              <h2 className="text-[24px] leading-8 font-semibold text-[#3c4043]">屋苑最近成交</h2>
              <button
                type="button"
                className="text-[16px] text-[#999]"
                onClick={() => setNote(listing.sample ? "示例資料，未有更多成交紀錄。" : "未有更多成交紀錄。")}
              >
                更多
              </button>
            </div>
            <div className="mt-2 rounded-[20px] border border-[#d9d9d9] p-3">
              <div className="grid grid-cols-2 rounded-[12px] bg-[#f1f5f9] p-[5px]" role="tablist" aria-label="成交類別">
                <button
                  type="button"
                  role="tab"
                  aria-selected={dealTab === "sale"}
                  onClick={() => setDealTab("sale")}
                  className={cn(
                    "rounded-[8px] px-3 py-1.5 text-[14px]",
                    dealTab === "sale" ? "bg-white font-medium text-[#0f172a]" : "text-[#334155]",
                  )}
                >
                  買賣成交
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={dealTab === "rent"}
                  onClick={() => setDealTab("rent")}
                  className={cn(
                    "rounded-[8px] px-3 py-1.5 text-[14px]",
                    dealTab === "rent" ? "bg-white font-medium text-[#0f172a]" : "text-[#334155]",
                  )}
                >
                  租賃成交
                </button>
              </div>
              {dealTab === "rent" ? (
                <p className="px-2 py-6 text-[14px] text-[#666]">此頁以買賣為準，暫不列出租賃成交。</p>
              ) : view.sales.length === 0 ? (
                <p className="px-2 py-6 text-[14px] text-[#666]">暫無同屋苑公開成交。</p>
              ) : (
                <div className="mt-5 overflow-x-auto">
                  <table className="w-full min-w-[720px] text-left text-[14px] leading-5">
                    <thead className="border-b border-[#d9d9d9] text-[#666]">
                      <tr className="h-10">
                        <th className="px-2.5 font-normal">成交/註冊日期</th>
                        <th className="px-2.5 font-normal">地址</th>
                        <th className="px-2.5 font-normal">成交價</th>
                        <th className="px-2.5 font-normal">面積 (實/建)</th>
                        <th className="px-2.5 font-normal">呎價 (實/建)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {view.sales.map((sale, index) => (
                        <tr
                          key={`${sale.date}-${sale.address}`}
                          className={cn("h-[45px] text-[#333]", index % 2 === 1 && "bg-[rgba(72,2,12,0.1)]")}
                        >
                          <td className="px-2.5">{sale.date}</td>
                          <td className="px-2.5">{sale.address}</td>
                          <td className="px-2.5">{sale.price}</td>
                          <td className="px-2.5">{sale.area}</td>
                          <td className="px-2.5">{sale.psf}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </section>

          <section>
            <h2 className="text-[24px] leading-8 font-semibold text-[#3c4043]">買前盡職調查清單</h2>
            <div className="mt-2 grid gap-2 md:grid-cols-3">
              {CHECKS.map((group) => (
                <div key={group.title} className="rounded-[20px] border border-[#e8eaed] bg-[#fafafa] p-3">
                  <p className="text-[16px] leading-6">{group.title}</p>
                  <ul className="mt-2 list-disc pl-5 text-[16px] leading-6 font-medium text-[#3c4043]">
                    {group.items.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>
        </div>

        <aside className="flex flex-col gap-5 lg:sticky lg:top-20">
          <div className="rounded-[20px] border border-[#e8eaed] bg-white p-5">
            <div className="flex items-center gap-3">
              <span aria-hidden className="grid size-[60px] shrink-0 place-items-center rounded-full bg-[#48020c] text-[20px] text-white">
                {view.agent.slice(0, 1)}
              </span>
              <div>
                <p className="text-[24px] leading-8 font-semibold text-[#3c4043]">{view.agent}</p>
                <p className="text-[16px] leading-6 text-[#70757a]">{view.agentPlace}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setAsking(true)}
              className="mt-5 inline-flex h-10 w-full items-center justify-center gap-1 rounded-2xl bg-[#48020c] text-[14px] text-white"
            >
              <Phone className="size-5" />
              聯絡代理
            </button>
            <button
              type="button"
              onClick={share}
              className="mt-3 inline-flex h-10 w-full items-center justify-center gap-1 rounded-2xl border border-[#3c4043] text-[14px] text-[#3c4043]"
            >
              <Globe className="size-5" />
              {shared ? "已複製連結" : "分享比人"}
            </button>
            {asking && (
              <p className="mt-3 text-[14px] leading-6 text-[#70757a]">
                {listing.sample ? "示例樓盤，" : "網上"}查詢功能未開放，未有發送或記錄任何資料。
              </p>
            )}
          </div>
          <div className="rounded-[20px] border border-[#e8eaed] bg-white p-5">
            <h2 className="text-[24px] leading-8 font-semibold text-[#3c4043]">樓盤刊登資料</h2>
            <dl className="mt-3 space-y-2 text-[16px] leading-6 text-[#3c4043]">
              <Row k="樓盤編號：" v={view.code} />
              <Row k="刊登/續期日：" v={view.listedOn} />
              {view.expiresOn && <Row k="放盤到期日：" v={view.expiresOn} />}
              <Row k="記錄更新：" v={view.updatedAgo} />
            </dl>
          </div>
        </aside>
      </div>

      <footer className="mt-16 border-t border-[#e8eaed] py-10 text-center text-[16px] text-[#70757a]">
        Copyright © 2026 OneSay Ltd. 版權所有。
      </footer>
    </article>
  );
}

/** Up to three tiles, the picked one large. With photos they show the photos; without, colour blocks and 暫無相片. */
function Gallery({ listing, hero, onPick }: { listing: Listing; hero: number; onPick: (index: number) => void }) {
  const photos = listing.photos ?? [];
  const [main, ...side] = galleryTiles(photos.length, hero);
  const label = (
    <p className="pointer-events-none absolute right-3 bottom-3 inline-flex items-center gap-1.5 rounded-[12px] bg-white p-2 text-[16px] leading-6 font-semibold text-[#1f1f1f] shadow-sm">
      <Image className="size-6" />
      {photos.length ? `共 ${photos.length} 張相片` : "暫無相片"}
    </p>
  );
  return (
    <div className={cn("grid gap-3 lg:col-span-2", side.length && "lg:grid-cols-[minmax(0,1fr)_397px]")}>
      <div className="relative">
        <PhotoButton listing={listing} index={main} className="h-[280px] lg:h-[440px]" onClick={() => onPick(main)} />
        {!side.length && label}
      </div>
      {side.length > 0 && (
        <div className={cn("grid gap-3 lg:grid-cols-1", side.length > 1 && "grid-cols-2")}>
          {side.map((index, at) => (
            <div key={index} className="relative">
              <PhotoButton
                listing={listing}
                index={index}
                className={cn("h-[160px]", side.length > 1 ? "lg:h-[214px]" : "lg:h-[440px]")}
                onClick={() => onPick(index)}
              />
              {at === side.length - 1 && label}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function PhotoButton({ listing, index, className, onClick }: { listing: Listing; index: number; className: string; onClick: () => void }) {
  const photo = listing.photos?.[index];
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn("w-full overflow-hidden rounded-[20px]", className)}
      aria-label={photo ? `查看相片 ${index + 1}` : `查看圖位 ${index + 1}`}
    >
      {photo ? (
        <img src={photoUrl(photo)} alt={`${listing.name} 相片 ${index + 1}`} className="block size-full object-cover" />
      ) : (
        <span className="block size-full" style={{ background: swatch(listing.hue, index * 28) }} />
      )}
    </button>
  );
}

function Fact({ label, value, hint, onHint }: { label: string; value: string; hint: string; onHint?: () => void }) {
  return (
    <div className="rounded-[20px] border border-[#e8eaed] bg-[#fafafa] p-3">
      <p className="text-[16px] leading-6 text-[#1f1f1f]">{label}</p>
      <p className="mt-2 text-[24px] leading-8 font-semibold text-[#3c4043]">{value}</p>
      {onHint ? (
        <button type="button" onClick={onHint} className="mt-2 text-left text-[16px] leading-6 text-[#70757a] underline">
          {hint}
        </button>
      ) : (
        <p className="mt-2 text-[16px] leading-6 text-[#70757a]">{hint}</p>
      )}
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex gap-2">
      <dt className="w-40 shrink-0 font-medium">{k}</dt>
      <dd className="font-semibold">{v}</dd>
    </div>
  );
}

function Rich({ text, highlights }: { text: string; highlights: string[] }) {
  const marks = highlights.filter((item) => item && text.includes(item));
  if (!marks.length) return text;
  const pattern = new RegExp(`(${marks.map(escapeRegExp).join("|")})`, "g");
  return text.split(pattern).map((part, index) =>
    marks.includes(part) ? (
      <strong key={index} className="font-semibold">
        {part}
      </strong>
    ) : (
      <span key={index}>{part}</span>
    ),
  );
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function swatch(hue: number, shift: number): string {
  const next = (hue + shift) % 360;
  return `linear-gradient(145deg, hsl(${next} 42% 28%), hsl(${next} 30% 62%))`;
}
