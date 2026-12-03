import { useState } from "react";
import { ImageOff } from "lucide-react";
import type { Deal } from "@/lib/estate/catalog";
import { ANGLES } from "@/lib/agent/draft";
import type { Fields } from "@/lib/agent/form";
import { cn } from "@/lib/utils";
import { cardClass, Chip, Field, inputClass, PrimaryButton, Tabs, textareaClass } from "./ui";

export type InputValue = {
  mode: "text" | "manual";
  /** The pasted message (text tab) or the optional extra message (manual tab). */
  message: string;
  typed: Pick<Fields, "estate" | "block" | "price" | "sqft" | "layout" | "view">;
  deal: Deal | null;
  angles: string[];
};

export const EMPTY_INPUT: InputValue = {
  mode: "text",
  message: "",
  typed: { estate: "", block: "", price: "", sqft: "", layout: "", view: "" },
  deal: null,
  angles: [],
};

const MANUAL: { key: keyof InputValue["typed"]; label: string; placeholder: string; required?: boolean }[] = [
  { key: "estate", label: "屋苑", placeholder: "太古城", required: true },
  { key: "block", label: "座數 / 大廈", placeholder: "高山台" },
  { key: "price", label: "價格", placeholder: "HK$12.8M / 月租 15000", required: true },
  { key: "sqft", label: "實用面積", placeholder: "685 sq.ft.", required: true },
  { key: "layout", label: "間隔", placeholder: "3 房 2 廁", required: true },
  { key: "view", label: "景觀 / 座向", placeholder: "東南・內園景" },
];

const EXAMPLE = "太古城高山台三房兩廁，實用 685 呎，業主叫 1280 萬，向東南，內園景，近港鐵站，約睇方便。";

/** Step 1: paste the message, or fill the basics. */
export function InputStep({ value, onChange, onSubmit }: { value: InputValue; onChange: (v: InputValue) => void; onSubmit: () => void }) {
  const [tried, setTried] = useState(false);
  const patch = (next: Partial<InputValue>) => onChange({ ...value, ...next });
  const manual = value.mode === "manual";
  const onlyLink = /^https?:\/\/\S+$/i.test(value.message.trim());
  const missing = manual
    ? MANUAL.some((f) => f.required && !value.typed[f.key].trim()) && "請填寫有 * 的欄位。"
    : (!value.message.trim() && "請先貼上樓盤訊息。") || (onlyLink && "暫時未能讀取連結，請貼上樓盤的文字內容。");

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (missing) setTried(true);
        else onSubmit();
      }}
      className={cn(cardClass, "mx-auto w-full space-y-4", manual ? "max-w-[760px]" : "max-w-[640px]")}
    >
      <Tabs
        label="輸入方法"
        value={value.mode}
        options={[
          { id: "text", label: "貼上樓盤訊息" },
          { id: "manual", label: "手動填寫基本資料" },
        ]}
        onChange={(mode) => {
          setTried(false);
          patch({ mode });
        }}
      />

      {manual ? (
        <div className="grid gap-4 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <div className="grid grid-cols-2 content-start gap-3">
            {MANUAL.map((f) => (
              <Field key={f.key} label={f.label} required={f.required}>
                <input
                  className={inputClass}
                  value={value.typed[f.key]}
                  placeholder={f.placeholder}
                  aria-required={f.required}
                  onChange={(event) => patch({ typed: { ...value.typed, [f.key]: event.target.value } })}
                />
              </Field>
            ))}
          </div>
          <Field label="WhatsApp / 業主訊息（選填）" className="flex flex-col">
            <textarea
              className={cn(textareaClass, "min-h-[140px] flex-1")}
              maxLength={4000}
              value={value.message}
              placeholder={EXAMPLE}
              onChange={(event) => patch({ message: event.target.value })}
            />
          </Field>
        </div>
      ) : (
        <Field label="立即幫你生成">
          <span className="mb-2 block text-[12px] leading-5 text-[#70757a]">
            貼上 WhatsApp 或業主訊息，只會讀取你寫明的資料。原文唔會儲存或公開。
          </span>
          <textarea
            className={cn(textareaClass, "min-h-[150px]")}
            maxLength={4000}
            value={value.message}
            placeholder={EXAMPLE}
            onChange={(event) => patch({ message: event.target.value })}
          />
        </Field>
      )}

      <div>
        <p className="mb-1.5 text-[13px] font-medium">相片 / 影片</p>
        <p className="flex items-center justify-center gap-2 rounded-[12px] border border-dashed border-[#d9d6d3] px-3 py-6 text-center text-[12px] leading-5 text-[#8a8680]">
          <ImageOff className="size-4 shrink-0" />
          暫未支援上載，樓盤會以色塊顯示。
        </p>
      </div>

      <fieldset>
        <legend className="mb-1.5 text-[13px] font-medium">文案角度</legend>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
          {ANGLES.map((angle) => {
            const on = value.angles.includes(angle);
            return (
              <Chip
                key={angle}
                on={on}
                onClick={() => patch({ angles: on ? value.angles.filter((a) => a !== angle) : [...value.angles, angle] })}
              >
                {angle}
              </Chip>
            );
          })}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-1.5 text-[13px] font-medium">放盤類別（不選則按訊息判斷）</legend>
        <div className="grid grid-cols-2 gap-2">
          {(["sale", "rent"] as const).map((deal) => (
            <Chip key={deal} on={value.deal === deal} onClick={() => patch({ deal: value.deal === deal ? null : deal })}>
              {deal === "sale" ? "刊登售盤" : "刊登租盤"}
            </Chip>
          ))}
        </div>
      </fieldset>

      {tried && missing && (
        <p role="alert" className="text-[13px] text-[#b3261e]">
          {missing}
        </p>
      )}
      <PrimaryButton type="submit">自動開始撰寫刊盤內容</PrimaryButton>
    </form>
  );
}
