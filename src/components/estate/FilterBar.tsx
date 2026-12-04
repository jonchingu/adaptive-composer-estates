/**
 * The browse page's filter row and its one menu box (levels and options: lib/estate/filterMenu.ts).
 * A dropdown under the pressed button, or a bottom sheet on a small screen.
 */
import { useEffect, useReducer, useRef, useSyncExternalStore, type Dispatch, type KeyboardEvent } from "react";
import { Check, ChevronDown, ChevronLeft, ChevronRight, SlidersHorizontal, X } from "lucide-react";
import { Dialog, Popover } from "radix-ui";
import { EMPTY_FILTERS, type Filters } from "@/lib/estate/catalog";
import {
  choiceLabel,
  GROUPS,
  groupLabel,
  groupOptions,
  isMulti,
  isSet,
  menuReducer,
  pillLabel,
  type MenuAction,
  type MenuState,
  type Opener,
} from "@/lib/estate/filterMenu";
import { cn } from "@/lib/utils";

/** Too narrow, or too short, for a box under a button. */
const SHEET_QUERY = "(max-width: 639px), (max-height: 500px)";

/** The dropdown's height, and the room it takes under its button (with the gap and the screen margin). */
const BOX_HEIGHT = 360;
const BOX_ROOM = BOX_HEIGHT + 20;

function useSheet() {
  return useSyncExternalStore(
    (onChange) => {
      const media = window.matchMedia(SHEET_QUERY);
      media.addEventListener("change", onChange);
      return () => media.removeEventListener("change", onChange);
    },
    () => window.matchMedia(SHEET_QUERY).matches,
  );
}

export function FilterBar({
  filters,
  onChange,
  resultCount,
}: {
  filters: Filters;
  onChange: (update: (current: Filters) => Filters) => void;
  /** null while the listings are loading or failed to load. */
  resultCount: number | null;
}) {
  const [menu, dispatch] = useReducer(menuReducer, null);
  const sheet = useSheet();
  const barRef = useRef<HTMLDivElement>(null);
  /** The button the box hangs under, and gets focus back on close. */
  const openerRef = useRef<HTMLButtonElement | null>(null);
  const keepFocus = useRef(false);
  const activeCount = GROUPS.filter((group) => isSet(filters, group)).length;

  const press = (opener: Opener, button: HTMLButtonElement) => {
    openerRef.current = button;
    // Make room first, so the box drops down instead of flipping up over the page's top.
    // A page too short to scroll that far still gets the flip.
    const short = BOX_ROOM - (window.innerHeight - button.getBoundingClientRect().bottom);
    if (!sheet && menu?.opener !== opener && short > 0) window.scrollBy({ top: short, behavior: "instant" });
    keepFocus.current = false;
    dispatch({ type: "press", opener });
  };
  const triggerProps = (opener: Opener) => ({
    type: "button" as const,
    "aria-haspopup": "dialog" as const,
    "aria-expanded": menu?.opener === opener,
    "data-filter-trigger": true,
  });

  const focusOpener = (event: Event) => {
    event.preventDefault();
    // After a click elsewhere, focus belongs to what was clicked.
    if (!keepFocus.current) openerRef.current?.focus({ preventScroll: true });
    keepFocus.current = false;
  };

  const panel = menu && (
    <Panel menu={menu} dispatch={dispatch} filters={filters} onChange={onChange} sheet={sheet} resultCount={resultCount} />
  );
  const title = "篩選";

  return (
    // One equal column per control, as wide as the card grid below. A phone keeps only the two buttons.
    <div ref={barRef} className="grid grid-cols-2 gap-2 pt-6 pb-4 sm:grid-cols-4 xl:grid-cols-8">
      <button
        {...triggerProps("all")}
        onClick={(event) => press("all", event.currentTarget)}
        className="inline-flex h-11 items-center justify-center gap-2 rounded-full border border-[#48020c] bg-white text-[15px] whitespace-nowrap text-[#48020c] sm:h-9"
      >
        <SlidersHorizontal className="size-4" />
        所有篩選條件
        {activeCount > 0 && (
          <span className="grid size-5 place-items-center rounded-full bg-[#48020c] text-[12px] text-white sm:hidden">{activeCount}</span>
        )}
      </button>
      {GROUPS.map((group) => (
        <button
          key={group}
          {...triggerProps(group)}
          onClick={(event) => press(group, event.currentTarget)}
          className={cn(
            "hidden h-9 w-full items-center justify-between gap-1 rounded-full border px-3 text-[15px] sm:flex",
            isSet(filters, group) ? "border-[#48020c] bg-[#f8eee9] text-[#48020c]" : "border-[#dadce0] bg-white text-[#3c4043]",
          )}
        >
          <span className="truncate">{pillLabel(filters, group)}</span>
          <ChevronDown className="size-4 shrink-0" />
        </button>
      ))}
      <button
        type="button"
        className="inline-flex h-11 items-center justify-center gap-1.5 rounded-full bg-[#333] text-[15px] whitespace-nowrap text-white sm:h-9"
        onClick={() => onChange((current) => ({ ...EMPTY_FILTERS, deal: current.deal }))}
      >
        清除選項
        <X className="size-4" />
      </button>

      {sheet ? (
        <Dialog.Root open={!!menu} onOpenChange={(open) => !open && dispatch({ type: "close" })}>
          <Dialog.Portal>
            <Dialog.Overlay className="fixed inset-0 z-40 bg-black/40" />
            <Dialog.Content
              aria-describedby={undefined}
              onOpenAutoFocus={(event) => event.preventDefault()}
              onCloseAutoFocus={focusOpener}
              className="data-[state=open]:animate-in data-[state=open]:slide-in-from-bottom fixed inset-x-0 bottom-0 z-50 flex h-[min(520px,85dvh)] flex-col overflow-hidden rounded-t-2xl bg-white pb-[env(safe-area-inset-bottom)] text-[#1c1b19] shadow-2xl duration-200 outline-none motion-reduce:animate-none"
            >
              <Dialog.Title className="sr-only">{title}</Dialog.Title>
              {panel}
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      ) : (
        <Popover.Root open={!!menu} onOpenChange={(open) => !open && dispatch({ type: "close" })}>
          <Popover.Anchor virtualRef={openerRef as React.RefObject<HTMLButtonElement>} />
          <Popover.Portal>
            <Popover.Content
              aria-label={title}
              align="start"
              sideOffset={8}
              collisionPadding={12}
              onOpenAutoFocus={(event) => event.preventDefault()}
              onCloseAutoFocus={focusOpener}
              onInteractOutside={(event) => {
                // The row's own buttons move or close the box themselves.
                const button = (event.target as Element).closest("[data-filter-trigger]");
                if (button && barRef.current?.contains(button)) event.preventDefault();
                else keepFocus.current = true;
              }}
              // A fixed height, so changing level never makes the box jump; the list scrolls inside it.
              style={{ height: `min(${BOX_HEIGHT}px, var(--radix-popover-content-available-height))` }}
              className="z-50 flex w-[320px] flex-col overflow-hidden rounded-2xl border border-[#eceae6] bg-white text-[#1c1b19] shadow-xl outline-none"
            >
              {panel}
            </Popover.Content>
          </Popover.Portal>
        </Popover.Root>
      )}
    </div>
  );
}

/** Both levels. The header says where you are and stays put; the list under it scrolls. */
function Panel({
  menu,
  dispatch,
  filters,
  onChange,
  sheet,
  resultCount,
}: {
  menu: NonNullable<MenuState>;
  dispatch: Dispatch<MenuAction>;
  filters: Filters;
  onChange: (update: (current: Filters) => Filters) => void;
  sheet: boolean;
  resultCount: number | null;
}) {
  const { opener, group, last } = menu;
  const listRef = useRef<HTMLUListElement>(null);

  // Focus follows the level: the chosen option going in, the group just left coming back.
  useEffect(() => {
    const target = listRef.current?.querySelector<HTMLElement>("[data-focus]") ?? listRef.current?.querySelector<HTMLElement>("button");
    target?.focus({ preventScroll: true });
    // Scroll the list itself: scrollIntoView would move the page too.
    const list = listRef.current;
    if (list && target) list.scrollTop = Math.max(0, target.offsetTop + target.offsetHeight - list.clientHeight);
  }, [opener, group]);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "ArrowLeft" && group) {
      event.preventDefault();
      dispatch({ type: "back" });
      return;
    }
    const buttons = [...(listRef.current?.querySelectorAll<HTMLButtonElement>("button") ?? [])];
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (event.key === "ArrowRight" && !group && at >= 0) {
      event.preventDefault();
      buttons[at].click();
      return;
    }
    const step = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
    if (!step || !buttons.length) return;
    event.preventDefault();
    buttons[at < 0 ? 0 : (at + step + buttons.length) % buttons.length].focus();
  };

  const row = cn(
    "flex w-full items-center justify-between gap-3 rounded-lg px-3 text-left outline-none hover:bg-[#f7f6f3] focus-visible:ring-2 focus-visible:ring-[#48020c] focus-visible:ring-inset",
    sheet ? "min-h-[52px] text-[16px]" : "min-h-11 text-[14px]",
  );
  const headerButton = cn(
    "flex items-center justify-center rounded-lg outline-none hover:bg-white/15 focus-visible:ring-2 focus-visible:ring-white",
    sheet ? "h-11 min-w-11" : "h-9 min-w-9",
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col" onKeyDown={onKeyDown}>
      <div className={cn("flex shrink-0 items-center gap-1 bg-[#48020c] px-2 text-white", sheet ? "h-14" : "h-12")}>
        <nav aria-label="篩選層級" className="mr-auto flex min-w-0 items-center text-[15px]">
          {group ? (
            <>
              <button
                type="button"
                onClick={() => dispatch({ type: "back" })}
                aria-label="返回篩選"
                className={cn(headerButton, "pr-2 pl-1")}
              >
                <ChevronLeft className="size-4" />
                <span className="text-white/75">篩選</span>
              </button>
              <ChevronRight className="size-3.5 shrink-0 text-white/50" aria-hidden />
              <span aria-current="location" className="truncate px-2 font-semibold">
                {groupLabel(group, filters.deal)}
              </span>
              {isMulti(group) && <span className="shrink-0 text-[12px] text-white/75">可多選</span>}
            </>
          ) : (
            <span aria-current="location" className="px-2 font-semibold">
              篩選
            </span>
          )}
        </nav>
        <button type="button" aria-label="關閉篩選" onClick={() => dispatch({ type: "close" })} className={headerButton}>
          <X className="size-4" />
        </button>
      </div>

      <ul
        // A new list per level: it slides in from the side you moved towards and starts at the top.
        key={group ?? "groups"}
        ref={listRef}
        aria-label={group ? groupLabel(group, filters.deal) : "篩選項目"}
        className={cn(
          "animate-in fade-in-0 relative min-h-0 flex-1 overflow-y-auto overscroll-contain p-1.5 duration-150 motion-reduce:animate-none",
          group ? "slide-in-from-right-4" : last && "slide-in-from-left-4",
        )}
      >
        {group
          ? groupOptions(filters, group).map((option, index, options) => (
              <li key={option.label}>
                <button
                  type="button"
                  aria-pressed={option.on}
                  data-focus={option.on && options.findIndex((item) => item.on) === index ? true : undefined}
                  onClick={() => {
                    onChange(option.apply);
                    dispatch({ type: "chose" });
                  }}
                  className={cn(row, option.on && "bg-[#f8eee9] font-medium text-[#48020c] hover:bg-[#f8eee9]")}
                >
                  {option.label}
                  {isMulti(group) ? (
                    <span
                      aria-hidden
                      className={cn(
                        "grid size-5 shrink-0 place-items-center rounded-[6px] border",
                        option.on ? "border-[#48020c] bg-[#48020c] text-white" : "border-[#c9c6c0]",
                      )}
                    >
                      {option.on && <Check className="size-3.5" />}
                    </span>
                  ) : (
                    option.on && <Check className="size-4 shrink-0" aria-hidden />
                  )}
                </button>
              </li>
            ))
          : GROUPS.map((item) => (
              <li key={item}>
                <button
                  type="button"
                  data-focus={item === last ? true : undefined}
                  onClick={() => dispatch({ type: "enter", group: item })}
                  className={row}
                >
                  <span className="shrink-0">{groupLabel(item, filters.deal)}</span>
                  <span className="flex min-w-0 items-center gap-1">
                    <span className={cn("truncate", isSet(filters, item) ? "font-medium text-[#48020c]" : "text-[#70757a]")}>
                      {choiceLabel(filters, item)}
                    </span>
                    <ChevronRight className="size-4 shrink-0 text-[#9a958c]" aria-hidden />
                  </span>
                </button>
              </li>
            ))}
      </ul>

      {/* The sheet hides the listings, so it says how many there are and offers the way back to them. */}
      {sheet && (
        <div className="shrink-0 border-t border-[#eceae6] p-3">
          <button
            type="button"
            onClick={() => dispatch({ type: "close" })}
            className="h-12 w-full rounded-full bg-[#48020c] text-[16px] font-medium text-white"
          >
            {resultCount === null ? "完成" : `查看 ${resultCount} 個結果`}
          </button>
        </div>
      )}
    </div>
  );
}
