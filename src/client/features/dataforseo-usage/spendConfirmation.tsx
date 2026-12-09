import type { ReactNode } from "react";
import { ConfirmAction } from "@/client/components/optic";
import { getErrorCode } from "@/client/lib/error-messages";

// Fork feature (FORK-CHANGES.md). A paid lookup that starts from a tile, a
// link or a reopened tab is not bought on its own: the server returns only a
// saved result and otherwise answers SPEND_CONFIRMATION_REQUIRED, and the page
// asks. Pressing Search, or accepting the cost, lets that page spend for the
// next few seconds, which is when its request goes out.

const CONFIRMED_FOR_MS = 10_000;
const confirmedUntil = new Map<string, number>();

/** One page of one project, e.g. `spendScope("backlinks", projectId)`. */
export function spendScope(page: string, projectId: string) {
  return `${page}:${projectId}`;
}

/** The person pressed Search, or accepted the cost, on this page. */
export function confirmSpend(scope: string) {
  confirmedUntil.set(scope, Date.now() + CONFIRMED_FOR_MS);
}

/** Whether a request this page sends now may spend. */
export function isSpendConfirmed(scope: string) {
  return (confirmedUntil.get(scope) ?? 0) > Date.now();
}

export function needsSpendConfirmation(error: unknown) {
  return getErrorCode(error) === "SPEND_CONFIRMATION_REQUIRED";
}

/**
 * A query's `refetchOnWindowFocus` and `refetchOnReconnect`: one that waits
 * for its cost prompt stays as it is, so the prompt does not close and reopen
 * when the window comes back.
 */
export function refetchUnlessAskingToSpend(query: {
  state: { error: unknown };
}) {
  return !needsSpendConfirmation(query.state.error);
}

/**
 * The question a page asks before it buys a result nobody asked for by name.
 * `children` say what is missing; the cost line and the buttons are the same
 * everywhere. Render it only while the answer is pending.
 */
export function SpendConfirm({
  title,
  action,
  costUsd,
  pending,
  onConfirm,
  onCancel,
  children,
}: {
  title: string;
  /** The button's verb, e.g. "Run lookup". A known cost is added to it. */
  action: string;
  /** Left out where the page has no estimate of its own. */
  costUsd?: number;
  /** The confirmed request is running. */
  pending: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  children: ReactNode;
}) {
  const cost = costUsd === undefined ? null : `$${costUsd.toFixed(2)}`;
  return (
    <ConfirmAction
      title={title}
      tone="default"
      confirmLabel={cost ? `${action} · ${cost}` : action}
      pending={pending}
      onConfirm={onConfirm}
      onClose={onCancel}
    >
      {children}{" "}
      {cost
        ? `Running it takes about ${cost} from your DataForSEO balance.`
        : "Running it is charged to your DataForSEO balance."}
    </ConfirmAction>
  );
}
