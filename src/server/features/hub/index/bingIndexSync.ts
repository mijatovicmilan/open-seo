import { BingRepository } from "@/server/features/bing/repositories/BingRepository";
import {
  BING_ERROR,
  BingApiError,
  getBingUrlInfo,
} from "@/server/lib/bingClient";
import { decryptSecret } from "@/server/lib/secretBox";
import { HubSetupError } from "../types";
import {
  BingIndexRepository,
  type BingUrlInfoRow,
} from "./BingIndexRepository";

// Seenly growth hub, Index (fork feature, see FORK-CHANGES.md): asks Bing's
// GetUrlInfo about the site's pages once a day, the longest unchecked
// first, a bounded number per run so Bing's per-key throttle is never hit.
// A throttle answer stops the run and keeps what it read.

const PER_RUN = 100;
const CONCURRENCY = 2;

/** Why Bing stopped the run, in plain words (Bing's own messages are codes
 *  like "ThrottleHost"). */
function haltReason(error: BingApiError): string {
  switch (error.code) {
    case BING_ERROR.throttleUser:
    case BING_ERROR.throttleHost:
      return "Bing asked us to slow down; the rest are checked on the next run";
    case BING_ERROR.invalidApiKey:
      return "Bing rejected the API key: copy it again from Bing Webmaster Tools → Settings → API access";
    case BING_ERROR.notAuthorized:
      return "Bing says the API key's account can't read this site: verify the site with that account";
    case BING_ERROR.userBlocked:
      return "Bing has blocked the API key's account";
    default:
      return `Bing stopped the run: ${error.message}`;
  }
}

const isThrottle = (error: BingApiError) =>
  error.code === BING_ERROR.throttleUser ||
  error.code === BING_ERROR.throttleHost;

export async function syncBingIndex(input: {
  projectId: string;
  now: Date;
  pages?: number;
}) {
  const connection = await BingRepository.getConnection(input.projectId);
  if (!connection)
    throw new HubSetupError("Connect Bing Webmaster Tools first.");
  const apiKey = await decryptSecret(connection.credential.encryptedKey);
  const pages = await BingIndexRepository.listToCheck(
    input.projectId,
    input.pages ?? PER_RUN,
  );
  if (pages.length === 0) {
    return {
      rowsWritten: 0,
      message: "No pages known yet: the sitemap connector lists them first.",
    };
  }

  const checkedAt = input.now.toISOString();
  const rows: Omit<BingUrlInfoRow, "projectId">[] = [];
  // Set by a worker when Bing refuses the key or throttles it.
  const halt: { error: BingApiError | null } = { error: null };
  let failed = 0;
  let next = 0;
  const worker = async () => {
    while (!halt.error && next < pages.length) {
      const page = pages[next++];
      try {
        const info = await getBingUrlInfo(apiKey, connection.siteUrl, page.url);
        rows.push({ path: page.path, checkedAt, ...info });
      } catch (error) {
        if (!(error instanceof BingApiError)) throw error;
        const fatal: number[] = [
          BING_ERROR.invalidApiKey,
          BING_ERROR.throttleUser,
          BING_ERROR.throttleHost,
          BING_ERROR.userBlocked,
          BING_ERROR.notAuthorized,
        ];
        if (error.code !== null && fatal.includes(error.code))
          halt.error = error;
        else failed += 1;
      }
    }
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  if (rows.length > 0) await BingIndexRepository.upsert(input.projectId, rows);

  const stopped = halt.error;
  if (rows.length === 0 && stopped) {
    // A throttle is no setup problem: the next run picks up.
    if (isThrottle(stopped)) {
      return {
        rowsWritten: 0,
        message:
          "Bing asked us to slow down; the pages are checked on the next run.",
      };
    }
    throw new HubSetupError(`${haltReason(stopped)}.`);
  }
  const crawled = rows.filter((row) => row.lastCrawledAt).length;
  const parts = [`${rows.length} pages checked, ${crawled} crawled by Bing`];
  if (failed > 0) parts.push(`${failed} failed`);
  if (stopped) parts.push(haltReason(stopped));
  return { rowsWritten: rows.length, message: parts.join(", ") };
}
