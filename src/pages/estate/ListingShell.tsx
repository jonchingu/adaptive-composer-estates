import { useState } from "react";
import {
  Bell,
  Building,
  Building2,
  ChartLine,
  ChevronDown,
  Globe,
  Hotel,
  House,
  type LucideIcon,
  Megaphone,
  Menu,
  MessageSquareText,
  PanelLeftClose,
  PanelLeftOpen,
  Warehouse,
} from "lucide-react";
import type { DealFilter } from "@/lib/estate/catalog";
import { cn } from "@/lib/utils";

/** The design's sections. Those with `deal` open the browse page's tabs; the rest have no index page yet, so they are shown as not open. */
const SECTIONS: { label: string; icon: LucideIcon; deal?: DealFilter }[] = [
  { label: "所有樓盤", icon: Building2, deal: "all" },
  { label: "買樓", icon: Building, deal: "sale" },
  { label: "租樓", icon: Hotel, deal: "rent" },
  { label: "一手新盤", icon: Warehouse },
  { label: "服務式住宅", icon: House },
  { label: "最新成交", icon: ChartLine },
  { label: "屋苑專頁", icon: MessageSquareText },
  { label: "地產資訊", icon: Megaphone },
];

type ShellProps = { section: "租樓" | "屋苑專頁"; onHome: () => void; onBrowse: (deal: DealFilter) => void; children: React.ReactNode };

/** The rental and estate pages' frame: the left navigation (an icon rail that expands; a drawer on phones) and the top bar. */
export function ListingShell({ section, onHome, onBrowse, children }: ShellProps) {
  const [expanded, setExpanded] = useState(false);
  return (
    <div
      className="flex min-h-dvh bg-white text-[#3c4043]"
      onKeyDown={(event) => {
        if (event.key === "Escape") setExpanded(false);
      }}
    >
      {expanded && <div aria-hidden className="fixed inset-0 z-40 bg-black/30 md:hidden" onClick={() => setExpanded(false)} />}
      <aside
        className={cn(
          "h-dvh shrink-0 flex-col overflow-y-auto border-r border-[#f1f3f4] bg-white md:sticky md:top-0 md:flex",
          expanded ? "fixed inset-y-0 left-0 z-50 flex w-[220px] px-3 md:z-20 md:w-[200px]" : "hidden w-[56px] items-center px-2",
        )}
      >
        <button type="button" onClick={onHome} aria-label="One Say 壹居，返回樓盤" className="flex h-16 shrink-0 items-center gap-2 px-1">
          <Mark />
          {expanded && (
            <span className="text-left text-[12px] leading-[13px] font-bold">
              壹居
              <br />
              ONESAY
            </span>
          )}
        </button>
        <nav aria-label="主選單" className="w-full">
          <ul className="flex flex-col gap-1">
            {SECTIONS.map(({ label, icon: Icon, deal }) => (
              <li key={label}>
                <button
                  type="button"
                  disabled={!deal}
                  title={deal ? label : `${label}（未開放）`}
                  aria-label={deal ? label : `${label}（未開放）`}
                  aria-current={label === section ? "true" : undefined}
                  onClick={() => deal && onBrowse(deal)}
                  className={cn(
                    "flex h-9 w-full items-center gap-3 rounded-lg px-2 text-[14px] enabled:hover:bg-[#f1f3f4] disabled:text-[#80868b]/60",
                    !expanded && "justify-center",
                    label === section && "bg-[#f8f9fa] font-medium",
                  )}
                >
                  <Icon className="size-[18px] shrink-0" />
                  {expanded && <span className="truncate">{label}</span>}
                  {expanded && !deal && <span className="ml-auto text-[11px] whitespace-nowrap">未開放</span>}
                </button>
              </li>
            ))}
          </ul>
        </nav>
        <button
          type="button"
          aria-expanded={expanded}
          aria-label={expanded ? "收起選單" : "展開選單"}
          onClick={() => setExpanded((open) => !open)}
          className="mt-auto mb-3 grid size-9 shrink-0 place-items-center rounded-lg hover:bg-[#f1f3f4]"
        >
          {expanded ? <PanelLeftClose className="size-[18px]" /> : <PanelLeftOpen className="size-[18px]" />}
        </button>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-10 flex h-16 shrink-0 items-center gap-2 border-b border-[#f1f3f4] bg-white px-4 md:px-6">
          <button
            type="button"
            aria-label="展開選單"
            onClick={() => setExpanded(true)}
            className="-ml-2 grid size-10 shrink-0 place-items-center md:hidden"
          >
            <Menu className="size-5" />
          </button>
          <button type="button" onClick={onHome} aria-label="One Say 壹居，返回樓盤" className="md:hidden">
            <Mark />
          </button>
          <p className="hidden text-[14px] font-medium sm:block">壹居尋找理想居所 · Find your place</p>
          {/* Notifications, language and sign-in don't exist yet. */}
          <div className="ml-auto flex items-center gap-2">
            <button
              type="button"
              disabled
              aria-label="通知（未開放）"
              title="通知（未開放）"
              className="hidden size-9 place-items-center disabled:opacity-50 sm:grid"
            >
              <Bell className="size-[18px]" />
            </button>
            <button
              type="button"
              disabled
              title="語言（未開放）"
              className="inline-flex h-9 items-center gap-1 px-2 text-[14px] disabled:opacity-50"
            >
              <Globe className="size-4" />
              中文
              <ChevronDown className="size-4" />
            </button>
            <button
              type="button"
              disabled
              title="登入（未開放）"
              className="h-9 rounded-2xl bg-[#3c4043] px-5 text-[14px] font-medium text-white disabled:opacity-50"
            >
              登入
            </button>
          </div>
        </header>
        <main className="flex-1">{children}</main>
        <footer className="mx-4 border-t border-[#f1f3f4] py-8 text-center text-[13px] text-[#70757a] md:mx-6">
          Copyright © 2026 OneSay Ltd. 版權所有。
        </footer>
      </div>
    </div>
  );
}

function Mark() {
  return (
    <svg width="28" height="22" viewBox="0 0 28 22" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden className="shrink-0">
      <path d="M2 20V11.5L10.5 3l3.5 3.5M8 20v-6l9.5-10L26 12.5V20h-6v-6.5" />
    </svg>
  );
}
