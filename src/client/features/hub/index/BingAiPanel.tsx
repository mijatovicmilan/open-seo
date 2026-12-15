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
  type GridColumn,
} from "@/client/components/optic";
import { LoadError } from "@/client/features/settings/optic/layout";
import { hubSourcesOptions } from "@/client/features/hub/hubQueries";
import { deleteBingAiExport } from "@/serverFunctions/hub-index";
import { BingAiUploadDialog } from "./BingAiUploadDialog";
import { bingAiOptions, shortDate, type BingAiOverview } from "./indexQueries";

// Seenly growth hub, Index (fork feature, see FORK-CHANGES.md): Bing's AI
// Performance (Copilot and Bing's AI answers citing the site), from the
// CSV exports the owner uploads here.

type Upload = BingAiOverview["imports"][number];
type CitedPage = BingAiOverview["pages"]["rows"][number];
type Query = BingAiOverview["queries"]["rows"][number];

const KIND = { pages: "Cited pages", queries: "Queries", timeseries: "Daily" };

function period(upload: Pick<Upload, "periodStart" | "periodEnd"> | null) {
  if (!upload?.periodStart) return "period not given";
  const start = shortDate(upload.periodStart);
  const end = shortDate(upload.periodEnd);
  return start === end ? start : `${start} – ${end}`;
}

const pageColumns: GridColumn<CitedPage>[] = [
  {
    id: "path",
    header: "Page",
    width: "minmax(160px, 1fr)",
    cell: (row) => (
      <span
        className="block truncate font-medium text-(--o-ink)"
        title={row.path}
      >
        {row.path}
      </span>
    ),
  },
  {
    id: "citations",
    header: "Citations",
    width: "88px",
    align: "end",
    cell: (row) => fmtInt(row.citations),
  },
];

const queryColumns: GridColumn<Query>[] = [
  {
    id: "query",
    header: "Grounding query",
    width: "minmax(160px, 1fr)",
    cell: (row) => (
      <span
        className="block truncate font-medium text-(--o-ink)"
        title={row.query}
      >
        {row.query}
      </span>
    ),
  },
  {
    id: "intent",
    header: "Intent",
    width: "120px",
    hideBelow: 640,
    cell: (row) => row.intent ?? <span className="o-nil">–</span>,
  },
  {
    id: "citations",
    header: "Citations",
    width: "88px",
    align: "end",
    cell: (row) => fmtInt(row.citations),
  },
];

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

  const daily = data?.daily ?? [];
  const lastDays = daily.slice(-28);
  const citations = lastDays.reduce((sum, day) => sum + day.citations, 0);

  return (
    <Panel>
      <PanelHead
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
        <DataGrid
          label="Loading"
          columns={pageColumns}
          rows={[]}
          getRowId={() => ""}
          loading={3}
        />
      ) : data.imports.length === 0 ? (
        <SectionMessage
          divider
          icon={SparkleIcon}
          title="See how often Copilot cites the site"
          actions={uploadButton(true)}
        >
          Bing has no API for AI Performance. Export its cited pages, grounding
          queries and daily chart as CSV in Bing Webmaster Tools and upload them
          here; each upload adds its period.
        </SectionMessage>
      ) : (
        <>
          <dl className="o-metrics mt-0! px-5 pb-4">
            <div className="o-metric">
              <dt>Citations</dt>
              <dd>
                <span className="o-v">
                  {lastDays.length ? fmtInt(citations) : "–"}
                </span>
                <span className="o-u">
                  {lastDays.length
                    ? `${shortDate(lastDays[0].date)} – ${shortDate(lastDays.at(-1)?.date ?? null)}`
                    : "no daily export yet"}
                </span>
              </dd>
            </div>
            <div className="o-metric">
              <dt>Cited pages</dt>
              <dd>
                <span className="o-v">{fmtInt(data.pages.rows.length)}</span>
                <span className="o-u">{period(data.pages.from)}</span>
              </dd>
            </div>
          </dl>
          {data.pages.rows.length > 0 ? (
            <DataGrid
              label="Pages Bing's AI cites"
              columns={pageColumns}
              rows={data.pages.rows.slice(0, 25)}
              getRowId={(row) => row.path}
            />
          ) : null}
          {data.queries.rows.length > 0 ? (
            <>
              <h3 className="px-5 pt-4 pb-2 text-xs text-(--o-ink-2)">
                Grounding queries · {period(data.queries.from)}
              </h3>
              <DataGrid
                label="Grounding queries"
                columns={queryColumns}
                rows={data.queries.rows.slice(0, 25)}
                getRowId={(row) => row.query}
              />
            </>
          ) : null}
          <h3 className="px-5 pt-4 pb-2 text-xs text-(--o-ink-2)">Uploads</h3>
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
        </>
      )}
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
    </Panel>
  );
}
