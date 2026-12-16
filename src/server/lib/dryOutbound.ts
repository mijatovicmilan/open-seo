import { getOptionalEnvValue } from "@/server/lib/runtime-env";

// Fork addition (FORK-CHANGES.md): HUB_DRY_OUTBOUND=1 turns actions that
// write to other services (IndexNow submissions, Bing URL submissions) into
// a log line, so a development copy never notifies search engines.

export async function isDryOutbound(): Promise<boolean> {
  const value = (await getOptionalEnvValue("HUB_DRY_OUTBOUND"))?.trim();
  return value === "1" || value === "true";
}

/** Logs what would have been sent. */
export function logDryOutbound(action: string, detail: unknown): void {
  console.log(`[dry-outbound] ${action} not sent`, detail);
}
