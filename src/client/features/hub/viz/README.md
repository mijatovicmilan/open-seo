# Hub charts (`src/client/features/hub/viz/`)

Shared parts for the Seenly hub screens (fork feature, see FORK-CHANGES.md).
Styles are in `src/client/styles/optic/hub-viz.css`; build screens from these
and Optic, not from new one-off charts.

## Screen skeleton

```
PageHead (title, range Seg 7/28/90, compare text)
FilterChips                      only while filters are applied
KpiBoard                         one Panel: 4–6 tiles + the selected tile's trend
<div className="o-viz-grid">     2 columns, 1 under 1100px
  BreakdownCard × 2–4            RankList / CountryList / WorldMap per tab
</div>
secondary panels (tables, funnels)
```

## Tokens

- Series: `var(--o-chart-1)` … `--o-chart-8` in this fixed order (blue,
  orange, aqua, yellow, magenta, green, violet, red); `--o-chart-other` for
  "Other". Keep one entity on one colour across screens. At most 5 series.
- `--o-chart-prev` (previous period), `--o-chart-good|warn|bad`,
  `--o-chart-grid`, `--o-chart-cursor`.
- Map scale `--o-seq-1` … `--o-seq-5` (low → high), `--o-seq-none`.
- Rank bars `--o-viz-bar`, `--o-viz-bar-on`.

## Components

**`KpiBoard`** `{ tiles: KpiTile[]; compareText; selected?; onSelect?; chartHeight? = 260; label?; children? }`.
`KpiTile`: `id, label, value: number | null, format?, delta?: { current, previous, better: "up"|"down"|"none", partial? }, change?: ReactNode, compareText?, spark?: number[], color?, info?: ReactNode, source?: ReactNode, state?: "ok"|"loading"|"notConnected"|"noData", cta?: { label, href }, reason?, trend?: TrendChartProps`.
A tile is two lines: its name, (i) and, at the end, `source` (the hub's
`ServiceIcon` marks, whose note says how fresh the data is); then the number
with its change and `compareText` (or a tile's own context: "of 52 in
sitemap") on one baseline. A tile narrower than 200px of content keeps the
change beside the number and puts the context on a line under it, decided by
width alone so a loading tile is as tall as a loaded one. `change` replaces
the `Delta` (a rate's points). A tile is selectable (button, `aria-pressed`)
when it has `trend` and state ok; when only some tiles are, the selectable
ones without a sparkline show a small chart mark. When any tile has a
`spark`, every tile holds the sparkline's row (a loading tile can pass `[]`).
`KpiTileBody` renders one tile's content for a board with its own chart.

```tsx
<KpiBoard
  compareText="vs prior 28d"
  tiles={[
    {
      id: "visitors",
      label: "Visitors",
      value: 9812,
      delta: { current: 9812, previous: 8200, better: "up" },
      source: marksOf(sources, "posthog_traffic"),
      info: "People per day, summed.",
      trend: {
        points,
        series: [{ key: "v", label: "Visitors", color: "var(--o-chart-1)" }],
        previousLabel: "Previous 28 days",
      },
    },
    {
      id: "mrr",
      label: "MRR",
      value: null,
      state: "notConnected",
      cta: {
        label: "Connect RevenueCat",
        href: `/p/${projectId}/settings/integrations#source-revenuecat`,
      },
    },
  ]}
/>
```

**`TrendChart`** `{ points: TrendPoint[]; series: TrendSeries[]; kind? = "area"|"line"; stacked?; percent?; format? = fmtCount; better? = "up"; previousLabel?; annotations?: { date, label }[]; height? = 260; loading?; empty?; label? }`.
`TrendPoint`: `{ date: "YYYY-MM-DD", values: Record<seriesKey, number|null>, previous?: number|null, partial?: boolean, tick?, label? }`.
`previous` is the previous period's total at the same position (grey line);
`partial` points are drawn dashed; `percent` stacks shares of 100% and hides
the previous line. Stacked, each series outlines only its own band (no edge
where its band is 0). Draws its own legend.

```tsx
<TrendChart
  stacked
  points={days}
  series={channels}
  previousLabel="Previous 28 days"
  annotations={[{ date: "2026-12-02", label: "Release 2.4" }]}
/>
```

**`RankList`** `{ rows: { key, label, icon?, value, sub? }[]; format?; labelHead?; valueHead?; limit? = 8; onSelect?(key); selectedKey?; title?; empty?; loading? }`.
Sorted by value; share % on hover; "View all N" opens a dialog with search.

```tsx
<RankList
  labelHead="Page"
  valueHead="Visitors"
  rows={pages}
  onSelect={(key) => filters.toggle("page", key)}
  selectedKey={filters.get("page")}
/>
```

**`CountryList`**: RankList with `rows: { code /* ISO-2, "" = unknown */, value, sub? }[]`
(flag + English name). Also exports `CountryFlag({ code })` and `countryLabel(code)`.

**`WorldMap`** `{ rows: { code, value }[]; format?; valueLabel? = "Visits"; onSelect?(code) }`.
Lazy: its code and the ~100 KB topology load when it first renders. Prefer
rates or shares over raw counts.

**`BreakdownCard`** `{ title; tabs: { id, label, content: ReactNode }[]; initialTab?; actions? }`.
Only the chosen tab is mounted.

```tsx
<BreakdownCard
  title="Countries"
  tabs={[
    {
      id: "list",
      label: "Countries",
      content: <CountryList rows={rows} valueHead="Visitors" />,
    },
    { id: "map", label: "Map", content: <WorldMap rows={rows} /> },
  ]}
/>
```

**`SourceState`** `{ kind: "notConnected"|"syncing"|"tooLittleData"|"sandbox"|"stale"; source; title?; children?; action?: { label, href? | onClick?, pending? }; compact? }`.
One look in the place of missing content; notConnected's action is primary.

**`Sparkline`** `{ points: (number|null)[]; color?; fill?; className? }` (128 × 40 by default).

**`Delta`** `{ delta: DeltaInput }`: arrow + change, the hub rule from
`flowView.changeOf` (difference when previous < 20, else whole %), green or red
by `better`, grey when `partial` or `better: "none"`.

**Channels** (`channels.ts`): the visit channels as every screen names and
colours them, keyed by PostHog's `$channel_type` (AI assistants split out):
`channelLabel("Organic Search")` → "Search", `channelColor(channel)`,
`CHANNEL_COLORS` (stack order), `OTHER_CHANNEL`, `OTHER_COLOR`.

**Numbers** (`format.ts`): `fmtCount` (9,812 · 12.3K), `fmtPercent(0..1)`
(4.2%, 38%), `fmtShare(part, whole)`, `fmtDay("2026-12-14")` → "Dec 14".

## Filters in the URL

`?f=country:RS,channel:ai`: one value per field, values URI-encoded. The route
opts in by adding `f: hubFilterParam` to its search schema; the screen gets
`f` and a setter:

```tsx
const filters = useHubFilters(
  f,
  (next) => navigate({ search: (s) => ({ ...s, f: next }) }),
  ["country", "channel"] as const,
);
<FilterChips
  filters={filters.filters}
  names={{ country: "Country", channel: "Channel" }}
  format={(field, v) => (field === "country" ? countryLabel(v) : v)}
  onRemove={filters.remove}
  onClear={filters.clear}
/>;
```

`filters.get(field)`, `toggle(field, value)` (a second click removes),
`remove(field)`, `clear()`. Server functions that should honour a filter take
it as their own typed input.

## Data: `getHubBreakdowns`

`hubBreakdownsOptions(projectId, days: 7 | 28 | 90)` (`../breakdownsQueries.ts`) →

```ts
{
  days,
  visits: {               // PostHog, hub_traffic_dims_daily, days in its zone ending today
    timeZone,
    periods: { current: { start, end }, previous: { start, end } },
    country, device, browser, os: Row[],   // [] when nothing is stored
  },
  search: {               // Search Console segments, ending at Google's newest final day
    periods: { current, previous } | null, // null before the first sync
    country, device: SearchRow[],
  },
}
Row       = { key, current: { sessions, visitors }, previous: { sessions, visitors } }
SearchRow = { key, current: { clicks, impressions }, previous: { clicks, impressions } }
```

Rows are sorted by the current sessions or clicks. Country keys are ISO-2 upper
case and `""` is unknown; device keys are as the source sends them (Search
Console: `desktop`, `mobile`, `tablet`). Visitors are summed per day.

Writers for the syncs (`BreakdownsRepository`, server):
`replaceTrafficDims(projectId, rows: { date, dimension, value, sessions, visitors }[], { start, end })` and
`replaceStoreTerritories(projectId, store, rows: { date, territory, impressions, pageViews, downloads }[], { start, end })`;
each replaces the inclusive day range in one batch.
