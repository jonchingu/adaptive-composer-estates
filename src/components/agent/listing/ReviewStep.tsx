import { useState } from "react";
import { CircleAlert, CirclePlus, RefreshCw } from "lucide-react";
import { DISTRICTS, KINDS, type District, type Kind, type Listing } from "@/lib/estate/catalog";
import { FEATURES, LIMITS, type ListingDraft } from "@/lib/agent/draft";
import { applyAddition, type Fields, LAYOUT_TAG, layoutTag, type Picks, resolveTags, toDraft, valuesOf } from "@/lib/agent/form";
import { checks, type Lang, templateWriter } from "@/lib/agent/write";
import { cn } from "@/lib/utils";
import { PreviewCard } from "./PreviewCard";
import { cardClass, Chip, Field, inputClass, PrimaryButton, Tabs, textareaClass } from "./ui";

export type Review = {
  fields: Fields;
  picks: Picks;
  /** Every tag on offer besides the layout and 代理盤. */
  offered: string[];
  angles: string[];
  warnings: string[];
  /** Which generated title is picked; "own" uses `ownTitle`. */
  choice: number | "own";
  /** The language of the suggestions the pick came from, so looking at the other tab changes nothing. */
  choiceLang: Lang;
  ownTitle: string;
  round: number;
  /** Copy the agent edited or saved. Null follows the fields. */
  copy: { zh: string | null; en: string | null };
  addition: string;
};

/** Tags an agent can add by hand, on top of those read from the message. */
const COMMON_TAGS = ["近地鐵站", "有裝修", "連車位", "海景單位", "內園景", "即時交吉"];

const TEXT_FIELDS: { key: "estate" | "block" | "price" | "sqft" | "layout" | "view"; label: string; placeholder: string; max: number }[] = [
  { key: "estate", label: "屋苑", placeholder: "太古城", max: LIMITS.estate },
  { key: "block", label: "座數 / 大廈", placeholder: "高山台", max: LIMITS.block },
  { key: "price", label: "價格", placeholder: "HK$12.8M", max: 30 },
  { key: "sqft", label: "實用面積", placeholder: "685 呎", max: 20 },
  { key: "layout", label: "間隔", placeholder: "3房2浴室", max: 30 },
  { key: "view", label: "景觀 / 座向", placeholder: "東南・內園景", max: LIMITS.view },
];

/** Step 2: correct what was read, pick a title and copy, preview, publish. */
export function ReviewStep({
  photos,
  photoState,
  cover,
  value,
  onChange,
  editing,
  busy,
  error,
  onBack,
  onPublish,
}: {
  photos: React.ReactNode;
  /** Publishing waits while a photo uploads, and while a failed one is still in the list. */
  photoState: "ready" | "uploading" | "failed";
  /** The cover photo's URL, for the preview. */
  cover: string | null;
  value: Review;
  onChange: (v: Review) => void;
  editing: boolean;
  busy: boolean;
  error: string;
  onBack?: () => void;
  onPublish: (draft: ListingDraft) => void;
}) {
  const [lang, setLang] = useState<Lang>("zh");
  const { fields, picks, angles } = value;
  const patch = (next: Partial<Review>) => onChange({ ...value, ...next });
  const setField = (next: Partial<Fields>) => patch({ fields: { ...fields, ...next } });

  const brief = { fields, picks, angles };
  const titles = templateWriter.titles(brief, lang, value.round);
  const choice = value.choice;
  const picked = templateWriter.titles(brief, value.choiceLang, value.round);
  const published = choice === "own" ? value.ownTitle : (picked[choice] ?? picked[0] ?? "");
  const copy = {
    zh: value.copy.zh ?? templateWriter.copy(brief, "zh"),
    en: value.copy.en ?? templateWriter.copy(brief, "en"),
  };
  const draft = toDraft(fields, picks, angles, { title: published, copy });

  const todo = checks(brief, value.warnings);
  if (value.copy.zh !== null || value.copy.en !== null || choice === "own")
    todo.push({ required: false, text: "標題或文案是手動／已儲存版本，改資料後請一併核對。" });

  const layout = layoutTag(fields.layout);
  const tagChoices = [...new Set(["代理盤", ...(layout ? [LAYOUT_TAG] : []), ...value.offered, ...picks.tags, ...COMMON_TAGS])].filter(
    (tag) => tag !== layout && (tag !== LAYOUT_TAG || layout),
  );
  const tagCount = resolveTags(picks.tags, fields.layout).length;

  const toggle = (key: "tags" | "features", item: string) => {
    const list = picks[key].filter((t) => t !== LAYOUT_TAG || layout);
    const next = list.includes(item) ? list.filter((t) => t !== item) : [...list, item];
    patch({ picks: { ...picks, [key]: next } });
  };

  const update = () => {
    const more = applyAddition(value.addition, fields, picks);
    patch({
      fields: more.fields,
      picks: more.picks,
      offered: [...new Set([...value.offered, ...more.offered])],
      warnings: [...new Set([...value.warnings, ...more.warnings])],
      choice: choice === "own" ? "own" : 0,
      copy: { zh: null, en: null },
      addition: "",
    });
  };

  const values = valuesOf(fields);
  const preview: Listing = {
    id: "preview",
    deal: fields.deal || "sale",
    name: fields.estate,
    district: fields.district || "九龍",
    kind: fields.kind || "私人屋苑",
    price: values.price ?? 0,
    sqft: values.sqft ?? 0,
    beds: values.beds ?? 0,
    baths: values.baths ?? 0,
    tags: resolveTags(picks.tags, fields.layout),
    belowMarket: 0,
    floor: fields.floor,
    address: "",
    summary: copy.zh,
    updated: "",
    hue: 350,
    area: fields.area || null,
    schoolNet: null,
    sample: false,
  };

  return (
    <div className="mx-auto grid w-full max-w-[1040px] items-start gap-5 lg:grid-cols-2">
      <section className={cn(cardClass, "space-y-5")}>
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-[18px] font-semibold">已解析刊登內容</h2>
          {onBack && (
            <button type="button" onClick={onBack} className="shrink-0 text-[13px] text-[#48020c] underline">
              返回修改訊息
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label="放盤類別" required>
            <select className={inputClass} value={fields.deal} onChange={(e) => setField({ deal: e.target.value as Fields["deal"] })}>
              <option value="">請選擇</option>
              <option value="sale">售盤（價格以萬計）</option>
              <option value="rent">租盤（月租）</option>
            </select>
          </Field>
          <Field label="物業類別" required>
            <select className={inputClass} value={fields.kind} onChange={(e) => setField({ kind: e.target.value as Kind | "" })}>
              <option value="">請選擇</option>
              {KINDS.map((kind) => (
                <option key={kind}>{kind}</option>
              ))}
            </select>
          </Field>
          <Field label="地區" required>
            <select
              className={inputClass}
              value={fields.district}
              onChange={(e) => setField({ district: e.target.value as District | "" })}
            >
              <option value="">請選擇</option>
              {DISTRICTS.map((district) => (
                <option key={district}>{district}</option>
              ))}
            </select>
          </Field>
          <Field label="小區（選填）">
            <input
              className={inputClass}
              value={fields.area}
              maxLength={LIMITS.area}
              placeholder="大角咀"
              onChange={(e) => setField({ area: e.target.value })}
            />
          </Field>
          {TEXT_FIELDS.map((f) => (
            <Field key={f.key} label={f.label} required={f.key !== "block" && f.key !== "view"}>
              <input
                className={inputClass}
                value={fields[f.key]}
                maxLength={f.max}
                placeholder={f.placeholder}
                onChange={(e) => setField({ [f.key]: e.target.value })}
              />
            </Field>
          ))}
          <Field label="樓層（選填）">
            <input
              className={inputClass}
              value={fields.floor}
              maxLength={LIMITS.floor}
              placeholder="高層"
              onChange={(e) => setField({ floor: e.target.value })}
            />
          </Field>
        </div>

        <fieldset>
          <legend className="mb-2 text-[13px] font-medium">AI 已選擇的標籤（最多{LIMITS.tags}項）</legend>
          <div className="flex flex-wrap gap-2">
            {tagChoices.map((tag) => {
              const on = picks.tags.includes(tag);
              return (
                <Chip key={tag} on={on} disabled={!on && tagCount >= LIMITS.tags} onClick={() => toggle("tags", tag)}>
                  {tag === LAYOUT_TAG ? layout : tag}
                </Chip>
              );
            })}
          </div>
        </fieldset>

        <fieldset>
          <legend className="mb-2 text-[13px] font-medium">樓盤居住體驗感覺特色（最多{LIMITS.features}項）</legend>
          <div className="flex flex-wrap gap-2">
            {FEATURES.map((feature) => {
              const on = picks.features.includes(feature);
              return (
                <Chip
                  key={feature}
                  on={on}
                  disabled={!on && picks.features.length >= LIMITS.features}
                  onClick={() => toggle("features", feature)}
                >
                  {feature}
                </Chip>
              );
            })}
          </div>
        </fieldset>

        <div>
          <p className="mb-2 text-[13px] font-medium">需要經紀確認內容</p>
          <ul className="space-y-1.5">
            {todo.map((item) => (
              <li key={item.text} className="flex gap-2 text-[13px] leading-5">
                {item.required ? (
                  <CircleAlert aria-label="必須處理" className="mt-0.5 size-4 shrink-0 text-[#b3261e]" />
                ) : (
                  <CirclePlus aria-label="請核對" className="mt-0.5 size-4 shrink-0 fill-[#e8912d] text-white" />
                )}
                <span className={cn(item.required && "text-[#b3261e]")}>{item.text}</span>
              </li>
            ))}
          </ul>
          <textarea
            className={cn(textareaClass, "mt-3 min-h-[110px]")}
            aria-label="補充資料"
            maxLength={4000}
            value={value.addition}
            placeholder="經紀自行輸入比 AI 更新 / 新增，例如：高層，有裝修，叫價 1250 萬"
            onChange={(e) => patch({ addition: e.target.value })}
          />
        </div>

        <PrimaryButton onClick={update} disabled={!value.addition.trim()}>
          立即更新
        </PrimaryButton>
      </section>

      <section className={cn(cardClass, "space-y-5")}>
        <h2 className="text-[18px] font-semibold">刊登預覽</h2>
        <Tabs
          label="語言"
          value={lang}
          options={[
            { id: "zh", label: "中文" },
            { id: "en", label: "English" },
          ]}
          onChange={setLang}
        />

        <fieldset>
          <div className="mb-2 flex items-center justify-between gap-3">
            <legend className="float-left text-[13px] font-medium">標題 3 選 1</legend>
            <button
              type="button"
              onClick={() => patch({ round: value.round + 1, choice: 0, choiceLang: lang })}
              className="inline-flex items-center gap-1 text-[13px] text-[#48020c]"
            >
              <RefreshCw className="size-3.5" />
              重新撰寫標題
            </button>
          </div>
          <div className="clear-both space-y-2">
            {titles.map((option, index) => (
              <button
                key={option}
                type="button"
                aria-pressed={choice === index && value.choiceLang === lang}
                onClick={() => patch({ choice: index, choiceLang: lang })}
                className={cn(
                  "block min-h-10 w-full rounded-[10px] border px-3 py-2 text-left text-[14px] break-words",
                  choice === index && value.choiceLang === lang ? "border-[#2f8f5b] bg-[#f2faf5]" : "border-[#e2e0de] bg-white",
                )}
              >
                {option}
              </button>
            ))}
            <input
              className={cn(inputClass, choice === "own" && "border-[#2f8f5b] bg-[#f2faf5]")}
              aria-label="自行撰寫標題"
              placeholder={`自行撰寫標題（限${LIMITS.title}字）`}
              maxLength={LIMITS.title}
              value={value.ownTitle}
              onChange={(e) => patch({ ownTitle: e.target.value, choice: e.target.value.trim() ? "own" : 0 })}
              onFocus={() => value.ownTitle.trim() && patch({ choice: "own" })}
            />
          </div>
        </fieldset>

        <div>
          <div className="mb-2 flex items-center justify-between gap-3">
            <label htmlFor="promo" className="text-[13px] font-medium">
              推廣文案
            </label>
            {value.copy[lang] !== null && (
              <button type="button" onClick={() => patch({ copy: { ...value.copy, [lang]: null } })} className="text-[13px] text-[#48020c]">
                按資料重新生成
              </button>
            )}
          </div>
          <textarea
            id="promo"
            className={cn(textareaClass, "min-h-[160px]")}
            maxLength={LIMITS.copy}
            value={copy[lang]}
            onChange={(e) => patch({ copy: { ...value.copy, [lang]: e.target.value } })}
          />
          <p className="mt-1 text-[12px] text-[#70757a]">公開頁面顯示中文版本。</p>
        </div>

        {photos}

        <div>
          <p className="mb-2 text-[13px] font-medium">樓盤預覽</p>
          <PreviewCard listing={preview} title={published} cover={cover} />
        </div>

        {error && (
          <p role="alert" className="text-[13px] text-[#b3261e]">
            {error}
          </p>
        )}
        <PrimaryButton disabled={!draft || busy || photoState !== "ready"} onClick={() => draft && onPublish(draft)}>
          {busy ? "處理中…" : photoState === "uploading" ? "相片上載中…" : editing ? "儲存更改" : "立即登盤"}
        </PrimaryButton>
        {!draft && <p className="text-[12px] text-[#70757a]">請先處理紅色項目，並確保標題及中文文案不是空白。</p>}
        {photoState === "failed" && <p className="text-[12px] text-[#b3261e]">有相片上載失敗，請移除後再登盤。</p>}
      </section>
    </div>
  );
}
