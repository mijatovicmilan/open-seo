import { useId } from "react";
import { Btn, GlassDialog, Switch } from "@/client/components/optic";

// Fork feature (FORK-CHANGES.md). The dashboard's first scan and "Run again"
// used to start Lighthouse without saying so. They now ask, with Lighthouse
// as a switch: it is the one part of an audit DataForSEO charges for.

/** Up to 10 pages on mobile and desktop, at DataForSEO's live Lighthouse rate. */
const LIGHTHOUSE_MAX_COST = "$0.10";

/** Render it only while open. `onStart` does not close it. */
export function StartAuditDialog({
  title,
  startLabel,
  lighthouse,
  onLighthouseChange,
  onStart,
  onClose,
}: {
  title: string;
  startLabel: string;
  lighthouse: boolean;
  onLighthouseChange: (lighthouse: boolean) => void;
  onStart: () => void;
  onClose: () => void;
}) {
  const id = useId();
  return (
    <GlassDialog
      title={title}
      size="sm"
      onClose={onClose}
      note={
        lighthouse
          ? `Up to about ${LIGHTHOUSE_MAX_COST} from your DataForSEO balance.`
          : "No DataForSEO credits are used."
      }
      actions={
        <>
          <Btn variant="quiet" onClick={onClose}>
            Cancel
          </Btn>
          <Btn variant="primary" onClick={onStart}>
            {startLabel}
          </Btn>
        </>
      }
    >
      <div className="o-toggle-row">
        <span>
          <b id={`${id}-label`}>Lighthouse checks</b>
          <small id={`${id}-help`}>
            Speed, accessibility and SEO scores for up to 10 pages, one of each
            page type, on mobile and desktop.
          </small>
        </span>
        <Switch
          id={id}
          aria-labelledby={`${id}-label`}
          aria-describedby={`${id}-help`}
          checked={lighthouse}
          onCheckedChange={onLighthouseChange}
        />
      </div>
    </GlassDialog>
  );
}
