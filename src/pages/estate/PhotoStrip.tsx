import { useEffect, useRef, useState } from "react";
import { Image, X } from "lucide-react";
import { type Listing, photoUrl } from "@/lib/estate/catalog";
import { cn } from "@/lib/utils";

/** The cover large, then groups of up to three (one wide over two small), scrolling off the right edge. Any photo opens them all. */
export function PhotoStrip({ listing }: { listing: Listing }) {
  const photos = listing.photos ?? [];
  const [openAt, setOpenAt] = useState<number | null>(null);

  if (!photos.length) {
    return (
      <div
        className="relative mr-4 h-[260px] rounded-[20px] md:mr-6 lg:h-[440px]"
        style={{ background: `linear-gradient(145deg, hsl(${listing.hue} 42% 28%), hsl(${listing.hue} 30% 62%))` }}
      >
        <span className="absolute right-3 bottom-3 inline-flex items-center gap-1.5 rounded-[12px] bg-white px-3 py-2 text-[14px] font-medium">
          <Image className="size-[18px]" />
          暫無相片
        </span>
      </div>
    );
  }

  const groups: number[][] = [];
  for (let i = 1; i < photos.length; i += 3) groups.push(photos.map((_, at) => at).slice(i, i + 3));

  const tile = (index: number, className: string) => (
    <button
      key={photos[index]}
      type="button"
      aria-label={`查看相片 ${index + 1}`}
      onClick={() => setOpenAt(index)}
      className={cn("overflow-hidden rounded-[20px] bg-[#f1f3f4]", className)}
    >
      <img src={photoUrl(photos[index])} alt="" className="block size-full object-cover" />
    </button>
  );

  return (
    <>
      <div className="flex h-[260px] [scrollbar-width:none] gap-3 overflow-x-auto pr-4 md:pr-6 lg:h-[440px]">
        <div className={cn("relative h-full shrink-0", groups.length ? "w-[86%] md:w-[52%]" : "w-full")}>
          {tile(0, "size-full")}
          <button
            type="button"
            onClick={() => setOpenAt(0)}
            className="absolute right-3 bottom-3 inline-flex items-center gap-1.5 rounded-[12px] bg-white px-3 py-2 text-[14px] font-medium shadow-sm"
          >
            <Image className="size-[18px]" />
            查看全部相片
          </button>
        </div>
        {groups.map((group) => (
          <div key={group[0]} className="grid h-full w-[86%] shrink-0 auto-rows-fr grid-cols-2 gap-3 md:w-[44%]">
            {group.map((index, at) => tile(index, cn("min-h-0", (at === 0 || group.length === 2) && "col-span-2")))}
          </div>
        ))}
      </div>
      {openAt !== null && <AllPhotos listing={listing} photos={photos} start={openAt} onClose={() => setOpenAt(null)} />}
    </>
  );
}

function AllPhotos({ listing, photos, start, onClose }: { listing: Listing; photos: string[]; start: number; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const first = useRef<HTMLImageElement>(null);

  useEffect(() => {
    dialog.current?.showModal();
    first.current?.scrollIntoView();
    // The page behind the dialog must not scroll meanwhile.
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-label={`${listing.title || listing.name} 全部相片`}
      onClose={onClose}
      className="m-0 h-dvh max-h-none w-screen max-w-none overflow-y-auto bg-white text-[#3c4043]"
    >
      <div className="sticky top-0 flex h-14 items-center justify-between bg-white px-4">
        <p className="text-[14px] font-medium">共 {photos.length} 張相片</p>
        <button
          type="button"
          aria-label="關閉"
          onClick={onClose}
          className="grid size-10 place-items-center rounded-full hover:bg-[#f1f3f4]"
        >
          <X className="size-5" />
        </button>
      </div>
      <div className="mx-auto flex max-w-[960px] flex-col gap-3 px-4 pb-10">
        {photos.map((id, index) => (
          <img
            key={id}
            ref={index === start ? first : undefined}
            src={photoUrl(id)}
            alt={`${listing.name} 相片 ${index + 1}`}
            className="aspect-[3/2] w-full scroll-mt-16 rounded-[12px] bg-[#f1f3f4] object-contain"
          />
        ))}
      </div>
    </dialog>
  );
}
