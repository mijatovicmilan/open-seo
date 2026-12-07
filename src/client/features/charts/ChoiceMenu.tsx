import type { ReactNode } from "react";
import { cn } from "cn";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/client/components/ui/select";

// A filter dropdown for the fork's chart pages: the shared Select, which
// Optic finishes as glass. A filter that narrows the data is tinted with
// the accent, so a narrowed view is plain at a glance.

type ChoiceOption<T extends string> = {
  value: T;
  label: string;
  /** Tertiary text on the right ("253", "auto"). */
  hint?: string;
};

export function ChoiceMenu<T extends string>({
  label,
  value,
  options,
  onChange,
  display,
  narrowed = false,
}: {
  /** Accessible name. */
  label: string;
  value: T;
  options: Array<ChoiceOption<T>>;
  onChange: (value: T) => void;
  /** Trigger text; defaults to the selected option's label. */
  display?: ReactNode;
  /** Tint the trigger when this filter narrows the data. */
  narrowed?: boolean;
}) {
  const selected = options.find((option) => option.value === value);
  return (
    <Select
      value={value}
      onValueChange={(next) => {
        const picked = options.find((option) => option.value === next);
        if (picked) onChange(picked.value);
      }}
    >
      <SelectTrigger
        aria-label={label}
        className={cn(
          "max-w-full",
          narrowed &&
            "bg-(--o-accent-tint)! text-(--o-accent-text) shadow-[inset_0_0_0_1px_var(--o-accent-line)]!",
        )}
      >
        <SelectValue className="truncate">
          {() => display ?? selected?.label ?? label}
        </SelectValue>
      </SelectTrigger>
      <SelectContent alignItemWithTrigger={false} align="start">
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            <span className="min-w-0 flex-1 truncate">{option.label}</span>
            {option.hint ? (
              <span className="text-xs tabular-nums text-(--o-ink-3)">
                {option.hint}
              </span>
            ) : null}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
