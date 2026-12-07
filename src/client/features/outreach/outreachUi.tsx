import type { ReactNode } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { cn } from "cn";
import { cssVars } from "@/client/components/optic";
import {
  type OutreachProspect,
  type OutreachSnapshot,
  outreachReplaceProspect,
  outreachScorePercent,
  outreachScoreTone,
  outreachStatusLabel,
  outreachStatusTone,
} from "@/shared/outreach";

// Shared pieces of the outreach screens (fork feature).

export const outreachQueryKey = (projectId: string) =>
  ["outreach", projectId] as const;
export const outreachFaviconsKey = (projectId: string) =>
  ["outreach-favicons", projectId] as const;

type Result<T> = { ok: true; value: T } | { ok: false; message: string };

// Runs one prospect change: on success the returned prospect replaces the
// cached row at once and the snapshot is re-read for counts and limits; a
// refusal is shown as the server's reason.
export function useProspectMutation<Vars>(
  projectId: string,
  run: (vars: Vars) => Promise<Result<OutreachProspect>>,
  success?: string,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: run,
    onSuccess: (result) => {
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      queryClient.setQueryData<OutreachSnapshot>(
        outreachQueryKey(projectId),
        (data) => (data ? outreachReplaceProspect(data, result.value) : data),
      );
      if (success) toast.success(success);
      void queryClient.invalidateQueries({
        queryKey: outreachQueryKey(projectId),
      });
    },
    onError: () => toast.error("Something went wrong. Nothing was changed."),
  });
}

/** A status dot in an Optic tone. */
export function Dot({
  tone,
}: {
  tone: "good" | "warn" | "info" | "bad" | "off";
}) {
  return (
    <span
      className="o-dot"
      style={cssVars({
        "--c": tone === "off" ? "var(--o-ink-3)" : `var(--o-${tone})`,
      })}
      aria-hidden
    />
  );
}

// Status reads as quiet text with a coloured dot; colour carries meaning only
// (green done, amber needs a decision, blue waiting, red closed against us).
const STATUS_DOTS = {
  healthy: "good",
  degraded: "warn",
  attention: "info",
  down: "bad",
  unknown: "off",
} as const;

export function StatusBadge({
  prospect,
}: {
  prospect: Pick<OutreachProspect, "status" | "approval">;
}) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs whitespace-nowrap text-(--o-ink-2)">
      <Dot tone={STATUS_DOTS[outreachStatusTone(prospect)]} />
      {outreachStatusLabel(prospect.status)}
    </span>
  );
}

// The score's band as a badge tone: good scores green, borderline amber, low
// red, unscored quiet.
const SCORE_TONES = {
  top: "bg-[color-mix(in_oklab,var(--o-good)_14%,transparent)] text-(--o-good)",
  good: "bg-[color-mix(in_oklab,var(--o-good)_14%,transparent)] text-(--o-good)",
  warn: "bg-(--o-warn-tint) text-(--o-warn)",
  low: "bg-(--o-bad-tint) text-(--o-bad)",
  none: "bg-(--o-fill) text-(--o-ink-3)",
} as const;

export function ScorePill({ prospect }: { prospect: OutreachProspect }) {
  const tone = outreachScoreTone(outreachScorePercent(prospect.score));
  return (
    <span
      className={cn("o-badge", SCORE_TONES[tone])}
      title={
        prospect.score
          ? `${prospect.score.total ?? "?"}/10, ${prospect.score.band ?? "incomplete"}`
          : "Not scored"
      }
    >
      {prospect.score?.total ?? "—"}
    </span>
  );
}

/** A quiet tag, for a link's rel ("nofollow"). */
export function Tag({ children }: { children: ReactNode }) {
  return (
    <span className="o-badge bg-(--o-fill) font-medium text-(--o-ink-2)">
      {children}
    </span>
  );
}

// The next step as text: the owner's steps in the accent, the agent's
// secondary with an "Agent" prefix, finished ones tertiary.
export function ActionPill({ prospect }: { prospect: OutreachProspect }) {
  const { action } = prospect;
  if (action.who === "owner") {
    return (
      <span className="text-xs font-medium whitespace-nowrap text-(--o-accent-text)">
        {action.label}
      </span>
    );
  }
  return (
    <span
      className={cn(
        "text-xs whitespace-nowrap",
        action.who === "agent" ? "text-(--o-ink-2)" : "text-(--o-ink-3)",
      )}
    >
      {action.who === "agent" ? `Agent · ${action.label}` : action.label}
    </span>
  );
}

/** The prospect's icon from the app's own favicon cache, else its letter. */
export function Favicon({
  src,
  domain,
}: {
  src: string | undefined;
  domain: string;
}) {
  return (
    <span className="o-favi" data-loaded={src ? "" : undefined} aria-hidden>
      {src ? <img src={src} alt="" loading="lazy" /> : domain.charAt(0) || "?"}
    </span>
  );
}

/** "#12 Example Blog", the number tertiary. */
export function ProspectName({
  number,
  name,
}: {
  number: number;
  name: string;
}) {
  return (
    <>
      <span className="font-normal text-(--o-ink-3) tabular-nums">
        #{number}
      </span>{" "}
      {name}
    </>
  );
}

/** Rows of a list inside a panel, each on a hairline. */
export function RowList({ children }: { children: ReactNode }) {
  return (
    <ul className="shadow-[inset_0_1px_0_var(--o-line)] [&>li+li]:shadow-[inset_0_1px_0_var(--o-line)]">
      {children}
    </ul>
  );
}

export function formatDateTime(iso: string) {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return iso;
  return at.toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatNumber(value: number | null | undefined) {
  return value === null || value === undefined
    ? "—"
    : value.toLocaleString("en-US");
}
