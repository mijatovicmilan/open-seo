import { z } from "zod";

// Seenly growth hub, Index (fork feature, see FORK-CHANGES.md): the Index
// screen's requests.

export const hubIndexProjectSchema = z.object({ projectId: z.string().min(1) });

export const hubIndexRecheckSchema = z.object({
  projectId: z.string().min(1),
  path: z.string().min(1).max(2_000),
});

// Bing's exports are a few hundred KB; 5 MB leaves room for big sites.
export const hubBingAiUploadSchema = z.object({
  projectId: z.string().min(1),
  fileName: z.string().min(1).max(255),
  text: z.string().min(1).max(5_000_000),
});

export const hubBingAiImportSchema = z.object({
  projectId: z.string().min(1),
  importId: z.string().min(1).max(64),
});
