import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  SparkleIcon,
  TrashIcon,
  UploadSimpleIcon,
} from "@phosphor-icons/react";
import { toast } from "sonner";
import {
  Btn,
  ConfirmAction,
  DataGrid,
  fmtInt,
  Panel,
  PanelHead,
  SectionMessage,
} from "@/client/components/optic";
import { LoadError } from "@/client/features/settings/optic/layout";
import { hubSourcesOptions } from "@/client/features/hub/hubQueries";
import { deleteBingAiExport } from "@/serverFunctions/hub-index";
import { BreakdownCard } from "../viz/BreakdownCard";
import { RankList } from "../viz/RankList";
import { TrendChart } from "../viz/TrendChart";
import { BingAiUploadDialog } from "./BingAiUploadDialog";
import { bingAiOptions, shortDate, type BingAiOverview } from "./indexQueries";

// Seenly growth hub, Index (fork feature, see FORK-CHANGES.md): Bing's AI
// Performance (Copilot and Bing's AI answers citing the site), from the
// CSV exports the owner uploads here: citations per day, the cited pages,
// the grounding queries with their intents and topics, and the uploads.

type Upload = BingAiOverview["imports"][number];
type Query = BingAiOverview["queries"]["rows"][number];

const KIND = { pages: "Cited pages", queries: "Queries", timeseries: "Daily" };

function period(upload: Pick<Upload, "periodStart" | "periodEnd"> | null) {
  if (!upload?.periodStart) return "period not given";
  const start = shortDate(upload.periodStart);
  const end = shortDate(upload.periodEnd);
  return start === end ? start : `${start} – ${end}`;
}

/** Citations summed per intent or topic of the grounding queries. */
function byLabel(rows: Query[], pick: (row: Query) => string | null) {
  const totals = new Map<string, number>();
  for (const row of rows) {
    const label = pick(row);
    if (label) totals.set(label, (totals.get(label) ?? 0) + row.citations);
  }
  return [...totals].map(([label, value]) => ({ key: label, label, value }));
}

export function BingAiPanel({ projectId }: { projectId: string }) {
  const queryClient = useQueryClient();
  const query = useQuery(bingAiOptions(projectId));
  const canManage =
    useQuery(hubSourcesOptions(projectId)).data?.canManage ?? false;
  const [uploading, setUploading] = useState(false);
  const [deleting, setDeleting] = useState<Upload | null>(null);
  const remove = useMutation({
    mutationFn: (upload: Upload) =>
      deleteBingAiExport({ data: { projectId, importId: upload.id } }),
    onSuccess: (result) => {
      if (!result.ok) toast.error(result.message);
    },
    onSettled: () => {
      setDeleting(null);
      void queryClient.invalidateQueries({
        queryKey: bingAiOptions(projectId).queryKey,
      });
    },
  });

  const data = query.data;
  const uploadButton = (primary: boolean) =>
    canManage ? (
      <Btn
        variant={primary ? "primary" : "secondary"}
        size={primary ? undefined : "sm"}
        icon={<UploadSimpleIcon aria-hidden />}
        onClick={() => setUploading(true)}
      >
        Upload exports
      </Btn>
    ) : null;

  const daily = (data?.daily ?? []).slice(-90);
  const queries = data?.queries.rows ?? [];

  return (
    <>
      <Panel labelledBy="bing-ai-title">
        <PanelHead
          id="bing-ai-title"
          title="Bing AI Performance"
          actions={data && data.imports.length > 0 ? uploadButton(false) : null}
        />
        {query.isError && !data ? (
          <div className="px-5 pb-5">
            <LoadError
              error={query.error}
              fallback="Bing AI Performance could not be loaded."
              onRetry={() => void query.refetch()}
              retrying={query.isFetching}
            />
          </div>
        ) : !data ? (
          <div className="o-hubc-chart">
            <TrendChart points={[]} series={[]} loading height={180} />
          </div>
        ) : data.imports.length === 0 ? (
          <SectionMessage
            divider
            icon={SparkleIcon}
            title="See how often Copilot cites the site"
            actions={uploadButton(true)}
          >
            Bing has no API for AI Performance. Export its cited pages,
            grounding queries and daily chart as CSV in Bing Webmaster Tools and
            upload them here; each upload adds its period.
          </SectionMessage>
        ) : (
          <div className="o-hubc-chart">
            <TrendChart
              height={180}
              label="Bing AI citations per day"
              series={[
                {
                  key: "citations",
                  label: "Citations",
                  color: "var(--o-chart-7)",
                },
              ]}
              points={daily.map((day) => ({
                date: day.date,
                values: { citations: day.citations },
              }))}
              empty="Upload the daily chart export to see citations over time."
            />
          </div>
        )}
      </Panel>
      {data && data.imports.length > 0 ? (
        <>
          <div className="o-viz-grid">
            <BreakdownCard
              title="Cited pages"
              actions={
                <span className="o-hubi-period">{period(data.pages.from)}</span>
              }
              tabs={[
                {
                  id: "pages",
                  label: "Pages",
                  content: (
                    <RankList
                      rows={data.pages.rows.map((row) => ({
                        key: row.path,
                        label: row.path,
                        value: row.citations,
                      }))}
                      labelHead="Page"
                      valueHead="Citations"
                      title="Pages Bing's AI cites"
                      empty="Upload the cited pages export."
                    />
                  ),
                },
              ]}
            />
            <BreakdownCard
              title="Grounding queries"
              tabs={[
                {
                  id: "queries",
                  label: "Queries",
                  content: (
                    <RankList
                      rows={queries.map((row) => ({
                        key: row.query,
                        label: row.query,
                        value: row.citations,
                        sub: row.intent ? (
                          <span className="o-hubi-chip">{row.intent}</span>
                        ) : null,
                      }))}
                      labelHead={`Query · ${period(data.queries.from)}`}
                      valueHead="Citations"
                      title="Grounding queries"
                      empty="Upload the grounding queries export."
                    />
                  ),
                },
                {
                  id: "intents",
                  label: "Intents",
                  content: (
                    <RankList
                      rows={byLabel(queries, (row) => row.intent)}
                      labelHead="Intent"
                      valueHead="Citations"
                      empty="The queries export names no intents."
                    />
                  ),
                },
                {
                  id: "topics",
                  label: "Topics",
                  content: (
                    <RankList
                      rows={byLabel(queries, (row) => row.topic)}
                      labelHead="Topic"
                      valueHead="Citations"
                      empty="The queries export names no topics."
                    />
                  ),
                },
              ]}
            />
          </div>
          <Panel labelledBy="bing-ai-uploads">
            <PanelHead
              id="bing-ai-uploads"
              title="Bing AI uploads"
              count={fmtInt(data.imports.length)}
            />
            <DataGrid
              label="Uploaded exports"
              columns={[
                {
                  id: "file",
                  header: "File",
                  width: "minmax(120px, 1fr)",
                  cell: (row: Upload) => (
                    <span className="block truncate" title={row.fileName}>
                      {row.fileName}
                    </span>
                  ),
                },
                {
                  id: "kind",
                  header: "Export",
                  width: "104px",
                  cell: (row: Upload) => KIND[row.kind],
                },
                {
                  id: "period",
                  header: "Period",
                  width: "160px",
                  hideBelow: 720,
                  cell: (row: Upload) => period(row),
                },
                {
                  id: "rows",
                  header: "Rows",
                  width: "72px",
                  align: "end",
                  cell: (row: Upload) => fmtInt(row.rowCount),
                },
              ]}
              rows={data.imports}
              getRowId={(row) => row.id}
              actionsWidth="44px"
              rowActions={
                canManage
                  ? (row) => (
                      <Btn
                        variant="quiet"
                        size="sm"
                        className="o-icon-btn"
                        aria-label={`Delete ${row.fileName}`}
                        icon={<TrashIcon aria-hidden />}
                        onClick={() => setDeleting(row)}
                      />
                    )
                  : undefined
              }
            />
          </Panel>
        </>
      ) : null}
      {uploading ? (
        <BingAiUploadDialog
          projectId={projectId}
          onClose={() => setUploading(false)}
        />
      ) : null}
      {deleting ? (
        <ConfirmAction
          title={`Delete ${deleting.fileName}?`}
          confirmLabel="Delete upload"
          tone="danger"
          pending={remove.isPending}
          onConfirm={() => remove.mutate(deleting)}
          onClose={() => setDeleting(null)}
        >
          Its rows leave the Index screen. Upload the file again to bring them
          back.
        </ConfirmAction>
      ) : null}
    </>
  );
}
