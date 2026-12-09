import { useEffect, useState } from "react";
import { EMPTY_INPUT, InputStep, type InputValue } from "@/components/agent/listing/InputStep";
import { PhotoPicker } from "@/components/agent/listing/PhotoPicker";
import { usePhotos } from "@/components/agent/listing/usePhotos";
import { type Review, ReviewStep } from "@/components/agent/listing/ReviewStep";
import { TokenGate } from "@/components/agent/listing/TokenGate";
import { EstateTopBar } from "@/components/estate/TopBar";
import type { ListingDraft } from "@/lib/agent/draft";
import { fromDraft, readInput } from "@/lib/agent/form";
import { agentApi, AgentApiError, savedToken, saveToken } from "@/lib/agent/listing-api";
import { newKey } from "@/lib/agent/photos";
import type { AgentListingStatus } from "@/lib/agent/types";
import { templateWriter } from "@/lib/agent/write";

/** 極速登盤: /agent/new publishes a listing, /agent/new?id=… edits one. */

const NEW_REVIEW = { choice: 0, choiceLang: "zh", ownTitle: "", round: 0, copy: { zh: null, en: null }, addition: "" } as const;

function reviewOfInput(input: InputValue): Review {
  const typed = input.mode === "manual" ? input.typed : {};
  const read = readInput(input.message, typed, input.deal);
  return { ...NEW_REVIEW, fields: read.fields, picks: read.picks, offered: read.offered, warnings: read.warnings, angles: input.angles };
}

/**
 * A saved listing keeps its own title and copy. Where they are still what the templates would write,
 * they go on following the fields, so changing the price doesn't leave the old one in the text.
 */
function reviewOfDraft(draft: ListingDraft): Review {
  const { fields, picks } = fromDraft(draft);
  const brief = { fields, picks, angles: draft.angles };
  const title = (["zh", "en"] as const)
    .map((lang) => ({ choiceLang: lang, choice: templateWriter.titles(brief, lang, 0).indexOf(draft.title) }))
    .find((found) => found.choice >= 0);
  const own = (lang: "zh" | "en") => (!draft.copy[lang] || draft.copy[lang] === templateWriter.copy(brief, lang) ? null : draft.copy[lang]);
  return {
    ...NEW_REVIEW,
    fields,
    picks,
    offered: draft.tags,
    warnings: [],
    angles: draft.angles,
    ...(title ?? { choice: "own" as const, ownTitle: draft.title }),
    copy: { zh: own("zh"), en: own("en") },
  };
}

type Loaded = { status: "idle" | "loading" | "ok" } | { status: "error"; message: string };

export function AgentNewPage() {
  const [id] = useState(() => new URLSearchParams(window.location.search).get("id"));
  const [token, setToken] = useState(savedToken);
  const [expired, setExpired] = useState(false);
  const [input, setInput] = useState<InputValue>(EMPTY_INPUT);
  const [review, setReview] = useState<Review | null>(null);
  const [listingStatus, setListingStatus] = useState<AgentListingStatus>("published");
  const [loaded, setLoaded] = useState<Loaded>({ status: id ? "loading" : "idle" });
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // One per page: a repeated publish (double tap, retry after a lost reply) returns the same listing.
  const [createKey] = useState(newKey);
  const photos = usePhotos(token);

  useEffect(() => {
    document.title = `${id ? "編輯樓盤" : "極速登盤"} · One Say`;
  }, [id]);

  const signOut = (wasRefused: boolean) => {
    saveToken("");
    setToken("");
    setExpired(wasRefused);
  };

  const signIn = (next: string) => {
    saveToken(next);
    setToken(next);
    setExpired(false);
  };

  const needsListing = !!id && !!token && !review;
  useEffect(() => {
    if (!needsListing) return;
    const ctrl = new AbortController();
    agentApi
      .load(token, id, ctrl.signal)
      .then(({ listing, draft }) => {
        setReview(reviewOfDraft(draft));
        setListingStatus(listing.status);
        photos.load(listing.photos ?? []);
        setLoaded({ status: "ok" });
      })
      .catch((err: unknown) => {
        if (ctrl.signal.aborted) return;
        if (err instanceof AgentApiError && err.status === 401) {
          saveToken("");
          setToken("");
          setExpired(true);
        } else setLoaded({ status: "error", message: err instanceof AgentApiError ? err.message : "連線失敗。" });
      });
    return () => ctrl.abort();
    // photos.load only changes with the token.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [needsListing, token, id, attempt]);

  const send = async (request: () => Promise<unknown>, done: () => void) => {
    setBusy(true);
    setError("");
    try {
      await request();
      done();
    } catch (err) {
      setBusy(false);
      if (err instanceof AgentApiError && err.status === 401) signOut(true);
      else setError(err instanceof AgentApiError ? err.message : "連線失敗，未能確認是否成功。請先到工作台查看，避免重複登盤。");
    }
  };

  const toWorkspace = () => window.location.assign("/agent");

  const publish = (draft: ListingDraft) =>
    send(
      () =>
        id
          ? agentApi.update(token, id, { draft, photos: photos.ids })
          : agentApi.create(token, { draft, photos: photos.ids, key: createKey }),
      toWorkspace,
    );

  const picker = <PhotoPicker photos={photos.photos} onAdd={(files) => photos.add(files, () => signOut(true))} onRemove={photos.remove} onMove={photos.move} />;
  const photoState = photos.uploading ? "uploading" : photos.failed ? "failed" : "ready";

  const toggleHidden = () => {
    const status: AgentListingStatus = listingStatus === "published" ? "hidden" : "published";
    void send(
      () => agentApi.update(token, id!, { status }),
      () => {
        setListingStatus(status);
        setBusy(false);
      },
    );
  };

  return (
    <div className="min-h-dvh bg-white text-[#1f1f1f]">
      <EstateTopBar />
      <main className="mx-auto w-full max-w-[1112px] px-4 pt-8 pb-20 sm:px-9">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-[32px] leading-10 font-semibold">{id ? "編輯樓盤" : "極速登盤"}</h1>
            <p className="mt-2 text-[14px] leading-6">
              {review ? "AI 撰寫登盤內容，所有內容必須經紀再三確認。" : "先填必需資料，AI 再幫你生成文案、tags、預覽同合規提示。"}
            </p>
          </div>
          {token && (
            <div className="flex flex-wrap items-center gap-4 text-[13px] text-[#48020c]">
              <a href="/agent" className="underline">
                返回工作台
              </a>
              {id && review && (
                <button type="button" onClick={toggleHidden} disabled={busy} className="underline disabled:opacity-45">
                  {listingStatus === "published" ? "隱藏樓盤" : "重新公開"}
                </button>
              )}
              <button type="button" onClick={() => signOut(false)} className="underline">
                登出
              </button>
            </div>
          )}
        </div>
        {id && listingStatus === "hidden" && review && (
          <p role="status" className="mt-4 rounded-[12px] bg-[#fff7e3] px-3 py-2 text-[13px] text-[#6b4700]">
            此樓盤已隱藏，公開頁面看不到。
          </p>
        )}

        <div className="mt-7">
          {!token && <TokenGate notice={expired ? "登入已失效，請重新輸入代理密碼。" : undefined} onToken={signIn} />}
          {/* Stays mounted behind the sign-in form, so an expired token doesn't lose what was typed. */}
          <div className={token ? undefined : "hidden"}>
            {review ? (
              <ReviewStep
                photos={picker}
                photoState={photoState}
                cover={photos.photos.find((p) => p.state === "ready")?.url ?? null}
                value={review}
                onChange={setReview}
                editing={!!id}
                busy={busy}
                error={error}
                onBack={id ? undefined : () => setReview(null)}
                onPublish={publish}
              />
            ) : !id ? (
              <InputStep
                photos={picker}
                value={input}
                onChange={setInput}
                onSubmit={() => {
                  setError("");
                  setReview(reviewOfInput(input));
                  window.scrollTo(0, 0);
                }}
              />
            ) : loaded.status === "error" ? (
              <div className="text-center text-[14px]">
                <p role="alert">{loaded.message}</p>
                <button
                  type="button"
                  className="mt-3 text-[#48020c] underline"
                  onClick={() => {
                    setLoaded({ status: "loading" });
                    setAttempt((n) => n + 1);
                  }}
                >
                  再試一次
                </button>
              </div>
            ) : (
              <p role="status" className="text-center text-[14px] text-[#70757a]">
                載入中…
              </p>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
