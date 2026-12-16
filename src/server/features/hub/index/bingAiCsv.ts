import { firstBy, sort } from "remeda";
import { normalizePath } from "@/shared/hubPath";

// Seenly growth hub, Index (fork feature, see FORK-CHANGES.md): reads Bing
// Webmaster Tools' AI Performance CSV exports. Bing publishes no schema for
// them, so the header row is found by name (any case, any of the names Bing
// has used) and the kind of export follows from the columns: a query column
// means the grounding-queries export, a page column the cited-pages export,
// a date column the time series.

export type BingAiParsed =
  | {
      kind: "pages";
      rows: { path: string; citations: number }[];
      periodStart: string | null;
      periodEnd: string | null;
    }
  | {
      kind: "queries";
      rows: {
        query: string;
        citations: number;
        intent: string | null;
        topic: string | null;
      }[];
      periodStart: string | null;
      periodEnd: string | null;
    }
  | {
      kind: "timeseries";
      rows: { date: string; citations: number; citedPages: number | null }[];
      periodStart: string | null;
      periodEnd: string | null;
    };

export class BingAiCsvError extends Error {}

const NAMES = {
  page: ["page", "url", "page url", "cited page", "cited url", "pages"],
  query: ["grounding query", "grounding queries", "query", "queries"],
  date: ["date", "day"],
  citations: ["citations", "total citations", "citation count", "cited"],
  citedPages: [
    "cited pages",
    "average cited pages",
    "avg. cited pages",
    "avg cited pages",
  ],
  intent: ["intent", "query intent"],
  topic: ["topic", "query topic"],
} as const;

/** RFC 4180 fields: quotes, doubled quotes, separators and line breaks
 *  inside quotes. */
function parseRows(text: string, separator: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (char === '"') {
        quoted = false;
      } else {
        field += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === separator) {
      row.push(field);
      field = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += char;
    }
  }
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

function headerName(cell: string): string {
  return cell
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/\s*\(.*\)$/, "");
}

function columnOf(header: string[], names: readonly string[]): number {
  return header.findIndex((cell) => names.includes(headerName(cell)));
}

/** "1,234", "1 234" or "12.0" as a whole number; null when not a number. */
function count(value: string | undefined): number | null {
  const cleaned = (value ?? "").replace(/[\s,]/g, "");
  if (cleaned === "") return null;
  const number = Number(cleaned);
  return Number.isFinite(number) ? number : null;
}

const MONTHS = [
  "jan",
  "feb",
  "mar",
  "apr",
  "may",
  "jun",
  "jul",
  "aug",
  "sep",
  "oct",
  "nov",
  "dec",
];

/** "2026-06-01", "6/1/2026" (Bing's US format) or "Jun 1, 2026". */
const pad = (n: number) => String(n).padStart(2, "0");

function csvDate(value: string): string | null {
  const text = value.trim();
  let match = /^(\d{4})-(\d{2})-(\d{2})/.exec(text);
  if (match) return `${match[1]}-${match[2]}-${match[3]}`;
  match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(text);
  if (match) return `${match[3]}-${pad(+match[1])}-${pad(+match[2])}`;
  match = /^([a-z]{3})[a-z]*\.? (\d{1,2}),? (\d{4})/i.exec(text);
  const month = match ? MONTHS.indexOf(match[1].toLowerCase()) : -1;
  if (match && month >= 0)
    return `${match[3]}-${pad(month + 1)}-${pad(+match[2])}`;
  return null;
}

function separatorOf(text: string): string {
  const firstLines = text.split(/\r?\n/, 10).join("\n");
  return firstBy(
    [",", ";", "\t"],
    [(sep) => firstLines.split(sep).length, "desc"],
  );
}

/** Every date in lines above the header ("Date range: 6/1/2026 - 6/30/2026")
 *  or in the file name, oldest and newest. */
function periodOf(texts: string[]): {
  start: string | null;
  end: string | null;
} {
  const dates = texts
    .flatMap(
      (line) =>
        line.match(
          /\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{4}|[A-Za-z]{3,9}\.? \d{1,2},? \d{4}/g,
        ) ?? [],
    )
    .map(csvDate)
    .filter((date): date is string => date !== null);
  const sorted = sort(dates, (a, b) => a.localeCompare(b));
  return { start: sorted[0] ?? null, end: sorted.at(-1) ?? null };
}

export function parseBingAiCsv(text: string, fileName: string): BingAiParsed {
  const body = text.replace(/^\uFEFF/, "");
  const rows = parseRows(body, separatorOf(body));
  const headerIndex = rows.findIndex(
    (row) =>
      columnOf(row, NAMES.citations) >= 0 &&
      (columnOf(row, NAMES.page) >= 0 ||
        columnOf(row, NAMES.query) >= 0 ||
        columnOf(row, NAMES.date) >= 0),
  );
  if (headerIndex < 0) {
    throw new BingAiCsvError(
      "This is not a Bing AI Performance export: no Citations column next to a page, query or date column.",
    );
  }
  const header = rows[headerIndex];
  const data = rows
    .slice(headerIndex + 1)
    .filter((row) => row.some((cell) => cell.trim() !== ""));
  const citations = columnOf(header, NAMES.citations);
  const preamble = periodOf([
    fileName,
    ...rows.slice(0, headerIndex).map((row) => row.join(" ")),
  ]);

  const query = columnOf(header, NAMES.query);
  if (query >= 0) {
    const intent = columnOf(header, NAMES.intent);
    const topic = columnOf(header, NAMES.topic);
    const byQuery = new Map<
      string,
      {
        query: string;
        citations: number;
        intent: string | null;
        topic: string | null;
      }
    >();
    for (const row of data) {
      const asked = row[query]?.trim();
      const n = count(row[citations]);
      if (!asked || n === null) continue;
      const known = byQuery.get(asked);
      byQuery.set(asked, {
        query: asked,
        citations: (known?.citations ?? 0) + n,
        intent: known?.intent ?? (row[intent]?.trim() || null),
        topic: known?.topic ?? (row[topic]?.trim() || null),
      });
    }
    return {
      kind: "queries",
      rows: [...byQuery.values()],
      periodStart: preamble.start,
      periodEnd: preamble.end,
    };
  }

  const page = columnOf(header, NAMES.page);
  if (page >= 0) {
    const byPath = new Map<string, number>();
    for (const row of data) {
      const path = normalizePath(row[page]);
      const n = count(row[citations]);
      if (path === null || n === null) continue;
      byPath.set(path, (byPath.get(path) ?? 0) + n);
    }
    return {
      kind: "pages",
      rows: [...byPath].map(([path, n]) => ({ path, citations: n })),
      periodStart: preamble.start,
      periodEnd: preamble.end,
    };
  }

  const date = columnOf(header, NAMES.date);
  const citedPages = columnOf(header, NAMES.citedPages);
  const byDate = new Map<
    string,
    { citations: number; citedPages: number | null }
  >();
  for (const row of data) {
    const day = csvDate(row[date] ?? "");
    const n = count(row[citations]);
    if (!day || n === null) continue;
    byDate.set(day, {
      citations: n,
      citedPages: citedPages >= 0 ? count(row[citedPages]) : null,
    });
  }
  const days = sort(
    [...byDate].map(([day, values]) => ({ date: day, ...values })),
    (a, b) => a.date.localeCompare(b.date),
  );
  return {
    kind: "timeseries",
    rows: days,
    periodStart: days[0]?.date ?? null,
    periodEnd: days.at(-1)?.date ?? null,
  };
}
