import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import type { AuditResultsData } from "@/client/features/audit/results/types";
import { startAudit } from "@/serverFunctions/audit";

/**
 * Starts the audit again with the same URL, page limit, exclusions and
 * Lighthouse setting, then opens the new audit.
 */
export function useRerunAudit({
  projectId,
  audit,
  renderJavaScript,
  lighthouse,
}: {
  projectId: string;
  audit: AuditResultsData["audit"];
  renderJavaScript: boolean;
  /** Fork addition (FORK-CHANGES.md): chosen for this run; else as before. */
  lighthouse?: boolean;
}) {
  const navigate = useNavigate();
  return useMutation({
    mutationFn: () =>
      startAudit({
        data: {
          projectId,
          startUrl: audit.startUrl,
          scope: audit.config.pathPrefix ? "subfolder" : "domain",
          maxPages: audit.config.maxPages,
          lighthouseStrategy:
            lighthouse === undefined
              ? audit.config.lighthouseStrategy
              : lighthouse
                ? "auto"
                : "none",
          renderJavaScript,
          excludePaths: audit.config.excludePaths,
        },
      }),
    onSuccess: (result) => {
      void navigate({
        to: "/p/$projectId/audit",
        params: { projectId },
        search: { auditId: result.auditId, tab: "issues" },
      });
    },
  });
}
