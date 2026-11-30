import { z } from "zod";

// Fork addition (FORK-CHANGES.md): Bing Webmaster Tools connection.

export const bingProjectSchema = z.object({
  projectId: z.string().min(1),
});

const apiKeySchema = z
  .string()
  .trim()
  .min(16, "Paste the whole API key")
  .max(128)
  .regex(/^[A-Za-z0-9]+$/, "A Bing API key has only letters and digits");

const keyRefSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("new"), apiKey: apiKeySchema }),
  z.object({ kind: z.literal("existing"), id: z.string().min(1) }),
  z.object({ kind: z.literal("project") }),
]);

export const listBingSitesSchema = z.object({
  projectId: z.string().min(1),
  key: keyRefSchema,
});

export const connectBingSchema = z.object({
  projectId: z.string().min(1),
  key: keyRefSchema,
  siteUrl: z.string().trim().url().max(2000),
});

export const replaceBingKeySchema = z.object({
  projectId: z.string().min(1),
  apiKey: apiKeySchema,
});

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const rangeSchema = z.object({ start: isoDay, end: isoDay });

/** The period Search Insights shows, as Google's stored history resolved it. */
export const bingSearchSchema = z.object({
  projectId: z.string().min(1),
  current: rangeSchema,
  previous: rangeSchema.nullable(),
  chart: rangeSchema,
});
