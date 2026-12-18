// Fork addition (FORK-CHANGES.md): sidebar groups that fold. The groups a
// person closed are remembered in this browser; the group holding the open
// page opens again whenever a page in it is opened.
import { z } from "zod";
import { useMatchRoute, type LinkOptions } from "@tanstack/react-router";
import { useEffect, useSyncExternalStore, type ReactNode } from "react";
import { CaretRightIcon } from "@phosphor-icons/react";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/client/components/ui/collapsible";
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
} from "@/client/components/ui/sidebar";

const STORAGE_KEY = "seenly-nav-closed-groups";
const listeners = new Set<() => void>();

function readClosed(): string {
  try {
    return window.localStorage.getItem(STORAGE_KEY) ?? "[]";
  } catch {
    return "[]";
  }
}

function parseClosed(value: string) {
  try {
    return new Set(z.array(z.string()).parse(JSON.parse(value)));
  } catch {
    return new Set<string>();
  }
}

function setGroupOpen(label: string, open: boolean) {
  const closed = parseClosed(readClosed());
  if (open === !closed.has(label)) return;
  if (open) closed.delete(label);
  else closed.add(label);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify([...closed]));
  } catch {
    // Storage off (private mode): the group still folds for this page view.
  }
  listeners.forEach((notify) => notify());
}

function subscribe(notify: () => void) {
  listeners.add(notify);
  return () => listeners.delete(notify);
}

export function SidebarNavGroup({
  label,
  items,
  children,
}: {
  label: string;
  items: readonly LinkOptions[];
  children: ReactNode;
}) {
  const matchRoute = useMatchRoute();
  const closedJson = useSyncExternalStore(subscribe, readClosed, () => "[]");
  const open = !parseClosed(closedJson).has(label);
  const holdsOpenPage = items.some((item) =>
    Boolean(matchRoute({ to: item.to, params: item.params, fuzzy: true })),
  );
  useEffect(() => {
    if (holdsOpenPage) setGroupOpen(label, true);
  }, [holdsOpenPage, label]);

  if (label === "Overview")
    return <SidebarGroup className="py-1">{children}</SidebarGroup>;

  return (
    <Collapsible
      open={open}
      onOpenChange={(next) => setGroupOpen(label, next)}
      render={<SidebarGroup className="py-1" />}
    >
      <SidebarGroupLabel
        render={<CollapsibleTrigger />}
        className="group/label h-7 w-full cursor-pointer uppercase tracking-wider hover:text-sidebar-foreground"
      >
        {label}
        <CaretRightIcon
          aria-hidden
          className="ml-auto !size-3 transition-transform group-data-[panel-open]/label:rotate-90"
        />
      </SidebarGroupLabel>
      <CollapsibleContent>
        <SidebarGroupContent>{children}</SidebarGroupContent>
      </CollapsibleContent>
    </Collapsible>
  );
}
