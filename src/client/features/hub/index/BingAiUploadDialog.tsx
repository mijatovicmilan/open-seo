import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { UploadSimpleIcon } from "@phosphor-icons/react";
import { toast } from "sonner";
import { Btn, GlassDialog } from "@/client/components/optic";
import { hubSourcesQueryKey } from "@/client/features/hub/hubQueries";
import { uploadBingAiExport } from "@/serverFunctions/hub-index";
import { bingAiOptions } from "./indexQueries";

// Seenly growth hub, Index (fork feature, see FORK-CHANGES.md): uploads Bing
// Webmaster Tools' AI Performance CSV exports. Bing has no API for them;
// the server tells the three kinds apart by their columns.

const MAX_BYTES = 5_000_000;
const KIND_LABEL = {
  pages: "cited pages",
  queries: "grounding queries",
  timeseries: "daily citations",
} as const;

export function BingAiUploadDialog({
  projectId,
  onClose,
}: {
  projectId: string;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState<string | null>(null);

  const upload = useMutation({
    mutationFn: async (chosen: File[]) => {
      const done: string[] = [];
      for (const file of chosen) {
        if (file.size > MAX_BYTES) {
          throw new Error(`${file.name} is over 5 MB.`);
        }
        const result = await uploadBingAiExport({
          data: { projectId, fileName: file.name, text: await file.text() },
        });
        if (!result.ok) throw new Error(`${file.name}: ${result.message}`);
        done.push(
          `${KIND_LABEL[result.value.kind]} (${result.value.rows} rows)`,
        );
      }
      return done;
    },
    onSuccess: (done) => {
      toast.success(`Imported ${done.join(", ")}.`);
      onClose();
    },
    onError: (failure) => setError(failure.message),
    onSettled: () => {
      void queryClient.invalidateQueries({
        queryKey: bingAiOptions(projectId).queryKey,
      });
      void queryClient.invalidateQueries({
        queryKey: hubSourcesQueryKey(projectId),
      });
    },
  });

  return (
    <GlassDialog
      title="Upload Bing AI Performance exports"
      description="In Bing Webmaster Tools, open AI Performance, pick the period, and export the cited pages, the grounding queries and the chart as CSV. Upload one or all of them."
      onClose={onClose}
      busy={upload.isPending}
      actions={
        <>
          <Btn onClick={onClose} disabled={upload.isPending}>
            Cancel
          </Btn>
          <Btn
            variant="primary"
            icon={<UploadSimpleIcon aria-hidden />}
            pending={upload.isPending}
            disabled={files.length === 0}
            onClick={() => {
              setError(null);
              upload.mutate(files);
            }}
          >
            Upload
          </Btn>
        </>
      }
    >
      <label className="block">
        <span className="sr-only">CSV files</span>
        <input
          type="file"
          accept=".csv,text/csv"
          multiple
          className="o-input w-full"
          onChange={(event) => {
            setError(null);
            setFiles([...(event.target.files ?? [])]);
          }}
        />
      </label>
      <p className="mt-2.5 text-xs leading-[18px] text-(--o-ink-2)">
        A new export of the same days replaces the old daily numbers; page and
        query exports are kept per upload, and the newest one is shown.
      </p>
      {error ? (
        <p
          className="mt-2.5 text-xs leading-[18px] text-(--o-bad)"
          role="alert"
        >
          {error}
        </p>
      ) : null}
    </GlassDialog>
  );
}
