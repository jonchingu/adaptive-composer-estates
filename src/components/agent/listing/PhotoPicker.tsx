import { useRef } from "react";
import { ChevronLeft, ChevronRight, ImagePlus, LoaderCircle, X } from "lucide-react";
import { MAX_PHOTOS, PHOTO_ACCEPT, type PhotoItem } from "@/lib/agent/photos";
import { cn } from "@/lib/utils";

/** 相片: add, remove and reorder. The first photo is the cover. */
export function PhotoPicker({
  photos,
  onAdd,
  onRemove,
  onMove,
}: {
  photos: PhotoItem[];
  onAdd: (files: File[]) => void;
  onRemove: (key: string) => void;
  onMove: (key: string, by: -1 | 1) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const room = MAX_PHOTOS - photos.length;
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-3">
        <p className="text-[13px] font-medium">相片</p>
        <p className="text-[12px] text-[#70757a]">
          {photos.length}/{MAX_PHOTOS} · 第一張為封面
        </p>
      </div>
      <ul className="grid grid-cols-3 gap-2 sm:grid-cols-5">
        {photos.map((photo, index) => (
          <li key={photo.key} className="relative aspect-[4/3] overflow-hidden rounded-[10px] border border-[#e2e0de] bg-[#f3f1ec]">
            {photo.url && <img src={photo.url} alt={`相片 ${index + 1}`} className="size-full object-cover" />}
            {index === 0 && photo.state !== "error" && (
              <span className="absolute top-1 left-1 rounded-full bg-[#48020c] px-1.5 text-[11px] leading-5 text-white">封面</span>
            )}
            {photo.state === "uploading" && (
              <span role="status" className="absolute inset-0 grid place-items-center bg-white/60">
                <LoaderCircle className="size-5 animate-spin text-[#48020c]" aria-label="上載中" />
              </span>
            )}
            {photo.state === "error" && (
              <span role="alert" className="absolute inset-0 grid place-items-center bg-[#fdecea]/90 p-1 text-center text-[11px] leading-4 text-[#b3261e]">
                {photo.error}
              </span>
            )}
            <button
              type="button"
              onClick={() => onRemove(photo.key)}
              aria-label={`移除相片 ${index + 1}`}
              className="absolute top-1 right-1 grid size-6 place-items-center rounded-full bg-black/55 text-white"
            >
              <X className="size-3.5" />
            </button>
            {photos.length > 1 && photo.state === "ready" && (
              <span className="absolute right-1 bottom-1 flex gap-1">
                <MoveButton label={`相片 ${index + 1} 向前`} disabled={index === 0} onClick={() => onMove(photo.key, -1)}>
                  <ChevronLeft className="size-3.5" />
                </MoveButton>
                <MoveButton label={`相片 ${index + 1} 向後`} disabled={index === photos.length - 1} onClick={() => onMove(photo.key, 1)}>
                  <ChevronRight className="size-3.5" />
                </MoveButton>
              </span>
            )}
          </li>
        ))}
        {room > 0 && (
          <li>
            <button
              type="button"
              onClick={() => input.current?.click()}
              className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-1 rounded-[10px] border border-dashed border-[#c9c4bf] text-[12px] text-[#6d6962] hover:border-[#48020c] hover:text-[#48020c]"
            >
              <ImagePlus className="size-5" />
              加入相片
            </button>
          </li>
        )}
      </ul>
      <input
        ref={input}
        type="file"
        accept={PHOTO_ACCEPT}
        multiple
        hidden
        aria-label="選擇相片"
        onChange={(event) => {
          const files = [...(event.target.files ?? [])].slice(0, room);
          event.target.value = "";
          if (files.length) onAdd(files);
        }}
      />
      <p className="mt-1.5 text-[12px] leading-5 text-[#70757a]">JPEG、PNG 或 WebP。上載前會縮細並移除相片內的位置資料。</p>
    </div>
  );
}

function MoveButton({ label, disabled, onClick, children }: { label: string; disabled: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={cn("grid size-6 place-items-center rounded-full bg-black/55 text-white disabled:opacity-30")}
    >
      {children}
    </button>
  );
}
