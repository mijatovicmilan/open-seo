// Fork addition (FORK-CHANGES.md): the Cmd+K search. What can be found
// and how a query ranks it. No React here.
import type { ComponentType } from "react";
import { sort } from "remeda";

export const SEARCH_KINDS = [
  "screen",
  "page",
  "insight",
  "source",
  "report",
  "project",
] as const;
export type SearchKind = (typeof SEARCH_KINDS)[number];

export const KIND_LABEL: Record<SearchKind, string> = {
  screen: "Screens",
  page: "Site pages",
  insight: "Inbox",
  source: "Sources",
  report: "Reports",
  project: "Projects",
};

export type SearchItem = {
  /** Stable across visits: recent searches are kept by it. */
  id: string;
  kind: SearchKind;
  title: string;
  /** Where it lives, shown after the title ("Seenly", "Discovery"). */
  context?: string;
  /** A short value on the right: a date, a state, a count. */
  meta?: string;
  /** Words it is also found by, never shown. */
  keywords?: string;
  href: string;
  icon: ComponentType<{ className?: string }>;
  /** A colored dot in place of the icon (an insight's severity). */
  dot?: string;
};

const words = (text: string) => text.toLowerCase().split(/\s+/).filter(Boolean);

/** How well the title answers the query; lower is better, null is no match.
 *  Every word must appear somewhere; a title that starts with the query
 *  beats one with a word starting with it, which beats one containing it. */
function score(item: SearchItem, query: string): number | null {
  const title = item.title.toLowerCase();
  const all =
    `${title} ${item.context ?? ""} ${item.keywords ?? ""}`.toLowerCase();
  if (!words(query).every((word) => all.includes(word))) return null;
  if (title.startsWith(query)) return 0;
  if (title.split(/[\s/\-–·]+/).some((part) => part.startsWith(query)))
    return 1;
  if (title.includes(query)) return 2;
  return 3;
}

/** Items that match the query, best first; kinds keep their order on a
 *  tie, so a screen named like a page comes first. */
export function rankItems(items: readonly SearchItem[], rawQuery: string) {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return [...items];
  const matches = items.flatMap((item, index) => {
    const value = score(item, query);
    return value === null ? [] : [{ item, index, score: value }];
  });
  return sort(matches, (a, b) => a.score - b.score || a.index - b.index).map(
    (row) => row.item,
  );
}
