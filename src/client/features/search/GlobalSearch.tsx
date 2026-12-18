// Fork addition (FORK-CHANGES.md): quick search (Cmd+K or Ctrl+K).
// Finds the project's screens, site pages, inbox,
// sources, reports and other projects, and remembers what was opened.
import { z } from "zod";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ClockCounterClockwiseIcon,
  MagnifyingGlassIcon,
  XIcon,
} from "@phosphor-icons/react";
import { cn } from "cn";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@/client/components/ui/dialog";
import {
  KIND_LABEL,
  rankItems,
  SEARCH_KINDS,
  type SearchItem,
  type SearchKind,
} from "./searchItems";
import { useSearchItems } from "./useSearchItems";

type Filter = "all" | SearchKind;
const FILTERS: Filter[] = ["all", ...SEARCH_KINDS];
/** Rows per group while every kind shows; one kind shows this many. */
const PER_GROUP = 6;
const PER_KIND = 60;
const RECENT_MAX = 5;

const recentItems = z.array(
  z.object({
    id: z.string(),
    kind: z.enum(SEARCH_KINDS),
    title: z.string(),
    context: z.string().optional(),
    href: z
      .string()
      .startsWith("/")
      .refine((href) => !href.startsWith("//")),
  }),
);
type Recent = z.infer<typeof recentItems>[number];
const recentKey = (projectId: string) => `seenly-search-recent:${projectId}`;

function readRecent(projectId: string): Recent[] {
  try {
    return recentItems.parse(
      JSON.parse(localStorage.getItem(recentKey(projectId)) ?? "[]"),
    );
  } catch {
    return [];
  }
}

function remember(projectId: string, item: SearchItem) {
  const { id, kind, title, context, href } = item;
  const next = [
    { id, kind, title, context, href },
    ...readRecent(projectId).filter((row) => row.id !== id),
  ].slice(0, RECENT_MAX);
  try {
    localStorage.setItem(recentKey(projectId), JSON.stringify(next));
  } catch {
    // Storage off: nothing is remembered.
  }
}

type Group = { label: string; items: SearchItem[] };

function buildGroups(
  items: SearchItem[],
  recent: Recent[],
  query: string,
  filter: Filter,
): Group[] {
  const ranked = rankItems(
    filter === "all" ? items : items.filter((item) => item.kind === filter),
    query,
  );
  if (filter !== "all") {
    return [{ label: KIND_LABEL[filter], items: ranked.slice(0, PER_KIND) }];
  }
  if (!query.trim()) {
    // At rest: what was opened lately, then the hub's screens and the inbox.
    const byId = new Map(items.map((item) => [item.id, item]));
    const lately = recent
      .map((row) => byId.get(row.id))
      .filter((item): item is SearchItem => Boolean(item));
    return [
      { label: "Recent", items: lately },
      {
        label: "Jump to",
        items: ranked.filter(
          (item) =>
            item.kind === "screen" &&
            (item.context === "Seenly" || item.context === "Overview"),
        ),
      },
      {
        label: "Inbox",
        items: ranked.filter((item) => item.kind === "insight").slice(0, 4),
      },
    ];
  }
  return SEARCH_KINDS.map((kind) => ({
    label: KIND_LABEL[kind],
    items: ranked.filter((item) => item.kind === kind).slice(0, PER_GROUP),
  }));
}

export function SearchTrigger({ onSearch }: { onSearch?: () => void }) {
  return (
    <button
      type="button"
      className="o-quick-search hidden md:flex"
      aria-haspopup="dialog"
      aria-keyshortcuts="Meta+k Control+k"
      onClick={onSearch}
      disabled={!onSearch}
    >
      <MagnifyingGlassIcon aria-hidden />
      Quick search
      <kbd className="o-kbd" aria-hidden>
        {/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘ K" : "Ctrl K"}
      </kbd>
    </button>
  );
}

export function GlobalSearch({
  projectId,
  open,
  setOpen,
}: {
  projectId: string;
  open: boolean;
  setOpen: React.Dispatch<React.SetStateAction<boolean>>;
}) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "k") return;
      if (!(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey)
        return;
      event.preventDefault();
      setOpen((current) => !current);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setOpen]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent
        showCloseButton={false}
        className="o-search-palette"
        aria-describedby={undefined}
      >
        {open ? (
          <SearchBody projectId={projectId} onClose={() => setOpen(false)} />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function SearchBody({
  projectId,
  onClose,
}: {
  projectId: string;
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const { items, loading } = useSearchItems(projectId, true);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [active, setActive] = useState(0);
  const [recent] = useState(() => readRecent(projectId));
  const listRef = useRef<HTMLDivElement>(null);

  const groups = useMemo(
    () =>
      buildGroups(items, recent, query, filter).filter(
        (group) => group.items.length > 0,
      ),
    [items, recent, query, filter],
  );
  const flat = groups.flatMap((group) => group.items);
  const current = Math.min(active, Math.max(flat.length - 1, 0));

  useEffect(() => setActive(0), [query, filter]);
  useEffect(() => {
    listRef.current
      ?.querySelector(`[data-index="${current}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [current]);

  function choose(item: SearchItem | undefined, newTab: boolean) {
    if (!item) return;
    remember(projectId, item);
    if (newTab) {
      window.open(item.href, "_blank", "noopener");
      return;
    }
    onClose();
    void navigate({ href: item.href });
  }

  function onKeyDown(event: React.KeyboardEvent) {
    if (event.target instanceof HTMLButtonElement) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      if (flat.length) setActive((current + step + flat.length) % flat.length);
    } else if (event.key === "Enter") {
      event.preventDefault();
      choose(flat[current], event.metaKey || event.ctrlKey);
    } else if (event.key === "Tab") {
      event.preventDefault();
      const at = FILTERS.indexOf(filter);
      const step = event.shiftKey ? -1 : 1;
      setFilter(FILTERS[(at + step + FILTERS.length) % FILTERS.length]);
    }
  }

  let index = -1;
  return (
    <div className="o-sp" onKeyDown={onKeyDown}>
      <DialogTitle className="sr-only">Search</DialogTitle>
      <div className="o-sp-field">
        <MagnifyingGlassIcon aria-hidden className="o-sp-glass" />
        <input
          autoFocus
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search screens, pages, inbox, sources, reports…"
          aria-label="Search"
          aria-controls="o-sp-list"
          aria-activedescendant={flat.length ? `o-sp-${current}` : undefined}
          role="combobox"
          aria-expanded
          spellCheck={false}
          autoComplete="off"
        />
        <button
          type="button"
          className="o-btn o-btn-quiet o-icon-btn"
          aria-label="Close search"
          onClick={onClose}
        >
          <XIcon aria-hidden />
        </button>
      </div>

      <div className="o-sp-filters" role="tablist" aria-label="Show">
        {FILTERS.map((option) => (
          <button
            key={option}
            type="button"
            role="tab"
            aria-selected={filter === option}
            tabIndex={-1}
            className="o-sp-filter"
            onClick={() => setFilter(option)}
          >
            {option === "all" ? "All" : KIND_LABEL[option]}
          </button>
        ))}
      </div>

      <div className="o-sp-list" id="o-sp-list" role="listbox" ref={listRef}>
        {groups.map((group) => (
          <div key={group.label} role="group" aria-label={group.label}>
            <div className="o-sp-group">
              {group.label === "Recent" ? (
                <ClockCounterClockwiseIcon aria-hidden />
              ) : null}
              {group.label}
            </div>
            {group.items.map((item) => {
              index += 1;
              const at = index;
              const Icon = item.icon;
              return (
                <div
                  key={`${group.label}:${item.id}`}
                  id={`o-sp-${at}`}
                  data-index={at}
                  role="option"
                  aria-selected={at === current}
                  className={cn("o-sp-row", at === current && "is-active")}
                  onMouseMove={() => at !== current && setActive(at)}
                  onClick={(event) =>
                    choose(item, event.metaKey || event.ctrlKey)
                  }
                >
                  {item.dot ? (
                    <span
                      className="o-sp-dot"
                      style={{ background: item.dot }}
                      aria-hidden
                    />
                  ) : (
                    <Icon className="o-sp-icon" />
                  )}
                  <span className="o-sp-title">{item.title}</span>
                  {item.context ? (
                    <span className="o-sp-context">– {item.context}</span>
                  ) : null}
                  {item.meta ? (
                    <span className="o-sp-meta">{item.meta}</span>
                  ) : null}
                </div>
              );
            })}
          </div>
        ))}
        {flat.length === 0 ? (
          <p className="o-sp-empty">
            {loading ? "Loading…" : `Nothing matches “${query.trim()}”.`}
          </p>
        ) : null}
      </div>

      <footer className="o-sp-foot">
        <span>
          <kbd className="o-kbd">↑↓</kbd> Move
        </span>
        <span>
          <kbd className="o-kbd">↵</kbd> Open
        </span>
        <span>
          <kbd className="o-kbd">⌘↵</kbd> New tab
        </span>
        <span>
          <kbd className="o-kbd">tab</kbd> Filter
        </span>
        {loading ? <span className="o-sp-loading">Loading lists…</span> : null}
      </footer>
    </div>
  );
}
