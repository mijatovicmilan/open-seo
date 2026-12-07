import { useState } from "react";
import {
  CalendarBlankIcon as CalendarRange,
  XIcon as X,
} from "@phosphor-icons/react";
import { Btn, Seg, Spinner, Switch } from "@/client/components/optic";
import { Input } from "@/client/components/ui/input";
import { ChoiceMenu } from "@/client/features/charts/ChoiceMenu";
import { countryName } from "@/client/features/gsc-history/countryNames";
import type { Granularity } from "@/client/features/gsc-history/searchSeries";
import { sectionLabel } from "@/shared/pageSection";
import type {
  SearchInsightsCompare,
  SearchInsightsRange,
} from "@/types/schemas/gsc-history";

// The page's scope as upstream's glass scope bar (`sp-scope`, styled by the
// search-performance area): the period, the comparison and granularity, the
// filters, and the filters in use as chips under it.

const RANGE_LABELS: Array<{ value: SearchInsightsRange; label: string }> = [
  { value: "7d", label: "7d" },
  { value: "28d", label: "28d" },
  { value: "3m", label: "3m" },
  { value: "6m", label: "6m" },
  { value: "12m", label: "12m" },
  { value: "16m", label: "16m" },
  { value: "custom", label: "Custom" },
];

const COMPARE_OPTIONS: Array<{ value: SearchInsightsCompare; label: string }> =
  [
    { value: "previous", label: "vs previous period" },
    { value: "year", label: "vs a year earlier" },
    { value: "none", label: "No comparison" },
  ];

type Device = "desktop" | "mobile" | "tablet";

const DEVICE_OPTIONS: Array<{ value: Device; label: string }> = [
  { value: "desktop", label: "Desktop" },
  { value: "mobile", label: "Mobile" },
  { value: "tablet", label: "Tablet" },
];

const GRANULARITY_LABELS: Array<{ value: Granularity; label: string }> = [
  { value: "auto", label: "Auto" },
  { value: "day", label: "By day" },
  { value: "week", label: "By week" },
  { value: "month", label: "By month" },
];

const ALL = "all";

type FilterKey = "page" | "query" | "section" | "country" | "device";

type ControlsPatch = {
  range?: SearchInsightsRange;
  start?: string;
  end?: string;
  compare?: SearchInsightsCompare;
  fresh?: boolean;
  gran?: Granularity;
  page?: string;
  query?: string;
  country?: string;
  device?: Device;
  section?: string;
};

// Controls in the bar are 40px, like the bar's period buttons.
const BAR_FIELDS =
  "[&_[data-slot=select-trigger]]:h-(--o-h-lg)! [&_[data-slot=select-trigger]]:min-h-(--o-h-lg)! [&_[data-slot=input]]:h-(--o-h-lg)! [&_[data-slot=input]]:min-h-(--o-h-lg)!";

export function InsightsControls({
  range,
  start,
  end,
  compare,
  fresh,
  granularity,
  resolvedGranularity,
  bounds,
  page,
  query,
  country,
  device,
  countries,
  section,
  sections,
  fetching,
  onChange,
}: {
  range: SearchInsightsRange;
  start?: string;
  end?: string;
  compare: SearchInsightsCompare;
  fresh: boolean;
  granularity: Granularity;
  resolvedGranularity: "day" | "week" | "month";
  bounds: { oldest: string | null; newest: string | null };
  page?: string;
  query?: string;
  country?: string;
  device?: Device;
  countries: Array<{ country: string; impressions: number }>;
  section?: string;
  sections: Array<{ section: string; impressions: number }>;
  /** A refetch with data on screen. */
  fetching: boolean;
  onChange: (patch: ControlsPatch) => void;
}) {
  const [draftStart, setDraftStart] = useState(start ?? "");
  const [draftEnd, setDraftEnd] = useState(end ?? "");
  const [editing, setEditing] = useState(false);
  const showCustom = range === "custom" || editing;
  const resolvedLabel =
    GRANULARITY_LABELS.find((item) => item.value === resolvedGranularity)
      ?.label ?? resolvedGranularity;
  const countryOptions = [
    { value: ALL, label: "All countries" },
    ...(country && !countries.some((row) => row.country === country)
      ? [{ value: country, label: countryName(country) }]
      : []),
    ...countries.map((row) => ({
      value: row.country,
      label: countryName(row.country),
      hint: row.impressions.toLocaleString("en-US"),
    })),
  ];

  // Fork addition (FORK-CHANGES.md): page types, see src/shared/pageSection.ts.
  const sectionOptions = [
    { value: ALL, label: "All page types" },
    ...(section && !sections.some((row) => row.section === section)
      ? [{ value: section, label: sectionLabel(section) }]
      : []),
    ...sections.map((row) => ({
      value: row.section,
      label: sectionLabel(row.section),
      hint: row.impressions.toLocaleString("en-US"),
    })),
  ];

  return (
    <>
      <div
        className={`sp-scope o-lens o-thick o-cast flex-wrap ${BAR_FIELDS}`}
        data-glass="bar"
      >
        <Seg
          label="Period"
          options={RANGE_LABELS}
          value={showCustom ? "custom" : range}
          onChange={(value) => {
            if (value === "custom") {
              setDraftStart(start ?? bounds.oldest ?? "");
              setDraftEnd(end ?? bounds.newest ?? "");
              setEditing(true);
              return;
            }
            setEditing(false);
            onChange({ range: value, start: undefined, end: undefined });
          }}
        />
        {showCustom ? (
          <form
            className="flex flex-wrap items-center gap-1.5 pl-1"
            onSubmit={(event) => {
              event.preventDefault();
              if (!draftStart || !draftEnd) return;
              setEditing(false);
              onChange({ range: "custom", start: draftStart, end: draftEnd });
            }}
          >
            <CalendarRange
              aria-hidden
              className="size-4 shrink-0 text-(--o-ink-3)"
            />
            <Input
              type="date"
              className="w-38"
              value={draftStart}
              min={bounds.oldest ?? undefined}
              max={bounds.newest ?? undefined}
              onChange={(event) => setDraftStart(event.target.value)}
              aria-label="From"
            />
            <span className="text-xs text-(--o-ink-3)">to</span>
            <Input
              type="date"
              className="w-38"
              value={draftEnd}
              min={bounds.oldest ?? undefined}
              max={bounds.newest ?? undefined}
              onChange={(event) => setDraftEnd(event.target.value)}
              aria-label="To"
            />
            <Btn type="submit" variant="primary" size="lg">
              Apply
            </Btn>
            {range !== "custom" ? (
              <Btn variant="quiet" size="lg" onClick={() => setEditing(false)}>
                Cancel
              </Btn>
            ) : null}
          </form>
        ) : null}
        <span className="o-vsep" aria-hidden />
        <div className="sp-chips">
          <ChoiceMenu
            label="Compare with"
            value={compare}
            options={COMPARE_OPTIONS}
            onChange={(value) => onChange({ compare: value })}
          />
          <ChoiceMenu
            label="Granularity"
            value={granularity}
            display={
              granularity === "auto" ? (
                <>
                  {resolvedLabel}{" "}
                  <span className="text-(--o-ink-3)">· auto</span>
                </>
              ) : undefined
            }
            options={GRANULARITY_LABELS.map((item) =>
              item.value === "auto"
                ? { ...item, label: "Auto", hint: resolvedLabel }
                : item,
            )}
            onChange={(value) => onChange({ gran: value })}
          />
          <ChoiceMenu
            label="Country"
            value={country ?? ALL}
            options={countryOptions}
            narrowed={Boolean(country)}
            display={country ? countryName(country) : "All countries"}
            onChange={(value) =>
              onChange({ country: value === ALL ? undefined : value })
            }
          />
          <ChoiceMenu
            label="Device"
            value={device ?? ALL}
            options={[{ value: ALL, label: "All devices" }, ...DEVICE_OPTIONS]}
            narrowed={Boolean(device)}
            onChange={(value) =>
              onChange({
                device: DEVICE_OPTIONS.find((option) => option.value === value)
                  ?.value,
              })
            }
          />
          <ChoiceMenu
            label="Page type"
            value={section ?? ALL}
            options={sectionOptions}
            narrowed={Boolean(section)}
            display={section ? sectionLabel(section) : "All page types"}
            onChange={(value) =>
              onChange({ section: value === ALL ? undefined : value })
            }
          />
          {/* Fork addition (FORK-CHANGES.md): count the partial days too. */}
          <label className="inline-flex h-(--o-h-lg) cursor-pointer items-center gap-2.5 px-2.5 text-xs whitespace-nowrap text-(--o-ink-2)">
            <Switch
              checked={fresh}
              onCheckedChange={(next) => onChange({ fresh: next })}
            />
            Include partial days
          </label>
        </div>
        <span className="o-grow" />
        <span className="sp-scope-end">
          {fetching ? <Spinner label="Updating the insights" /> : null}
        </span>
      </div>
      <FilterChips
        page={page}
        query={query}
        section={section}
        country={country}
        device={device}
        onClear={(key) => onChange({ [key]: undefined })}
      />
    </>
  );
}

function FilterChips({
  page,
  query,
  section,
  country,
  device,
  onClear,
}: {
  page?: string;
  query?: string;
  section?: string;
  country?: string;
  device?: Device;
  onClear: (key: FilterKey) => void;
}) {
  if (!page && !query && !section && !country && !device) return null;
  const chip = (key: FilterKey, label: string, value: string) => (
    <span className="o-chip max-w-full">
      <span className="flex min-w-0 items-center gap-1 pr-1">
        <span className="o-k">{label}</span>
        <span className="max-w-56 min-w-0 truncate" title={value}>
          {value}
        </span>
      </span>
      <button
        type="button"
        className="o-x"
        aria-label={`Clear ${label.toLowerCase()} filter`}
        onClick={() => onClear(key)}
      >
        <X aria-hidden />
      </button>
    </span>
  );
  let path = page ?? "";
  try {
    path = page ? new URL(page).pathname || "/" : "";
  } catch {
    path = page ?? "";
  }
  return (
    <div className="flex flex-wrap items-center gap-1.5 px-1 pt-2.5">
      <span className="mr-1 text-xs text-(--o-ink-2)">Filtered to</span>
      {page ? chip("page", "Page", path) : null}
      {query ? chip("query", "Query", query) : null}
      {section ? chip("section", "Type", sectionLabel(section)) : null}
      {country ? chip("country", "Country", countryName(country)) : null}
      {device
        ? chip(
            "device",
            "Device",
            DEVICE_OPTIONS.find((option) => option.value === device)?.label ??
              device,
          )
        : null}
    </div>
  );
}
