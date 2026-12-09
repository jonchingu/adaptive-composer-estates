import { useEffect, useState } from "react";
import { Eye, EyeOff, LogOut, Pencil, Trash2, Zap } from "lucide-react";
import { toast } from "sonner";
import { SlideToConfirm } from "@/components/agent/SlideToConfirm";
import { EstateTopBar } from "@/components/estate/TopBar";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { AgentRequestError, deleteListing, fetchAgentListings, setListingStatus, UnauthorizedError } from "@/lib/agent/api";
import { agentPhotoUrl } from "@/lib/agent/photos";
import { cleanToken, clearToken, readToken, saveToken } from "@/lib/agent/token";
import type { AgentListing, AgentListingStatus } from "@/lib/agent/types";
import { countListings, type Fact, listingFacts, listingFormHref, NONE } from "@/lib/agent/workspace";
import { cn } from "@/lib/utils";

/** 代理工作台 (/agent): the agent's own listings, behind their access token. */

/** There are no agent accounts yet: made-up values, shown under a 示例資料 label. */
const SAMPLE_PROFILE: Fact[] = [
  { label: "會員名稱", value: "示例代理" },
  { label: "註冊日期", value: "2026-01-01" },
  { label: "會員等級", value: "示例會員" },
  { label: "剩餘登盤 Credit", value: "100" },
];

type Load = { status: "loading" } | { status: "error" } | { status: "ok"; listings: AgentListing[] };

export function AgentPage() {
  const [token, setToken] = useState(readToken);
  const [refused, setRefused] = useState(false);

  useEffect(() => {
    document.title = "代理工作台 · One Say";
  }, []);

  const signIn = (next: string) => {
    saveToken(next);
    setRefused(false);
    setToken(next);
  };

  const signOut = (wasRefused: boolean) => {
    clearToken();
    setRefused(wasRefused);
    setToken(null);
  };

  return (
    <div className="flex min-h-dvh flex-col bg-[#fdfcfb] text-[#2a2523]">
      <EstateTopBar />
      <Hero />
      <main className="mx-auto w-full max-w-[1020px] flex-1 space-y-4 px-4 py-6 sm:py-10">
        {token ? (
          <Workspace key={token} token={token} onSignOut={() => signOut(false)} onRefused={() => signOut(true)} />
        ) : (
          <SignIn refused={refused} onSubmit={signIn} />
        )}
      </main>
      <div className="h-2 bg-[#48020c]" />
    </div>
  );
}

function Hero() {
  return (
    <section className="relative overflow-hidden bg-[linear-gradient(115deg,#2a0107_0%,#48020c_52%,#7a2430_100%)] text-white">
      {/* Arches, standing in for a photo. */}
      <div aria-hidden className="absolute inset-y-0 right-0 flex w-2/3 items-end justify-end gap-3 pr-[6%] opacity-60 sm:gap-6">
        {["h-[45%]", "h-[78%]", "h-[60%]"].map((height) => (
          <span key={height} className={cn("w-[18%] max-w-[120px] rounded-t-full border border-b-0 border-white/25 bg-white/5", height)} />
        ))}
      </div>
      <div className="relative mx-auto flex h-[170px] max-w-[1020px] flex-col justify-end px-4 pb-6 sm:h-[220px] sm:pb-9">
        <h1 className="text-[28px] font-semibold sm:text-[32px]">代理工作台</h1>
        <p className="mt-1 text-[13px] text-white/85">快速刊登、整理你的樓盤盤源、記錄及報告</p>
      </div>
    </section>
  );
}

function Card({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-2xl border border-[#eeeae6] bg-white p-4 shadow-[0_8px_24px_rgba(40,30,20,0.04)]", className)}>
      {children}
    </section>
  );
}

const heading = "text-[22px] font-semibold text-[#48020c]";
const solidButton =
  "inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[#48020c] px-4 text-[14px] font-medium text-white disabled:opacity-50";
const outlineButton =
  "inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-[#48020c] px-4 text-[14px] font-medium text-[#48020c] hover:bg-[#f8eee9] disabled:opacity-50";

function SignIn({ refused, onSubmit }: { refused: boolean; onSubmit: (token: string) => void }) {
  const [draft, setDraft] = useState("");
  const [invalid, setInvalid] = useState(false);
  const problem = invalid ? "存取碼只可以係英文字母、數字同符號，中間唔可以有空格。" : refused ? "存取碼唔啱，請再輸入一次。" : null;
  return (
    <Card className="mx-auto max-w-[440px] sm:p-6">
      <h2 className={heading}>代理登入</h2>
      <p className="mt-2 text-[14px] leading-6 text-[#6d6962]">輸入代理存取碼去管理樓盤。存取碼只會留喺呢個分頁，閂咗就要再輸入。</p>
      <form
        className="mt-4"
        onSubmit={(event) => {
          event.preventDefault();
          const token = cleanToken(draft);
          if (token) onSubmit(token);
          else setInvalid(true);
        }}
      >
        <label htmlFor="agent-token" className="text-[13px] font-medium">
          代理存取碼
        </label>
        <input
          id="agent-token"
          type="password"
          autoComplete="off"
          required
          value={draft}
          onChange={(event) => {
            setDraft(event.target.value);
            setInvalid(false);
          }}
          aria-invalid={problem !== null}
          aria-describedby={problem ? "agent-token-problem" : undefined}
          className="mt-1 h-11 w-full rounded-xl border border-[#ddd9d2] bg-white px-3 text-[16px] outline-none focus:border-[#48020c]"
        />
        {problem && (
          <p id="agent-token-problem" role="alert" className="mt-2 text-[13px] text-[#b3261e]">
            {problem}
          </p>
        )}
        <button type="submit" className={cn(solidButton, "mt-4 w-full")}>
          進入工作台
        </button>
      </form>
    </Card>
  );
}

function Workspace({ token, onSignOut, onRefused }: { token: string; onSignOut: () => void; onRefused: () => void }) {
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState<ReadonlySet<string>>(new Set());
  // The listing whose delete is being confirmed.
  const [doomed, setDoomed] = useState<AgentListing | null>(null);
  const [deleting, setDeleting] = useState(false);
  // A new slider after a failed delete, so it starts again from the left.
  const [slideKey, setSlideKey] = useState(0);

  useEffect(() => {
    const ctrl = new AbortController();
    fetchAgentListings(token, ctrl.signal)
      .then((listings) => setLoad({ status: "ok", listings }))
      .catch((error: unknown) => {
        if (ctrl.signal.aborted) return;
        if (error instanceof UnauthorizedError) onRefused();
        else setLoad({ status: "error" });
      });
    return () => ctrl.abort();
    // onRefused is a new function each render; only the token or a retry should refetch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, attempt]);

  const retry = () => {
    setLoad({ status: "loading" });
    setAttempt((n) => n + 1);
  };

  const busy = (id: string, on: boolean) =>
    setSaving((current) => {
      const next = new Set(current);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  const changeStatus = async (id: string, status: AgentListingStatus) => {
    busy(id, true);
    try {
      await setListingStatus(token, id, status);
      setLoad((current) =>
        current.status === "ok" ? { status: "ok", listings: current.listings.map((l) => (l.id === id ? { ...l, status } : l)) } : current,
      );
      toast.success(status === "hidden" ? "已隱藏樓盤" : "樓盤已重新顯示");
    } catch (error) {
      if (error instanceof UnauthorizedError) onRefused();
      else if (error instanceof AgentRequestError && error.status === 429) toast.error("操作太頻密，請一分鐘後再試。");
      else if (error instanceof AgentRequestError && error.status === 404) toast.error("搵唔到呢個樓盤，可能已被刪除。");
      else toast.error("更改唔到顯示狀態，請再試一次。");
    } finally {
      busy(id, false);
    }
  };

  const remove = async (listing: AgentListing) => {
    setDeleting(true);
    try {
      await deleteListing(token, listing.id);
      setLoad((current) => (current.status === "ok" ? { status: "ok", listings: current.listings.filter((l) => l.id !== listing.id) } : current));
      setDoomed(null);
      toast.success("已刪除樓盤");
    } catch (error) {
      if (error instanceof UnauthorizedError) return onRefused();
      if (error instanceof AgentRequestError && error.status === 404) {
        // Already gone: drop it from the list too.
        setLoad((current) => (current.status === "ok" ? { status: "ok", listings: current.listings.filter((l) => l.id !== listing.id) } : current));
        setDoomed(null);
        toast.error("搵唔到呢個樓盤，可能已被刪除。");
      } else {
        toast.error(error instanceof AgentRequestError && error.status === 429 ? "操作太頻密，請一分鐘後再試。" : "刪除唔到樓盤，請再試一次。");
        setSlideKey((n) => n + 1);
      }
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <Profile listings={load.status === "ok" ? load.listings : null} onSignOut={onSignOut} />
      <Card>
        <div className="flex items-center justify-between gap-3">
          <h2 className={heading}>樓盤管理</h2>
          <a href={listingFormHref()} className={outlineButton}>
            <Zap className="size-4" aria-hidden />
            極速登盤
          </a>
        </div>
        {load.status === "loading" ? (
          <p role="status" className="py-16 text-center text-[15px] text-[#6d6962]">
            載入樓盤中…
          </p>
        ) : load.status === "error" ? (
          <div role="alert" className="py-16 text-center text-[15px] text-[#6d6962]">
            <p>暫時載入唔到你嘅樓盤。</p>
            <button type="button" onClick={retry} className="mt-3 text-[14px] text-[#48020c] underline">
              再試一次
            </button>
          </div>
        ) : load.listings.length === 0 ? (
          <p className="py-16 text-center text-[15px] text-[#6d6962]">未有樓盤。按「極速登盤」刊登第一個盤。</p>
        ) : (
          <ul className="mt-3 space-y-3">
            {load.listings.map((listing) => (
              <li key={listing.id}>
                <ListingRow
                  token={token}
                  listing={listing}
                  saving={saving.has(listing.id)}
                  onStatus={(status) => changeStatus(listing.id, status)}
                  onDelete={() => setDoomed(listing)}
                />
              </li>
            ))}
          </ul>
        )}
      </Card>
      <ConfirmDelete
        listing={doomed}
        busy={deleting}
        slideKey={slideKey}
        onCancel={() => setDoomed(null)}
        onConfirm={() => doomed && remove(doomed)}
      />
    </>
  );
}

/** Slide to confirm before a listing and its photos are deleted for good. */
function ConfirmDelete({
  listing,
  busy,
  slideKey,
  onCancel,
  onConfirm,
}: {
  listing: AgentListing | null;
  busy: boolean;
  slideKey: number;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  // Kept while the dialog closes, so its text doesn't blank out.
  const [shown, setShown] = useState(listing);
  if (listing && listing !== shown) setShown(listing);
  const photos = shown?.photos?.length ?? 0;
  return (
    <Dialog open={!!listing} onOpenChange={(open) => !open && !busy && onCancel()}>
      <DialogContent showCloseButton={false} className="gap-4 bg-white text-[#2a2523] sm:max-w-[420px]" onInteractOutside={(e) => busy && e.preventDefault()}>
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#f6e4e2] text-[#b3261e]">
            <Trash2 className="size-5" aria-hidden />
          </span>
          <div className="min-w-0">
            <DialogTitle className="text-[18px] font-semibold text-[#2a2523]">刪除樓盤？</DialogTitle>
            <p className="mt-1 text-[14px] font-medium break-words">{shown?.title || shown?.name}</p>
            <p className="text-[12px] break-all text-[#6d6962]">樓盤編號：{shown?.id}</p>
          </div>
        </div>
        <DialogDescription className="text-[14px] leading-6 text-[#4a4541]">
          樓盤{photos ? `及 ${photos} 張相片` : ""}會<strong className="text-[#b3261e]">永久刪除，無法復原</strong>。只想暫時下架，請改用「隱藏樓盤」。
        </DialogDescription>
        <SlideToConfirm key={slideKey} label="向右滑動以刪除" busyLabel="刪除中…" busy={busy} onConfirm={onConfirm} />
        <button type="button" disabled={busy} onClick={onCancel} className={cn(outlineButton, "w-full")}>
          取消
        </button>
      </DialogContent>
    </Dialog>
  );
}

/** 代理資料. listings: null while loading or after a failure, so no count is shown. */
function Profile({ listings, onSignOut }: { listings: AgentListing[] | null; onSignOut: () => void }) {
  const counts = listings && countListings(listings);
  const count = (n: number | undefined) => (n === undefined ? NONE : n.toLocaleString("en-HK"));
  return (
    <Card>
      <div className="flex items-center justify-between gap-3">
        <h2 className={heading}>代理資料</h2>
        <button type="button" onClick={onSignOut} className="inline-flex items-center gap-1 text-[13px] text-[#6d6962] underline">
          <LogOut className="size-3.5" aria-hidden />
          登出
        </button>
      </div>
      <div className="mt-3 grid gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="sm:col-span-2 lg:col-span-1">
          <p className="mb-1.5 inline-block rounded-full border border-[#e0b252] bg-[#fff7e3] px-2 text-[12px] leading-5 text-[#6b4700]">
            示例資料
          </p>
          <Facts facts={SAMPLE_PROFILE} className="text-[14px]" />
        </div>
        <Facts
          className="text-[14px]"
          label="w-[10.5em]"
          facts={[
            { label: "已刊登樓盤數量", value: count(counts?.published) },
            { label: "已租樓盤數量", value: NONE },
            { label: "已賣樓盤數量", value: NONE },
          ]}
        />
        <Facts
          className="text-[14px]"
          label="w-[10.5em]"
          facts={[
            { label: "正在刊登租樓盤數量", value: count(counts?.rent) },
            { label: "正在刊登賣樓盤數量", value: count(counts?.sale) },
            { label: "已隱藏樓盤數量", value: count(counts?.hidden) },
          ]}
        />
      </div>
    </Card>
  );
}

function Facts({ facts, className, label = "w-[9.5em]" }: { facts: Fact[]; className?: string; label?: string }) {
  return (
    <dl className={cn("space-y-1", className)}>
      {facts.map((fact) => (
        <div key={fact.label} className="flex items-baseline gap-2">
          <dt className={cn("shrink-0 text-[#6d6962]", label)}>{fact.label}：</dt>
          <dd className="min-w-0 font-semibold break-words">{fact.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function ListingRow({
  token,
  listing,
  saving,
  onStatus,
  onDelete,
}: {
  token: string;
  listing: AgentListing;
  saving: boolean;
  onStatus: (status: AgentListingStatus) => void;
  onDelete: () => void;
}) {
  const facts = listingFacts(listing);
  const hidden = listing.status === "hidden";
  const title = listing.title || listing.name;
  const columns = "grid gap-x-5 gap-y-1 text-[12px] leading-5 sm:grid-cols-3";
  return (
    <article className="rounded-2xl border border-[#eeeae6] bg-[#faf8f6] p-3" aria-label={title}>
      <header className="flex flex-col gap-2 border-b border-[#e9e4df] pb-3 sm:flex-row sm:justify-between">
        <div className="min-w-0">
          <h3 className="text-[15px] font-semibold break-words">{title}</h3>
          <p className="mt-0.5 text-[12px] break-words text-[#7a2430]">
            {[listing.district, listing.name, listing.address, listing.floor].filter(Boolean).join(" ")}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[12px] sm:flex-col sm:items-end sm:gap-1">
          <p className="break-all">
            樓盤編號：<span className="font-semibold text-[#48020c]">{listing.id}</span>
          </p>
          {hidden && <span className="rounded-full bg-[#4a4541] px-2 leading-5 text-white">已隱藏</span>}
          {listing.sample && <span className="rounded-full border border-[#e0b252] bg-[#fff7e3] px-2 leading-5 text-[#6b4700]">示例</span>}
        </div>
      </header>
      <div className="mt-3 flex flex-col gap-3 md:flex-row">
        <div className="md:w-[140px] md:shrink-0">
          <Cover token={token} listing={listing} className={cn("h-32 rounded-xl md:h-24", hidden && "opacity-40 grayscale")} />
          <div className="mt-2 grid grid-cols-2 gap-2 md:grid-cols-1">
            <a href={listingFormHref(listing.id)} className={cn(solidButton, "h-9 text-[13px]")}>
              <Pencil className="size-3.5" aria-hidden />
              修改樓盤
            </a>
            <button
              type="button"
              disabled={saving}
              onClick={() => onStatus(hidden ? "published" : "hidden")}
              className={cn(outlineButton, "h-9 text-[13px]")}
            >
              {hidden ? <Eye className="size-3.5" aria-hidden /> : <EyeOff className="size-3.5" aria-hidden />}
              {saving ? "儲存中…" : hidden ? "顯示樓盤" : "隱藏樓盤"}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={onDelete}
              className="col-span-2 inline-flex h-9 items-center justify-center gap-1.5 rounded-xl text-[13px] font-medium text-[#b3261e] hover:bg-[#f6e4e2] disabled:opacity-50 md:col-span-1"
            >
              <Trash2 className="size-3.5" aria-hidden />
              刪除樓盤
            </button>
          </div>
        </div>
        <div className="min-w-0 flex-1">
          <div className={columns}>
            {facts.property.map((column, index) => (
              <Facts key={index} facts={column} />
            ))}
          </div>
          <div className={cn(columns, "mt-3 border-t border-[#e9e4df] pt-3")}>
            {facts.listing.map((column, index) => (
              <Facts key={index} facts={column} />
            ))}
          </div>
        </div>
      </div>
    </article>
  );
}

/** The listing's cover photo, fetched with the token (a hidden listing's photos aren't public); the colour block without one. */
function Cover({ token, listing, className }: { token: string; listing: AgentListing; className: string }) {
  const cover = listing.photos?.[0];
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!cover) return;
    const ctrl = new AbortController();
    let made: string | null = null;
    agentPhotoUrl(token, cover, ctrl.signal)
      .then((next) => {
        made = next;
        setUrl(next);
      })
      .catch(() => {});
    return () => {
      ctrl.abort();
      if (made) URL.revokeObjectURL(made);
    };
  }, [token, cover]);
  const count = listing.photos?.length ?? 0;
  return (
    <div
      className={cn("relative overflow-hidden", className)}
      style={{ background: `linear-gradient(145deg, hsl(${listing.hue} 42% 28%), hsl(${listing.hue} 30% 62%))` }}
    >
      {cover && url && <img src={url} alt="" className="size-full object-cover" />}
      <span className="absolute bottom-1.5 left-1.5 rounded-full bg-black/50 px-1.5 text-[11px] leading-5 text-white">
        {count ? `${count} 張相片` : "暫無相片"}
      </span>
    </div>
  );
}
