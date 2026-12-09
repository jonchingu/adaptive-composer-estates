import { useEffect, useRef, useState } from "react";
import { ChevronsRight, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Slide to confirm: drag the handle to the end of the track before an action that can't be undone.
 * A tap or a short drag springs back, so it is hard to trigger by accident. From the keyboard the
 * handle is a slider: arrows step it along, and reaching the end confirms.
 */
export function SlideToConfirm({
  label,
  busyLabel,
  busy = false,
  onConfirm,
  className,
}: {
  label: string;
  busyLabel: string;
  busy?: boolean;
  onConfirm: () => void;
  className?: string;
}) {
  const track = useRef<HTMLDivElement>(null);
  const drag = useRef<{ startX: number; from: number } | null>(null);
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);

  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setWidth(el.clientWidth));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // How far the handle travels: the track less the 44px handle and a 4px inset each side.
  const end = Math.max(0, width - 44 - 8);
  const max = () => end;
  const done = busy || (offset > 0 && offset >= end);

  const finish = (at: number) => {
    const end = max();
    if (end > 0 && at >= end * 0.92) {
      setOffset(end);
      onConfirm();
    } else setOffset(0);
  };

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (done) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { startX: event.clientX, from: offset };
    setDragging(true);
  };
  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    setOffset(Math.min(max(), Math.max(0, drag.current.from + event.clientX - drag.current.startX)));
  };
  const onPointerEnd = () => {
    if (!drag.current) return;
    drag.current = null;
    setDragging(false);
    finish(offset);
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (done) return;
    const end = max();
    const step = end / 4;
    const next =
      event.key === "ArrowRight" || event.key === "ArrowUp"
        ? offset + step
        : event.key === "ArrowLeft" || event.key === "ArrowDown"
          ? offset - step
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? end
              : null;
    if (next === null) return;
    event.preventDefault();
    const clamped = Math.min(end, Math.max(0, next));
    if (clamped >= end) finish(end);
    else setOffset(clamped);
  };

  const progress = max() ? offset / max() : 0;
  return (
    <div
      ref={track}
      className={cn("relative h-[52px] overflow-hidden rounded-full bg-[#f6e4e2] select-none", className)}
    >
      {/* The part already slid over fills in red. */}
      <div
        aria-hidden
        className={cn("absolute inset-y-0 left-0 rounded-full bg-[#b3261e]", !dragging && "transition-[width] duration-200")}
        style={{ width: offset + 48 }}
      />
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 flex items-center justify-center pl-10 text-[14px] font-medium text-[#8c1d18]"
        style={{ opacity: busy ? 0 : 1 - progress * 1.4 }}
      >
        {label}
      </span>
      {busy && (
        <span className="pointer-events-none absolute inset-0 flex items-center justify-center gap-2 text-[14px] font-medium text-white">
          <Loader2 className="size-4 animate-spin" aria-hidden />
          {busyLabel}
        </span>
      )}
      <div
        role="slider"
        tabIndex={done ? -1 : 0}
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(progress * 100)}
        aria-valuetext={done ? busyLabel : label}
        aria-disabled={done}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onKeyDown={onKeyDown}
        className={cn(
          "absolute top-1 left-1 flex size-11 touch-none items-center justify-center rounded-full bg-white text-[#b3261e] shadow-md outline-none focus-visible:ring-2 focus-visible:ring-[#48020c] focus-visible:ring-offset-2",
          done ? "cursor-default" : "cursor-grab active:cursor-grabbing",
          !dragging && "transition-transform duration-200",
        )}
        style={{ transform: `translateX(${offset}px)` }}
      >
        <ChevronsRight className="size-5" aria-hidden />
      </div>
    </div>
  );
}
