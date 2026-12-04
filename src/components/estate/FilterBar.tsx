/**
 * The browse page's filter row and its one menu box (levels and options: lib/estate/filterMenu.ts).
 * A dropdown under the pressed button, or a bottom sheet on a small screen.
 */
import { useEffect, useReducer, useRef, useSyncExternalStore, type Dispatch, type KeyboardEvent } from "react";
import { Check, ChevronDown, ChevronRight, SlidersHorizontal, X } from "lucide-react";
import { Dialog, Popover } from "radix-ui";
import { Badge } from "@/components/ui/badge";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import { PopoverContent } from "@/components/ui/popover";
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
const BOX_HEIGHT = 266;
const BOX_ROOM = BOX_HEIGHT + 16;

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
    // Compact pills that size to their text, on the One Say theme. A phone keeps only the menu button.
    <div ref={barRef} className="theme-onesay flex flex-wrap items-center gap-1.5 pt-5 pb-3">
      <Button
        {...triggerProps("all")}
        variant="outline"
        onClick={(event) => press("all", event.currentTarget)}
        className="h-9 rounded-full border-primary/50 bg-card px-3 text-primary dark:border-primary/50 dark:bg-card hover:bg-accent hover:text-primary aria-expanded:bg-accent aria-expanded:text-primary sm:h-8"
      >
        <SlidersHorizontal data-icon="inline-start" />
        所有篩選條件
        {activeCount > 0 && <Badge className="h-4 min-w-4 px-1 text-[11px] sm:hidden">{activeCount}</Badge>}
      </Button>
      {GROUPS.map((group) => (
        <Button
          key={group}
          {...triggerProps(group)}
          variant="outline"
          onClick={(event) => press(group, event.currentTarget)}
          className={cn(
            // The site is light-only: keep shadcn's dark: outline styles from following the OS.
            "hidden h-8 max-w-48 rounded-full bg-card pr-2 pl-3 font-normal sm:inline-flex dark:border-border dark:bg-card dark:hover:bg-muted",
            isSet(filters, group) &&
              "border-primary/40 bg-accent font-medium dark:border-primary/40 dark:bg-accent dark:hover:bg-accent text-primary hover:bg-accent hover:text-primary aria-expanded:bg-accent aria-expanded:text-primary",
          )}
        >
          <span className="truncate">{pillLabel(filters, group)}</span>
          <ChevronDown data-icon="inline-end" className="text-muted-foreground" />
        </Button>
      ))}
      {activeCount > 0 && (
        <Button
          variant="ghost"
          className="ml-auto h-9 rounded-full px-2.5 text-muted-foreground sm:h-8"
          onClick={() => onChange((current) => ({ ...EMPTY_FILTERS, deal: current.deal }))}
        >
          清除選項
          <X data-icon="inline-end" />
        </Button>
      )}

      {sheet ? (
        <Dialog.Root open={!!menu} onOpenChange={(open) => !open && dispatch({ type: "close" })}>
          <Dialog.Portal>
            <Dialog.Overlay className="data-[state=open]:animate-in data-[state=open]:fade-in-0 fixed inset-0 z-40 bg-black/40" />
            <Dialog.Content
              aria-describedby={undefined}
              onOpenAutoFocus={(event) => event.preventDefault()}
              onCloseAutoFocus={focusOpener}
              className="theme-onesay data-[state=open]:animate-in data-[state=open]:slide-in-from-bottom fixed inset-x-0 bottom-0 z-50 flex h-[min(420px,80dvh)] flex-col overflow-hidden border-t bg-popover pb-[env(safe-area-inset-bottom)] text-popover-foreground shadow-2xl duration-200 outline-none motion-reduce:animate-none"
            >
              <Dialog.Title className="sr-only">{title}</Dialog.Title>
              {panel}
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      ) : (
        <Popover.Root open={!!menu} onOpenChange={(open) => !open && dispatch({ type: "close" })}>
          <Popover.Anchor virtualRef={openerRef as React.RefObject<HTMLButtonElement>} />
          <PopoverContent
            aria-label={title}
            align="start"
            sideOffset={6}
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
            className="theme-onesay w-64 gap-0 overflow-hidden p-0"
          >
            {panel}
          </PopoverContent>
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

  // shadcn menu items: accent on hover and on keyboard focus. The sheet keeps 44px rows for thumbs.
  const row = cn(
    "flex w-full items-center justify-between gap-3 rounded-[2px] text-left outline-none select-none hover:bg-accent focus-visible:bg-accent",
    sheet ? "min-h-11 px-3 text-[15px]" : "h-8 px-2 text-sm",
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col" onKeyDown={onKeyDown}>
      {/* shadcn breadcrumb: 篩選 › 區域. The 篩選 crumb is the way back. */}
      <div className={cn("flex shrink-0 items-center gap-1 border-b", sheet ? "h-11 pr-1.5 pl-3" : "h-8 pr-1 pl-2")}>
        <Breadcrumb className="mr-auto min-w-0">
          <BreadcrumbList className={cn("flex-nowrap gap-1 sm:gap-1", sheet ? "text-sm" : "text-xs")}>
            {group ? (
              <>
                <BreadcrumbItem>
                  <BreadcrumbLink asChild>
                    <button type="button" onClick={() => dispatch({ type: "back" })} className="rounded-sm outline-none">
                      篩選
                    </button>
                  </BreadcrumbLink>
                </BreadcrumbItem>
                <BreadcrumbSeparator className="[&>svg]:size-3" />
                <BreadcrumbItem className="min-w-0">
                  <BreadcrumbPage className="truncate font-medium text-primary">{groupLabel(group, filters.deal)}</BreadcrumbPage>
                </BreadcrumbItem>
                {isMulti(group) && <li className="shrink-0 text-muted-foreground/80">· 可多選</li>}
              </>
            ) : (
              <BreadcrumbItem>
                <BreadcrumbPage className="font-medium text-primary">篩選</BreadcrumbPage>
              </BreadcrumbItem>
            )}
          </BreadcrumbList>
        </Breadcrumb>
        <Button
          variant="ghost"
          size={sheet ? "icon-sm" : "icon-xs"}
          aria-label="關閉篩選"
          onClick={() => dispatch({ type: "close" })}
          className="text-muted-foreground"
        >
          <X />
        </Button>
      </div>

      <ul
        // A new list per level: it slides in from the side you moved towards and starts at the top.
        key={group ?? "groups"}
        ref={listRef}
        aria-label={group ? groupLabel(group, filters.deal) : "篩選項目"}
        className={cn(
          "animate-in fade-in-0 relative min-h-0 flex-1 overflow-y-auto overscroll-contain p-1 duration-150 motion-reduce:animate-none",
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
                  className={cn(row, option.on && "font-medium text-primary")}
                >
                  {option.label}
                  {isMulti(group) ? (
                    <span
                      aria-hidden
                      // shadcn's checkbox look; a real <Checkbox> is a button and can't sit inside this one.
                      className={cn(
                        "grid size-4 shrink-0 place-items-center rounded-[4px] border shadow-xs",
                        option.on ? "border-primary bg-primary text-primary-foreground" : "border-input bg-background",
                      )}
                    >
                      {option.on && <Check className="size-3" strokeWidth={2.5} />}
                    </span>
                  ) : (
                    option.on && <Check className="size-4 shrink-0 text-primary" aria-hidden />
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
                    <span className={cn("truncate", isSet(filters, item) ? "font-medium text-primary" : "text-muted-foreground")}>
                      {choiceLabel(filters, item)}
                    </span>
                    <ChevronRight className="size-4 shrink-0 text-muted-foreground/70" aria-hidden />
                  </span>
                </button>
              </li>
            ))}
      </ul>

      {/* The sheet hides the listings, so it says how many there are and offers the way back to them. */}
      {sheet && (
        <div className="shrink-0 border-t p-3">
          <Button size="lg" onClick={() => dispatch({ type: "close" })} className="h-11 w-full rounded-full text-[15px] hover:bg-primary/90">
            {resultCount === null ? "完成" : `查看 ${resultCount} 個結果`}
          </Button>
        </div>
      )}
    </div>
  );
}
