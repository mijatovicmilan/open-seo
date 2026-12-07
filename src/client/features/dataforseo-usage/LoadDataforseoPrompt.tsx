import { PauseCircleIcon } from "@phosphor-icons/react";

/**
 * Fork feature (FORK-CHANGES.md): shown in place of DataForSEO data that was
 * never loaded while automatic calls are off.
 */
export function LoadDataforseoPrompt({
  cost,
  onLoad,
  isLoading,
}: {
  /** What one load costs, e.g. "about $0.05". */
  cost: string;
  onLoad: () => void;
  isLoading: boolean;
}) {
  return (
    <div className="o-msg o-compact o-dash-fill">
      <span className="o-ic">
        <PauseCircleIcon aria-hidden />
      </span>
      <h3>Automatic DataForSEO calls are off</h3>
      <p>
        Load this when you want it. It uses DataForSEO credits ({cost}) and is
        saved for a day.
      </p>
      <div className="o-actions">
        <button
          type="button"
          className="o-btn o-btn-secondary o-sm"
          onClick={onLoad}
          disabled={isLoading}
        >
          {isLoading ? "Loading…" : "Load"}
        </button>
      </div>
    </div>
  );
}
