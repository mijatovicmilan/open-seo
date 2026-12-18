// Seenly growth hub, charts (fork feature, see FORK-CHANGES.md): a top-N
// list. Each row has a soft bar behind it in proportion to the biggest
// value, the value on the right in tabular numbers, and its share of the
// total. A click can filter the page by the row. "View all"
// opens the whole list with a search.
import { type ReactNode, useState } from "react";
import { sort } from "remeda";
import { cssVars, GlassDialog } from "@/client/components/optic";
import { Ghost } from "@/client/features/dashboard/parts";
import { fmtCount, fmtShare } from "./format";

export type RankRow = {
  key: string;
  label: string;
  /** A 16px flag, favicon or icon before the label. */
  icon?: ReactNode;
  value: number;
  /** Quiet extra after the label: a delta, a rate. */
  sub?: ReactNode;
};

export type RankListProps = {
  rows: RankRow[];
  /** Default fmtCount. */
  format?: (value: number) => string;
  /** Column heads: what the rows are and what the number counts. */
  labelHead?: string;
  valueHead?: string;
  /** Rows shown before "View all" (8). */
  limit?: number;
  /** Click-to-filter: the row's key. Rows become buttons. */
  onSelect?: (key: string) => void;
  /** The row currently filtered on, marked selected. */
  selectedKey?: string | null;
  /** The "View all" dialog's title. */
  title?: string;
  /** Shown when there are no rows. */
  empty?: ReactNode;
  loading?: boolean;
};

function Rows({
  rows,
  max,
  total,
  format,
  onSelect,
  selectedKey,
}: {
  rows: RankRow[];
  max: number;
  total: number;
  format: (value: number) => string;
  onSelect?: (key: string) => void;
  selectedKey?: string | null;
}) {
  return (
    <ul className="o-viz-rank-rows">
      {rows.map((row) => {
        const inner = (
          <>
            <span
              className="o-viz-rank-bar"
              style={cssVars({
                "--w": `${max > 0 ? (row.value / max) * 100 : 0}%`,
              })}
              aria-hidden
            />
            <span className="o-viz-rank-label">
              {row.icon ? (
                <span className="o-viz-rank-icon">{row.icon}</span>
              ) : null}
              <span title={row.label}>{row.label}</span>
            </span>
            <span className="o-viz-rank-sub">{row.sub}</span>
            <span
              className="o-viz-rank-share"
              title="Share of the listed total"
            >
              {fmtShare(row.value, total)}
            </span>
            <span className="o-viz-rank-value">{format(row.value)}</span>
          </>
        );
        return (
          <li key={row.key}>
            {onSelect ? (
              <button
                type="button"
                className="o-viz-rank-row"
                aria-pressed={selectedKey === row.key}
                onClick={() => onSelect(row.key)}
              >
                {inner}
              </button>
            ) : (
              <div className="o-viz-rank-row">{inner}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function Head({
  labelHead,
  valueHead,
}: {
  labelHead?: string;
  valueHead?: string;
}) {
  if (!labelHead && !valueHead) return null;
  return (
    <div className="o-viz-rank-head" aria-hidden>
      <span>{labelHead}</span>
      <span>Share</span>
      <span>{valueHead}</span>
    </div>
  );
}

/** The list; see RankListProps. Sorted by value, biggest first. */
export function RankList({
  rows,
  format = fmtCount,
  labelHead,
  valueHead,
  limit = 8,
  onSelect,
  selectedKey,
  title = "All rows",
  empty = "Nothing in this period.",
  loading = false,
}: RankListProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  if (loading) {
    return (
      <div className="o-viz-rank" aria-busy>
        <Head labelHead={labelHead} valueHead={valueHead} />
        <ul className="o-viz-rank-rows">
          {[72, 58, 44, 34, 26].map((width) => (
            <li key={width} className="o-viz-rank-row">
              <Ghost width={`${width}%`} />
            </li>
          ))}
        </ul>
      </div>
    );
  }
  if (rows.length === 0) return <p className="o-viz-rank-empty">{empty}</p>;
  const sorted = sort(
    rows,
    (a, b) => b.value - a.value || a.label.localeCompare(b.label),
  );
  const max = sorted[0]?.value ?? 0;
  const total = sorted.reduce((sum, row) => sum + row.value, 0);
  const shared = { max, total, format, onSelect, selectedKey };
  const needle = query.trim().toLowerCase();
  const found = needle
    ? sorted.filter((row) => row.label.toLowerCase().includes(needle))
    : sorted;
  return (
    <div className="o-viz-rank">
      <Head labelHead={labelHead} valueHead={valueHead} />
      <Rows rows={sorted.slice(0, limit)} {...shared} />
      {sorted.length > limit ? (
        <button
          type="button"
          className="o-btn o-btn-quiet o-sm o-viz-rank-more"
          onClick={() => setOpen(true)}
        >
          View all {sorted.length}
        </button>
      ) : null}
      {open ? (
        <GlassDialog
          title={title}
          onClose={() => setOpen(false)}
          closeButton
          size="md"
        >
          <div className="o-viz-all">
            <input
              className="o-input"
              type="search"
              placeholder="Search"
              aria-label="Search the list"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              autoFocus
            />
            <div className="o-viz-all-list">
              <Head labelHead={labelHead} valueHead={valueHead} />
              {found.length > 0 ? (
                <Rows
                  rows={found}
                  {...shared}
                  onSelect={
                    onSelect
                      ? (key) => {
                          onSelect(key);
                          setOpen(false);
                        }
                      : undefined
                  }
                />
              ) : (
                <p className="o-viz-rank-empty">
                  No match for “{query.trim()}”.
                </p>
              )}
            </div>
          </div>
        </GlassDialog>
      ) : null}
    </div>
  );
}
