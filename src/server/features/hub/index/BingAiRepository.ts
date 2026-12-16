import { and, asc, desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { runBatch } from "@/db/runBatch";
import {
  hubBingAiDaily,
  hubBingAiImports,
  hubBingAiPages,
  hubBingAiQueries,
} from "@/db/schema";
import { chunkForInsert } from "../hubDb";
import type { BingAiParsed } from "./bingAiCsv";

// Seenly growth hub, Index (fork feature, see FORK-CHANGES.md): Bing AI
// Performance CSV imports and their rows. Scoped by project_id; callers
// authorize it.

const imports = hubBingAiImports;

export type BingAiImportRow = typeof hubBingAiImports.$inferSelect;

async function insertImport(input: {
  id: string;
  projectId: string;
  fileName: string;
  importedAt: string;
  parsed: BingAiParsed;
}): Promise<void> {
  const { id: importId, projectId, parsed } = input;
  await runBatch((tx) => [
    tx.insert(imports).values({
      id: importId,
      projectId,
      kind: parsed.kind,
      fileName: input.fileName,
      periodStart: parsed.periodStart,
      periodEnd: parsed.periodEnd,
      rowCount: parsed.rows.length,
      importedAt: input.importedAt,
    }),
    ...(parsed.kind === "pages"
      ? chunkForInsert(parsed.rows, 3).map((chunk) =>
          tx
            .insert(hubBingAiPages)
            .values(chunk.map((row) => ({ importId, ...row }))),
        )
      : []),
    ...(parsed.kind === "queries"
      ? chunkForInsert(parsed.rows, 5).map((chunk) =>
          tx
            .insert(hubBingAiQueries)
            .values(chunk.map((row) => ({ importId, ...row }))),
        )
      : []),
    // A later export of the same day replaces it.
    ...(parsed.kind === "timeseries"
      ? chunkForInsert(parsed.rows, 5).map((chunk) =>
          tx
            .insert(hubBingAiDaily)
            .values(chunk.map((row) => ({ projectId, importId, ...row })))
            .onConflictDoUpdate({
              target: [hubBingAiDaily.projectId, hubBingAiDaily.date],
              set: {
                citations: sql`excluded.citations`,
                citedPages: sql`excluded.cited_pages`,
                importId: sql`excluded.import_id`,
              },
            }),
        )
      : []),
  ]);
}

async function listImports(projectId: string): Promise<BingAiImportRow[]> {
  return db
    .select()
    .from(imports)
    .where(eq(imports.projectId, projectId))
    .orderBy(desc(imports.importedAt));
}

/** Deletes the import and its rows; false when it is not this project's. */
async function deleteImport(
  projectId: string,
  importId: string,
): Promise<boolean> {
  const [found] = await db
    .select({ id: imports.id })
    .from(imports)
    .where(and(eq(imports.id, importId), eq(imports.projectId, projectId)))
    .limit(1);
  if (!found) return false;
  await runBatch((tx) => [
    tx.delete(hubBingAiPages).where(eq(hubBingAiPages.importId, importId)),
    tx.delete(hubBingAiQueries).where(eq(hubBingAiQueries.importId, importId)),
    tx
      .delete(hubBingAiDaily)
      .where(
        and(
          eq(hubBingAiDaily.projectId, projectId),
          eq(hubBingAiDaily.importId, importId),
        ),
      ),
    tx.delete(imports).where(eq(imports.id, importId)),
  ]);
  return true;
}

async function listPages(importId: string) {
  return db
    .select({ path: hubBingAiPages.path, citations: hubBingAiPages.citations })
    .from(hubBingAiPages)
    .where(eq(hubBingAiPages.importId, importId))
    .orderBy(desc(hubBingAiPages.citations));
}

async function listQueries(importId: string, limit: number) {
  return db
    .select({
      query: hubBingAiQueries.query,
      citations: hubBingAiQueries.citations,
      intent: hubBingAiQueries.intent,
      topic: hubBingAiQueries.topic,
    })
    .from(hubBingAiQueries)
    .where(eq(hubBingAiQueries.importId, importId))
    .orderBy(desc(hubBingAiQueries.citations))
    .limit(limit);
}

async function listDaily(projectId: string) {
  return db
    .select({
      date: hubBingAiDaily.date,
      citations: hubBingAiDaily.citations,
      citedPages: hubBingAiDaily.citedPages,
    })
    .from(hubBingAiDaily)
    .where(eq(hubBingAiDaily.projectId, projectId))
    .orderBy(asc(hubBingAiDaily.date));
}

export const BingAiRepository = {
  insertImport,
  listImports,
  deleteImport,
  listPages,
  listQueries,
  listDaily,
} as const;
