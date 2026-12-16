import { useState } from "react";
import { Btn, GlassDialog } from "@/client/components/optic";
import type { InboxItem } from "./discoveryQueries";

// Seenly growth hub, Discovery (fork feature, see FORK-CHANGES.md): asks
// why before an insight is dismissed; the reason stays with it. Used by
// the inbox and the dashboard's top insights. Give it a key per item, so
// the reason starts empty for each.

export function DismissDialog({
  item,
  busy,
  onClose,
  onDismiss,
}: {
  item: InboxItem | null;
  busy: boolean;
  onClose: () => void;
  onDismiss: (reason: string) => void;
}) {
  const [reason, setReason] = useState("");
  return (
    <GlassDialog
      open={item !== null}
      title="Dismiss this insight"
      description={item?.title}
      busy={busy}
      onClose={onClose}
      actions={
        <>
          <Btn variant="quiet" onClick={onClose}>
            Cancel
          </Btn>
          <Btn
            variant="primary"
            pending={busy}
            onClick={() => onDismiss(reason)}
          >
            Dismiss
          </Btn>
        </>
      }
    >
      <label className="block">
        <span className="text-xs text-(--o-ink-2)">
          Why (optional, kept with it)
        </span>
        <textarea
          className="o-input mt-1.5 min-h-20 w-full"
          maxLength={300}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          placeholder="The page is meant to stay out of search"
        />
      </label>
    </GlassDialog>
  );
}
