import { AppError } from "@/server/lib/errors";

/**
 * Fork feature (FORK-CHANGES.md): a lookup that starts from a tile, a link or
 * a reopened tab is not bought on its own. The app's server functions send
 * `confirmed` (false until the person pressed Search or accepted the cost);
 * other callers (MCP tools, agents) leave it out and are not asked.
 *
 * Call it where no saved result was found, before the first paid call.
 */
export function assertSpendConfirmed(confirmed: boolean | undefined) {
  if (confirmed === false) throw new AppError("SPEND_CONFIRMATION_REQUIRED");
}

/** A refusal from {@link assertSpendConfirmed}, e.g. among settled calls. */
export function isSpendConfirmationError(error: unknown) {
  return (
    error instanceof AppError && error.code === "SPEND_CONFIRMATION_REQUIRED"
  );
}
