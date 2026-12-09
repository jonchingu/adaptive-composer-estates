import { Bookmark, ChevronDown, Eye } from "lucide-react";

export function EstateTopBar({ onHome }: { onHome?: () => void }) {
  const brand = (
    <>
      <Mark />
      One Say
    </>
  );
  const className = "flex items-center gap-2 text-[22px] font-semibold tracking-tight";
  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-[#eceae6] bg-white px-6">
      {onHome ? (
        <button type="button" onClick={onHome} className={className}>
          {brand}
        </button>
      ) : (
        <a href="/estate" className={className}>
          {brand}
        </a>
      )}
      <div className="flex items-center gap-2">
        <IconButton label="瀏覽紀錄">
          <Eye className="size-[18px]" />
        </IconButton>
        <IconButton label="收藏">
          <Bookmark className="size-[18px]" />
        </IconButton>
        <button type="button" className="ml-1 inline-flex h-9 items-center gap-1 rounded-full border border-[#e4e1db] px-3 text-[13px]">
          中文
          <ChevronDown className="size-3.5" />
        </button>
        <button type="button" className="ml-1 h-9 rounded-full bg-[#3a1218] px-4 text-[13px] font-medium text-white">
          登入
        </button>
      </div>
    </header>
  );
}

function IconButton({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <button type="button" aria-label={label} className="grid size-9 place-items-center rounded-full text-[#3d3a36] hover:bg-[#f3f1ec]">
      {children}
    </button>
  );
}

function Mark() {
  return (
    <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden>
      <rect width="22" height="22" rx="6" fill="#7a2430" />
      <path d="M6 15.5 11 6l5 9.5" fill="none" stroke="white" strokeWidth="1.6" />
      <path d="M8.2 12.2h5.6" stroke="white" strokeWidth="1.6" />
    </svg>
  );
}
