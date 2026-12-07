import { useRef, useState } from "react";
import {
  CaretDownIcon as ChevronDown,
  NotePencilIcon as NotebookPen,
  PlusIcon as Plus,
} from "@phosphor-icons/react";
import { Btn, btnClass } from "@/client/components/optic";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/client/components/ui/popover";
import {
  type NoteAnchor,
  type NoteDraft,
  NotesList,
} from "@/client/features/gsc-history/AnnotationsPanel";
import type { Insights } from "@/client/features/gsc-history/types";

// Fork feature (FORK-CHANGES.md): the chart's notes behind one button: the
// list and "Add note" in a menu.

export function NotesMenu({
  projectId,
  insights,
  count,
  onEdit,
}: {
  projectId: string;
  insights: Insights;
  count: number;
  onEdit: (draft: NoteDraft, anchor: NoteAnchor) => void;
}) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  // The editor opens under the button once the menu has closed.
  const anchor = (): NoteAnchor => {
    const rect = trigger.current?.getBoundingClientRect();
    return { x: rect?.left ?? 0, y: rect?.bottom ?? 0 };
  };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <button
            ref={trigger}
            type="button"
            className={`${btnClass("quiet", "sm")} shrink-0`}
          />
        }
      >
        <NotebookPen aria-hidden />
        Notes
        {count > 0 ? <span className="o-badge">{count}</span> : null}
        <ChevronDown aria-hidden />
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="w-[min(34rem,calc(100vw-2rem))] gap-2"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="o-sub-title">Notes</span>
          <Btn
            size="sm"
            icon={<Plus aria-hidden />}
            onClick={() => {
              setOpen(false);
              onEdit(
                {
                  date: insights.period.settledEnd,
                  kind: "deploy",
                  label: "",
                  url: "",
                },
                anchor(),
              );
            }}
          >
            Add note
          </Btn>
        </div>
        {count > 0 ? (
          <div className="max-h-72 overflow-y-auto">
            <NotesList
              projectId={projectId}
              annotations={insights.annotations}
              onEdit={(draft) => {
                setOpen(false);
                onEdit(draft, anchor());
              }}
            />
          </div>
        ) : (
          <p className="text-xs leading-[18px] text-(--o-ink-2)">
            Mark a deploy, a new page or a link earned elsewhere. You can also
            click a day on the chart.
          </p>
        )}
      </PopoverContent>
    </Popover>
  );
}
