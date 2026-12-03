import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** The maroon form pieces shared by the steps of 極速登盤. */

export const inputClass =
  "h-10 w-full min-w-0 rounded-[10px] border border-[#e2e0de] bg-white px-3 text-[16px] text-[#1f1f1f] outline-none placeholder:text-[#a8a29e] focus:border-[#48020c] sm:text-[14px]";

export const textareaClass = cn(inputClass, "h-auto resize-y py-2.5 leading-6");

export const cardClass = "min-w-0 rounded-[20px] border border-[#eceae6] bg-white p-4 shadow-[0_8px_30px_rgba(40,20,20,0.07)] sm:p-5";

export function Field({
  label,
  required,
  children,
  className,
}: {
  label: string;
  required?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={cn("block min-w-0", className)}>
      <span className="mb-1.5 block text-[13px] font-medium text-[#1f1f1f]">
        {label}
        {required && <span aria-hidden>*</span>}
      </span>
      {children}
    </label>
  );
}

export function Chip({ on, disabled, onClick, children }: { on: boolean; disabled?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "min-h-9 rounded-[10px] border px-3 py-1.5 text-[13px]",
        on ? "border-[#48020c] bg-[#48020c] text-white" : "border-[#e2e0de] bg-white text-[#1f1f1f] disabled:opacity-40",
      )}
    >
      {children}
    </button>
  );
}

export function PrimaryButton({ className, ...props }: React.ComponentProps<"button">) {
  return (
    <button
      type="button"
      {...props}
      className={cn(
        "h-11 w-full rounded-[10px] bg-[#48020c] px-4 text-[14px] font-medium text-white disabled:cursor-not-allowed disabled:opacity-45",
        className,
      )}
    />
  );
}

export function Tabs<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { id: T; label: string }[];
  onChange: (id: T) => void;
}) {
  return (
    <div role="tablist" aria-label={label} className="grid grid-cols-2 rounded-[12px] bg-[#f1f3f6] p-1">
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          role="tab"
          aria-selected={value === option.id}
          onClick={() => onChange(option.id)}
          className={cn(
            "min-h-9 rounded-[9px] px-2 text-[13px]",
            value === option.id ? "bg-white font-medium text-[#1f1f1f] shadow-sm" : "text-[#52606d]",
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
