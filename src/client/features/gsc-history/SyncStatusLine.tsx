import { Link } from "@tanstack/react-router";
import {
  WarningIcon as AlertTriangle,
  InfoIcon as Info,
  ArrowClockwiseIcon as RefreshCw,
} from "@phosphor-icons/react";
import { Btn, btnClass, JobMeter } from "@/client/components/optic";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/client/components/ui/tooltip";
import { formatDay } from "@/client/features/gsc-history/annotationStyles";
import type { HistoryStatus } from "@/client/features/gsc-history/types";
import type { SearchHistorySync } from "@/client/features/gsc-history/useSearchHistorySync";
import { formatCount } from "@/client/features/search-performance/SearchPerformanceColumns";

// In Pacific time, like Google's days and the chart's hours, so every time
// on the page is in one zone.
function formatWhen(iso: string | null): string {
  if (!iso) return "never";
  return `${new Date(iso).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "America/Los_Angeles",
  })} PT`;
}

/** The header's sync control: days stored, last sync, and the Sync button.
 *  While a backfill runs, its progress takes the button's place. The site
 *  and the oldest day are in the tooltip. */
export function SyncControl({
  status: loaded,
  sync,
}: {
  status: HistoryStatus;
  sync: SearchHistorySync;
}) {
  const status = sync.progress ?? loaded;
  const busy = sync.isSyncing || status.running;
  const details = [
    status.siteUrl,
    status.oldestDay ? `Stored since ${formatDay(status.oldestDay)}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
  const keepUsing = "You can keep using the page.";
  return (
    <>
      <span
        className="text-xs text-(--o-ink-2) tabular-nums"
        title={details || undefined}
      >
        {status.daysStored > 0
          ? `${formatCount(status.daysStored)} days · synced ${formatWhen(status.lastSuccessAt)}`
          : "No days stored yet"}
      </span>
      {busy && status.missingDays > 0 ? (
        <JobMeter
          label="Filling history"
          done={status.daysStored}
          total={status.daysStored + status.missingDays}
          unit="days"
          title={keepUsing}
        />
      ) : busy && status.segmentDaysMissing > 0 ? (
        <JobMeter
          label="Adding countries"
          done={Math.max(0, status.daysStored - status.segmentDaysMissing)}
          total={status.daysStored}
          unit="days"
          title={`Adding country and device data. ${keepUsing}`}
        />
      ) : (
        <Btn
          size="sm"
          pending={busy}
          icon={<RefreshCw aria-hidden />}
          onClick={sync.syncNow}
        >
          {busy ? "Syncing" : "Sync"}
        </Btn>
      )}
    </>
  );
}

/** What is left to sync, or what went wrong; nothing when all is well or
 *  while the header's meter shows a run. */
export function SyncNotices({
  projectId,
  status: loaded,
  sync,
}: {
  projectId: string;
  status: HistoryStatus;
  sync: SearchHistorySync;
}) {
  const status = sync.progress ?? loaded;
  const busy = sync.isSyncing || status.running;
  if (busy) return null;
  const notice =
    status.segmentDaysMissing > 0
      ? `Country and device data still to add for ${formatCount(status.segmentDaysMissing)} days.`
      : status.missingDays > 0
        ? `${formatCount(status.missingDays)} older days still to fetch.`
        : null;
  return (
    <>
      {status.lastError ? (
        <div className="o-panel o-thick o-cast pt-3" role="alert">
          <div className="o-error-strip">
            <AlertTriangle aria-hidden />
            <span>Last sync failed: {status.lastError}</span>
            <Link
              to="/p/$projectId/settings/integrations"
              params={{ projectId }}
              className={btnClass("secondary", "sm")}
            >
              Integrations
            </Link>
          </div>
        </div>
      ) : null}
      {notice ? (
        <p className="px-1 text-xs leading-[18px] text-(--o-ink-2)">{notice}</p>
      ) : null}
    </>
  );
}

/** Where Search Insights' Google numbers come from. */
export function HistorySourceNote() {
  return (
    <p className="flex items-center gap-1 px-1 text-xs leading-[18px] text-(--o-ink-2)">
      Stored daily from Search Console (web search).
      <Tooltip>
        <TooltipTrigger
          render={
            <button
              type="button"
              aria-label="About this data"
              className="inline-flex rounded-(--o-r-xs) text-(--o-ink-3) outline-none hover:text-(--o-ink) focus-visible:outline-2 focus-visible:outline-(--o-focus)"
            />
          }
        >
          <Info className="size-3.5" />
        </TooltipTrigger>
        <TooltipContent>
          Up to 5,000 query and page pairs a day are kept, also per country and
          device (Google&apos;s top rows by clicks). Clicks on anonymized
          queries count in page totals only.
        </TooltipContent>
      </Tooltip>
    </p>
  );
}
