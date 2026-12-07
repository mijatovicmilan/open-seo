import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CheckIcon } from "@phosphor-icons/react";
import { Checkbox, Spinner } from "@/client/components/optic";
import { Note } from "@/client/features/settings/optic/layout";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import type { getAnalyticsSource } from "@/serverFunctions/analyticsSource";
import { listPosthogEvents } from "@/serverFunctions/analyticsSource";
import { MAX_KEY_EVENTS } from "@/types/schemas/analytics-source";

// Fork addition (FORK-CHANGES.md): PostHog connection UI, see
// AnalyticsSourceSection.

export type SourceView = Awaited<ReturnType<typeof getAnalyticsSource>>;
export type KeyRef =
  | { kind: "new"; host: string; apiKey: string }
  | { kind: "existing"; id: string }
  | { kind: "env" }
  | { kind: "project" };
type Result<T> = { ok: true; value: T } | { ok: false; message: string };

export const HOSTS = [
  { label: "EU cloud", value: "https://eu.posthog.com" },
  { label: "US cloud", value: "https://us.posthog.com" },
] as const;

/** Run a server call that answers ok/message; refresh every analytics
 *  screen on success (they all read the source). */
export function useSourceMutation<TInput, TValue>(
  call: (input: TInput) => Promise<Result<TValue>>,
  success: string,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: call,
    onSuccess: (result) => {
      if (!result.ok) return;
      void queryClient.invalidateQueries();
      toast.success(success);
    },
  });
}

export function MutationError({
  mutation,
}: {
  mutation: {
    data?: Result<unknown>;
    isError: boolean;
    error: unknown;
  };
}) {
  const message =
    mutation.data && !mutation.data.ok
      ? mutation.data.message
      : mutation.isError
        ? getStandardErrorMessage(mutation.error)
        : null;
  return message ? <Note tone="bad">{message}</Note> : null;
}

export function KeyEventPicker({
  projectId,
  keyRef,
  posthogProjectId,
  selected,
  onChange,
  disabled,
}: {
  projectId: string;
  keyRef: KeyRef;
  posthogProjectId: string;
  selected: string[];
  onChange: (events: string[]) => void;
  disabled?: boolean;
}) {
  // Wait for the ID to settle: each change is a PostHog query.
  const [settledId, setSettledId] = React.useState(posthogProjectId);
  React.useEffect(() => {
    const timer = setTimeout(() => setSettledId(posthogProjectId), 600);
    return () => clearTimeout(timer);
  }, [posthogProjectId]);
  const eventsQuery = useQuery({
    queryKey: ["posthogEvents", projectId, settledId, keyRef],
    queryFn: () =>
      listPosthogEvents({
        data: { projectId, key: keyRef, posthogProjectId: settledId },
      }),
    enabled: settledId === posthogProjectId,
    staleTime: 5 * 60_000,
  });
  const seen = eventsQuery.data?.ok ? eventsQuery.data.value : [];
  const options = [
    ...seen,
    ...selected
      .filter((name) => !seen.some((event) => event.eventName === name))
      .map((eventName) => ({ eventName, countLast90Days: 0 })),
  ];
  const toggle = (name: string) =>
    onChange(
      selected.includes(name)
        ? selected.filter((item) => item !== name)
        : [...selected, name].slice(0, MAX_KEY_EVENTS),
    );
  return (
    <fieldset className="min-w-0 space-y-2" disabled={disabled}>
      <legend className={LEGEND}>Key events (signups)</legend>
      <p className="text-(--o-ink-2)">
        Events PostHog saw in the last 90 days. A visit with any checked event
        counts as a signup in Search Insights, Outreach and the reports.
      </p>
      {eventsQuery.isPending || settledId !== posthogProjectId ? (
        <p className="flex items-center gap-2 text-(--o-ink-2)">
          <Spinner /> Reading events from PostHog…
        </p>
      ) : eventsQuery.data && !eventsQuery.data.ok ? (
        <Note tone="bad">{eventsQuery.data.message}</Note>
      ) : options.length === 0 ? (
        <p className="text-(--o-ink-2)">
          No custom events in the last 90 days. Signups stay at zero until the
          site sends one.
        </p>
      ) : (
        <ul className="-mx-2 grid gap-px sm:grid-cols-2">
          {options.map((event) => (
            <li
              key={event.eventName}
              className="flex min-h-8 min-w-0 items-center gap-2 rounded-(--o-r-ctl) px-2 hover:bg-(--o-hover)"
            >
              <Checkbox
                label={event.eventName}
                checked={selected.includes(event.eventName)}
                onChange={() => toggle(event.eventName)}
              />
              <span className="min-w-0 truncate font-mono text-xs">
                {event.eventName}
              </span>
              <span className="ml-auto shrink-0 text-xs tabular-nums text-(--o-ink-3)">
                {event.countLast90Days > 0
                  ? event.countLast90Days.toLocaleString("en-US")
                  : "not seen"}
              </span>
            </li>
          ))}
        </ul>
      )}
    </fieldset>
  );
}

/** A fieldset legend in the connection cards. */
export const LEGEND = "mb-2 text-[13px] leading-5 font-semibold";
/** A hint under a field: 10px below, in tertiary ink. */
export const HINT = "mt-2.5 text-xs leading-4 text-(--o-ink-3)";

/** The key to connect with: saved keys, the server's key or a new one. */
export function KeyChoices({
  label,
  value,
  onChange,
  options,
  disabled,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: React.ReactNode; hint?: React.ReactNode }[];
  disabled?: boolean;
}) {
  return (
    <div className="o-radio-list -mx-2" role="radiogroup" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          className="o-radio"
          aria-checked={option.value === value}
          disabled={disabled}
          onClick={() => onChange(option.value)}
        >
          <span className="min-w-0 break-words">
            <b>{option.label}</b>
            {option.hint ? <small>{option.hint}</small> : null}
          </span>
          <CheckIcon aria-hidden />
        </button>
      ))}
    </div>
  );
}
