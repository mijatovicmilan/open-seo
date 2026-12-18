import { reverse } from "remeda";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { FlaskIcon, PlusIcon } from "@phosphor-icons/react";
import {
  Btn,
  PageFrame,
  PageHead,
  Panel,
  PanelHead,
  SectionMessage,
  Seg,
  fmtInt,
} from "@/client/components/optic";
import {
  NoteEditor,
  NotesList,
  type NoteDraft,
  type NoteAnchor,
} from "../gsc-history/AnnotationsPanel";
import { listExperiments } from "@/serverFunctions/growth";
import { overviewSeriesOptions } from "../hub/overview/overviewQueries";
import { flowOptions } from "../hub/flow/flowQueries";
import { compareWindows } from "./measurements";
import { Ghost } from "../dashboard/parts";

const measures = [
  ["visits", "visited", "Visits"],
  ["clicks", "shown", "Search clicks"],
  ["signups", "signed_up", "Signups"],
  ["paying", "paying", "New subscriptions"],
] as const;

function Outcomes({
  children,
  projectId,
  notes,
}: {
  projectId: string;
  children: React.ReactNode;
  notes: Awaited<ReturnType<typeof listExperiments>>;
}) {
  const [days, setDays] = useState<7 | 14>(7);
  const series = useQuery(overviewSeriesOptions(projectId, 90));
  const flow = useQuery(flowOptions(projectId, 90));
  const steps = flow.data?.ok ? flow.data.value.steps : [];
  const metrics = measures.flatMap(([key, id, label]) => {
    const stage = steps.find((s) => s.id === id);
    const data = series.data?.[key];
    if (!stage || stage.empty || stage.testData || !data) return [];
    // Daily totals are zero-filled even before the first sync. Require evidence of coverage.
    const start = data.current.findIndex((value) => value > 0);
    if (start === -1) return [];
    const points = data.dates.map((date, i) => ({
      date,
      value: data.current[i] ?? 0,
      partial: i < start || i >= data.dates.length - data.partialDays,
    }));
    return [{ label, points }];
  });
  return (
    <>
      <Panel>
        <PanelHead
          title="Before and after"
          actions={
            <Seg
              label="Days on each side"
              size="sm"
              value={days}
              onChange={setDays}
              options={([7, 14] as const).map((value) => ({
                value,
                label: value + " days",
              }))}
            />
          }
        />
        {series.isPending || flow.isPending ? (
          <div className="o-growth-body">
            <Ghost width="100%" height={90} />
          </div>
        ) : series.isError || flow.isError || !flow.data?.ok ? (
          <div className="o-growth-body" role="alert">
            Couldn’t load outcomes.
            <Btn
              size="sm"
              onClick={() => {
                void series.refetch();
                void flow.refetch();
              }}
            >
              Retry
            </Btn>
          </div>
        ) : metrics.length ? (
          <>
            <div className="o-growth-table o-experiment-results">
              <table>
                <thead>
                  <tr>
                    <th>Change</th>
                    {metrics.map((m) => (
                      <th key={m.label}>{m.label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {notes.map((note) => (
                    <tr key={note.id}>
                      <th>
                        {note.label}
                        <small>{note.date}</small>
                      </th>
                      {metrics.map((m) => {
                        const result = compareWindows(
                          m.points,
                          note.date,
                          days,
                        );
                        return (
                          <td key={m.label}>
                            <span
                              aria-hidden="true"
                              className="o-experiment-label"
                            >
                              {m.label}
                            </span>
                            <span>
                              {result ? (
                                <>
                                  {fmtInt(result.before)} →{" "}
                                  {fmtInt(result.after)}
                                  <small>
                                    {result.after > result.before ? "+" : ""}
                                    {fmtInt(result.after - result.before)}
                                  </small>
                                </>
                              ) : (
                                "—"
                              )}
                            </span>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="o-growth-note">
              Site totals for {days} full days on either side, excluding the
              change date. A dash means the last 90 days don’t cover both
              windows from the first recorded activity. Other changes can also
              affect results.
            </p>
          </>
        ) : (
          <p className="o-growth-body">
            Outcomes appear after the first visits, clicks, signups or
            subscriptions.
          </p>
        )}
      </Panel>
      {!series.isPending && !flow.isPending ? children : null}
    </>
  );
}

export function Experiments({ projectId }: { projectId: string }) {
  const [editor, setEditor] = useState<{
    draft: NoteDraft;
    anchor: NoteAnchor;
  } | null>(null);
  const query = useQuery({
    queryKey: ["experiments", projectId],
    queryFn: () => listExperiments({ data: { projectId } }),
  });
  const notes = query.data ?? [];
  return (
    <PageFrame
      head={
        <PageHead
          title="Experiments"
          description="Log a release, new page or campaign and watch what changes."
          actions={
            <Btn
              variant="primary"
              size="sm"
              icon={<PlusIcon aria-hidden />}
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                setEditor({
                  draft: {
                    kind: "deploy",
                    date: new Date().toISOString().slice(0, 10),
                    label: "",
                    url: "",
                  },
                  anchor: { x: rect.left, y: rect.bottom },
                });
              }}
            >
              Log change
            </Btn>
          }
        />
      }
    >
      {query.isPending ? (
        <Panel>
          <div className="o-growth-body">
            <Ghost width="100%" height={144} />
          </div>
        </Panel>
      ) : query.isError ? (
        <Panel>
          <SectionMessage
            icon={FlaskIcon}
            title="Couldn’t load changes"
            actions={<Btn onClick={() => void query.refetch()}>Retry</Btn>}
          />
        </Panel>
      ) : notes.length ? (
        <Outcomes projectId={projectId} notes={reverse(notes)}>
          <Panel>
            <PanelHead title="Change log" />
            <div className="o-growth-body">
              <NotesList
                annotations={notes}
                projectId={projectId}
                onEdit={(draft, anchor) => setEditor({ draft, anchor })}
              />
            </div>
          </Panel>
        </Outcomes>
      ) : (
        <Panel>
          <SectionMessage
            size="page"
            icon={FlaskIcon}
            title="Log your first change"
          >
            Add the date you shipped something, even if it was last week.
            Compare visits, search clicks and signups before and after. Your
            notes also appear in Search Insights.
          </SectionMessage>
        </Panel>
      )}
      {editor ? (
        <NoteEditor
          {...editor}
          projectId={projectId}
          onClose={() => setEditor(null)}
        />
      ) : null}
    </PageFrame>
  );
}
