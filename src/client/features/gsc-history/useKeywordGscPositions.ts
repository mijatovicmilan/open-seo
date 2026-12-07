import { keepPreviousData, useQueries } from "@tanstack/react-query";
import { getKeywordGscPositions } from "@/serverFunctions/gscHistory";
import type { KeywordGscPosition } from "./KeywordGscPosition";

// Fork feature (FORK-CHANGES.md). Kept apart from KeywordGscPosition.tsx so
// the report widgets bundle never pulls in a server function.

/** The server takes at most this many keywords per call. */
const CHUNK = 500;

type Result = { data?: { rows: KeywordGscPosition[] } };

// Module-level, so useQueries keeps the same Map until a result changes.
function byKeyword(results: Result[]) {
  return new Map(
    results.flatMap((result) =>
      (result.data?.rows ?? []).map((row) => [row.keyword, row] as const),
    ),
  );
}

/**
 * Positions by keyword. Asked in chunks of 500, so a whole tracker (up to
 * 5,000 keywords) can be sorted by its Search Console position.
 */
export function useKeywordGscPositions(projectId: string, keywords: string[]) {
  const chunks: string[][] = [];
  for (let start = 0; start < keywords.length; start += CHUNK) {
    chunks.push(keywords.slice(start, start + CHUNK));
  }
  return useQueries({
    queries: chunks.map((chunk) => ({
      queryKey: ["keywordGscPositions", projectId, chunk],
      queryFn: () =>
        getKeywordGscPositions({ data: { projectId, keywords: chunk } }),
      staleTime: 10 * 60_000,
      placeholderData: keepPreviousData,
    })),
    combine: byKeyword,
  });
}
