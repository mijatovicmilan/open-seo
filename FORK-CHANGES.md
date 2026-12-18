# Fork changes

This fork (`mijatovicmilan/open-seo`) tracks `every-app/open-seo` closely. Our
features live in our own files; upstream files are touched only to register
them. Merge upstream often. When a merge conflicts in a file below, keep
upstream's version and re-apply the marked lines (each carries a
`Fork addition (FORK-CHANGES.md)` comment).

## Our features

- **Cmd+K search** (`src/client/features/search/`): Cmd+K (Ctrl+K) opens a
  search over the project's screens, site pages, Discovery inbox, sources,
  reports and other projects, with recent picks remembered per browser.
  Mounted in `AppShell.tsx`; styles in `optic/search.css` (imported from
  `app.css`).
- **Link outreach** (`p/$projectId/outreach`): prospects, scores, angles, the
  owner's approval of each exact email (hash of recipient, subject and body),
  sending from the app over SMTP, replies, follow-ups and link checks. Ported
  from the Weight Tracker operations dashboard. MCP tools:
  `src/server/mcp/tools/outreach-tools.ts` (there is deliberately no send
  tool). One-time import from the old D1: `scripts/outreach-import-d1.ts`.
  **Scheduled sending**: approved first emails and follow-ups go out by
  themselves on the project's sending days and time (recipients' zone, e.g.
  weekdays 09:00 New York), inside a window, within the daily and weekly
  limits, re-checked before each send; paused until the owner resumes it
  (`OutreachScheduler.ts`, `src/shared/outreachSchedule.ts`, MCP tools in
  `outreach-schedule-tools.ts`, which can arrange and pause the queue but
  never send or resume). **Analytics** on the Overview tab, for 7, 28 or 90
  days against the period before (`getOutreachAnalytics`,
  `OutreachAnalytics.tsx`): emails sent, reply rate, links won and still
  live, sent and replies per day or week, the funnel, and what works by
  angle, score band or our page; a compact version is on the dashboard.
- **Search Insights** (`p/$projectId/search-insights`): daily stored Search
  Console history and the decisions it supports (what changed, near page one,
  CTR below expected, cannibalization, new pages, chart annotations). MCP
  tools: `src/server/mcp/tools/search-history-tools.ts`. Days after the
  newest day Google calls final (its `metadata.firstIncompleteDate`, stored per sync
  in `gsc_sync_state.settled_through`; three days ago before the first sync)
  are drawn as partial, and the "Include partial days" switch counts them in
  the totals and tables and draws them solid. The chart legend names the
  newest hour Google has data for on the last partial day (its hourly data,
  stored per sync in `gsc_sync_state.newest_hour`). The history syncs once a day, when the page opens on data older than 12 hours, and every 15 minutes for the partial days alone when Google has a newer hour (`refreshPartialDays`, one Search Console call per project otherwise); a sync that failed (no internet, the machine was off) is retried every 15 minutes until it works, except a revoked grant, and every day stored before Google called it final is fetched again however long the machine was off. Pages have a type, the first folder of their
  path (`src/shared/pageSection.ts`; "/tools/x" is "tools", top-level pages
  share one), shown in the page tables and used as a filter. Clicking a page
  or query opens a details panel (totals, trend, its queries or pages) with a
  button that filters the whole page to it; its chart follows the page's
  metrics, and it has its own partial-days switch that is not saved.

- **Dashboard Overview** (`p/$projectId`, Overview tab,
  `src/client/features/dashboard/overview/`): Seenly's overview first
  (`src/client/features/hub/overview/`, see the growth hub below), then
  Search Insights' metric cards
  and chart for the last 28 days (with PostHog visits and key events), small
  trend cards for rank tracking (tracked keywords in the top 10, moves in 7
  days) and AI visibility (share of answers that name the site), a "Needs
  attention" list (queries near page one, low CTR, falling pages, rank drops,
  new pages; each links to where it is handled), outreach analytics, the New
  backlinks card and site health. Everything is read from stored data; it
  replaces upstream's Search Console, Google Analytics/PostHog and New
  keywords cards.
- **GSC positions for keywords** (Saved Keywords and Rank Tracking): a
  "GSC position" column with the Search Console average position over the
  last 28 settled days (impression-weighted across pages, all countries and
  devices), the 28 days before, and clicks and impressions, for the query
  with exactly the keyword's words. Read from the stored history
  (`KeywordPositionsService`, `getKeywordGscPositions`), no DataForSEO call.
  Not shown on the public rank tracker widget.
- **Automatic DataForSEO calls switch** (Settings → DataForSEO usage, per
  organization in `dataforseo_settings`, on when there is no row): turned
  off, calls nobody started by name wait for a click. The dashboard's New
  backlinks card and Backlinks tab show the saved result, or a Load button
  (server functions take `load`); a new rank tracker asks before looking up
  suggested keywords; adding keywords (app or MCP) starts no check and no
  stats refresh; re-adding an archived domain starts no check. Searches,
  checks and refreshes a person starts still run. Shown on the DataForSEO
  usage page. Code: `src/server/features/dataforseo-usage/automaticCalls.ts`,
  `repositories/DataforseoSettingsRepository.ts`,
  `src/client/features/dataforseo-usage/LoadDataforseoPrompt.tsx`.
- **Cost prompt before an unasked lookup** (Brand Lookup, Prompt Explorer,
  Prompt Research, Keyword Research, Domain Overview, Backlinks): a lookup
  that starts from a suggestion or recent tile, a link, a search tab or a
  reopened browser tab returns only its saved result. With none saved the
  server answers `SPEND_CONFIRMATION_REQUIRED` and the page asks (with the
  cost where the page has an estimate) before it spends; Cancel goes back to
  the start screen. Pressing Search, Retry or the prompt's button lets that
  page spend for the next ten seconds, which is when its request goes out. A
  tab whose saved result ran out keeps showing its results. Only each page's
  first lookup asks: what follows it on the same page (sorting, paging, tabs,
  filters, row expansion, the automatic SERP) runs as before. On Backlinks
  the tables wait for the overview, so they buy nothing while it asks. MCP
  tools and agents call the services without `confirmed` and are not asked.
  Code: `src/client/features/dataforseo-usage/spendConfirmation.tsx`,
  `src/server/features/dataforseo-usage/spendConfirmation.ts`.
- **Lighthouse is a choice when an audit starts**: the dashboard's "Scan my
  website" and an audit's "Run again" open a dialog with a Lighthouse switch
  and what it costs before they start. The dashboard's switch starts off; Run
  again starts as the last run had it. Lighthouse is the only part of an
  audit DataForSEO charges for. Code:
  `src/client/features/audit/StartAuditDialog.tsx`.
- **DataForSEO usage** (Settings → DataForSEO usage, self-hosted only): every
  call DataForSEO charged for is logged with its reported cost, feature,
  endpoint and project (`dataforseo_calls`), including charged calls that
  failed; the page shows the account balance (free `appendix/user_data`),
  the last 30 days by feature and by endpoint and project, and the latest
  calls. The balance is also a row in the sidebar footer, asked again every
  minute, that opens this page (`DataforseoBalanceLink.tsx`). The hosted app
  bills through Autumn and logs nothing here.
- **PostHog as an analytics source** (Settings → Integrations): per project,
  Google Analytics or PostHog. An organization's PostHog personal API key is
  stored once, encrypted with `BETTER_AUTH_SECRET` (Better Auth's symmetric
  encryption, as OAuth tokens are), shown only as `phx_…abcd`, and can serve
  several projects; check, connect, replace and disconnect in the UI;
  `POSTHOG_PERSONAL_API_KEY` / `POSTHOG_HOST` in `.env` are a fallback and the
  seed for "Use the key from the server's .env". Key events (signups) are
  picked from the PostHog project's events. Every GA4 report, the organic
  overview, measurement health, search opportunities and
  the GA4 MCP tools answer from PostHog over HogQL in the GA4 shape (no
  ecommerce or new-vs-returning; users and sessions marked as estimates on
  cookieless sites). Our joins: Search Insights gets Google visits and
  key events, counted on Pacific-time days like Search Console's (cards, chart lines with the same notes, a sortable "From search to
  key events" table; labelled key events, not signups, since the hub's
  signups are `account_created` by click id); Outreach gets visits and signups per earned link (Links
  tab and prospect panel). MCP tools: `get_search_signups`,
  `get_outreach_link_traffic` (`src/server/mcp/tools/posthog-join-tools.ts`).
  Every one of those reads, and the hub's Traffic sync, leaves out crawler
  bursts (`BOT_BURST_SESSIONS` in `posthogQueries.ts`): three or more
  one-page sessions on three or more pages within 30 seconds from one OS,
  browser and window size, which a headless browser with a google.com
  referrer produces and PostHog's own bot filter lets through.
- **Bing Webmaster Tools** (Settings → Integrations): per project, one of
  the sites a Bing API key's account has verified (the site matching the
  project's domain is preselected). A key is stored once per organization,
  encrypted with `BETTER_AUTH_SECRET` like PostHog keys, shown only as
  `…abcd`, and can serve several projects; check, connect, replace and
  disconnect in the UI, no `.env` setting. Read over Bing's JSON API
  (`api.svc/json`, the protocol Bing kept when SOAP and POX were retired on
  2026-08-31). The connected card shows what Bing holds for the site (how
  far back site traffic, top queries and top pages go, and how often they
  have a row), read live. Bing's daily traffic and its top queries and pages
  are stored (`bing_daily_totals`, `bing_daily_terms`) on connect, by the
  daily `17 3 * * *` cron, and on a read when the copy is over 20 hours old;
  each sync rewrites only the days Bing returned, so history past Bing's
  six months stays. Search Insights has an All / Google / Bing switch
  (`engine` in the URL, shown once Bing is connected): All adds Bing's clicks
  and impressions to Google's on the cards (split under each), draws one
  line per engine, and lists queries and pages with both engines' numbers
  side by side; CTR and position stay Google's. Bing shows Bing's own cards,
  chart and top queries and pages. Filters Bing can't apply (page, query,
  page type, country, device) leave Bing out. The dashboard's Search cards
  and chart use the All view.
- **Seenly growth hub** (`docs/maintainers/specs/0023-growth-hub.md`): per
  project, who comes, from where and why. Every source is an optional
  connector (`src/server/features/hub/connectors/`, one file each, listed in
  `connectors/index.ts`): keys stored once per organization in
  `hub_credentials` (encrypted with `BETTER_AUTH_SECRET`, hint only, `.env`
  names as fallback), per-project state in `hub_connectors`, one runner
  (`HubRunner`, called from the 5-minute cron) whose run log `hub_runs` is
  unique per project, connector and cadence slot; freshness is the last ok
  run. Page-level data is keyed by (project, day, path) with paths from
  `src/shared/hubPath.ts`; crawlers, referrers and UTM sources classify
  through `src/shared/trafficSources.ts`. The sitemap connector keeps
  `hub_site_pages` daily. Settings → Integrations has an Attribution card
  (`AttributionSection.tsx`, `#attribution`: the `click_id` standard in
  plain words with the project's live counts from `getAttributionStatus`,
  28 days) and a Sources section (status, freshness, needs, Connect,
  Disconnect, Refresh now), each row at `#source-<id>`, scrolled to and
  highlighted when a fix link lands on it; the menu has
  a Seenly group (Discovery, Flow, Traffic, Crawlers, Index, Stores,
  Revenue, Quality), each screen showing its Connect state until a source is
  connected. The app is shown as Seenly (text wordmark, page titles).
  `HUB_DRY_OUTBOUND=1` makes IndexNow (and later Bing) submissions log
  instead of send. The sources:
  - **Crawlers** (Cloudflare): finds the zone by the project's domain (or a
    configured Zone ID), reads the zone's real `httpRequestsAdaptiveGroups`
    limits, and each hour re-reads the last three UTC days and backfills
    older days the plan keeps (31 on the Free plan; 16 days and 40
    queries per run at most, hour by hour when a day overflows a page; a
    rate-limit stop keeps what was read). Requests to the site's host (apex and www) classify through
    the registry; unknown bots that look like AI keep their own name under
    the `probably_ai` operator, everything else unknown is "Other bot",
    browsers are dropped. The screen (`crawlerOverview.ts`, styles in
    `optic/hub-crawlers.css`) shows 7 or 28 days (the Free plan's 31-day
    limit): a KPI board (requests, AI crawlers, search engines, pages
    crawled with sitemap coverage, error rate and verified share in
    points) whose requests charts stack by kind, operator or bot (top 5 +
    Other, `?by=`); changes only when the period before is stored in
    full; responses by status class per day (count or share); AI reads vs
    AI visits per operator (AI crawls against `hub_traffic_daily` AI
    Assistant sessions by operator id); bots with a sparkline, verified
    mark, error share and last seen, a click filtering the whole screen
    to the bot (`?f=bot:…`); the most crawled pages, errors and paths as
    ranked lists. Uptime monitors (operator `monitoring`) count in no
    total, chart, bot row, path, Discovery column or insight; the Bots
    panel names them in a note.
  - **Index**: `gsc_ai` copies Search Console's generativeAi scope (web,
    webMultimodal, discover) daily, site totals for 16 months and per-page
    rows; `url_inspection` queues every live site page, 20 inspections an
    hour, at most 1,000 in a rolling day, rechecks after 14/7/30 days,
    "Check again" puts a page first; `bing_index` reads GetUrlInfo per page
    (added to the Bing client) and derives indexed / crawled, no proof /
    unknown with Bing's page impressions; `bing_ai` takes Bing AI
    Performance CSV uploads (pages, queries, time series), the first
    upload switches it on. The screen: source chips under the title; a KPI
    board (indexed on Google, not indexed, Bing proven, Google AI
    impressions and Bing AI citations over 28 days); indexed against not
    indexed per day, replayed from every kept inspection
    (`indexHistory.ts`), once a week of checks exists; "Why pages aren't
    indexed" with who can fix it (Website or Google), a trend per reason
    and its pages opening their Discovery drawer; Google AI search by page
    and surface; every page's state; Bing AI citations per day, cited
    pages and grounding queries by intent and topic, and the uploads.
  - **Traffic** (`posthog_traffic`, on by default once PostHog is the
    analytics source): HogQL hourly, sessions per landing page, channel and
    source (AI assistants from the registry's referrers and `utm_source`),
    the first site event per `click_id` (any event name; the property is
    the standard) and the first `account_created` per `click_id`. First
    run backfills 90 days, later runs re-read 3. It also fills
    `hub_traffic_dims_daily` with sessions by country, device, browser, OS,
    entry referrer and `utm_source` (one HogQL read per 10 days, its own
    backfill mark). The screen: KPI board (visits, visitors, AI visits,
    clicks, signups) over the channel mix as stacked areas (counts or
    shares), then Sources (channels, AI assistants, referrers, UTM), entry
    pages, countries (list and map) and devices; a channel or country click
    filters the screen (`?f=`), cards it does not narrow say so. Signups by
    entry channel or by first or last page and CTA clicks by placement,
    with the Unknown share and why behind (i).
  - **Stores**: App Store Connect Analytics Reports (ES256 key, one ongoing
    report request per app, which Apple lets only an Admin key create once;
    detailed Discovery and Engagement plus App Downloads, re-read over 14
    days) and Google Play's store performance export by traffic source from
    the reports bucket (service account, UTF-16 CSV, newest two months)
    into `hub_store_daily`; campaigns are matched to the site page whose
    slug they carry.
  - **Revenue**: Paddle (read only, sandbox or live by key prefix; a
    sandbox key's numbers are tagged "Sandbox · test data", read from the
    connector's `testData`, on the Revenue screen, its Sources row, Data
    health, the dashboard, Flow's Paying step and the MCP flow) and
    RevenueCat (API v2 daily charts, untested without a key) write through
    one shared sync (400-day first read, then the last 7 days): new trials,
    new subscriptions, trial conversions, revenue and refunds per currency,
    and paid subscriptions active at each day's end. Stripe is one more
    reader. The Revenue range is in the URL (`?days=`).
  - **Quality**: CrUX History for the origin (all devices, phones,
    desktops) and its top pages daily (a 404 is "no field data yet"),
    rating changes become `cwv_change` annotations; Sentry hourly for the
    projects listed in its settings, issues of the last 14 days
    (`QUALITY_DAYS`, the same span on the screen) with first
    release and on-site page, and new issues, regressions, releases and
    error spikes as annotations (development builds' releases, `.dev@`,
    left out). A project is the site's frontend, the backend API's or the
    mobile app's (its platform, or the settings' API and app projects);
    the API's and the app's marks are stored under the `sentry_api` and
    `sentry_app` sources, which the page drawers, the change read and the
    insights never read (a mark left under another scope's source moves on
    the next run), and each issue keeps its `scope` (web, api or app).
    The screen shows Core Web Vitals, then the errors, Sentry issues and
    timeline of the site, the API or the app, one switch for all three.
  - **Discovery** (`src/server/features/hub/discovery/`, screen
    `DiscoveryScreen.tsx` with `src/client/features/hub/discovery/`): one
    row per site page or page seen in visits, joined from the area services
    (Index, Crawlers, GSC history and AI search, Traffic with first/last
    page signup credit, Stores campaigns), each column headed by its source
    and shown only when that source is connected; 7/28/90-day range,
    counts that filter the table (indexed, shown in Google, visited,
    signups) and problem chips, path search, clicks, impressions and
    visits against the period before, and one freshness chip per source.
    The page drawer (`?page=`, `?change=` in the URL) follows URL
    Inspection's order: verdict (reason, who can fix it, canonicals,
    sitemap, last Google crawl, Bing), search by day against the period
    before with releases marked, crawls by kind and bot, AI reads and
    visits by assistant, top queries, the flow strip, the inbox insights
    naming the page, a daily log and a change read for an annotated day: 14 and 28 days before and after
    against same-section pages, with a placebo test and a confidence. The
    `insights` connector (core, daily) runs seven rules into
    `hub_insights` by stable key (value, effort, dismiss reason added;
    AI bots reading pages no AI assistant sends visits to is one site-wide
    insight listing the pages, not one per page),
    at most 15 new a rolling week, a drop held two days, every causal claim naming two
    sources; the inbox marks new ones seen, and they can be done, snoozed
    a week, dismissed with a reason or reopened. MCP tool `page_discovery`
    (views `pages`, `page`, `inbox`, `flow`, each with freshness and app
    links); plugin version 1.0.38.
  - **Flow** (`src/server/features/hub/flow/`, server function `getFlow` in
    `src/serverFunctions/hub-flow.ts`, view `flow` of `page_discovery`):
    the eight steps from found to paying for the site or one page, 7/28/90
    days against the span before, read through the area repositories. Each
    step has its number, the share that moves on, a by-channel split where
    attributable, sources with freshness, and an empty reason with its fix.
    Clicks fall back to the PostHog key events (read live,
    `traffic/keyEventCounts.ts`) while no event ever carried `click_id`;
    a billing connector whose `testData` is set marks Paying as test data.
    Empty click and signup steps link to the Attribution card; other fixes
    link to their source's row. The site's flow also lists its top 10
    pages by visits with their own numbers (landing-page credit,
    `flowPages.ts`). Screen `p/$projectId/flow` (`FlowScreen.tsx` with
    `src/client/features/hub/flow/`, menu entry after Discovery): the
    stages as horizontal bars (`FlowStages.tsx`, `stageModel.ts`; styles in
    `optic/hub-overview.css`), each with its number, change, the share that
    moved on into it ("→ 38% ↓ 62%") and a faint ghost for what dropped
    from the stage before in the same unit; a line with the unit's name
    (pages, impressions, visits, people) where the unit changes, its (i)
    saying the share across it is a ratio, not tracked users. Paying
    converts from Signed up; Store's share is its own page views to
    downloads. A stage without its source stays in place, hatched, with
    its fix, and "—" for the shares around it. A channel switch (All, AI,
    Google, Bing, Direct, Other) recomputes the stages on the client
    (`flowView.ts`); the biggest drop ("Biggest drop: Shown → Visited")
    leads the panel. Clicking a stage opens its drawer (`StageDrawer.tsx`):
    the number and the share moving on, what dropped (the site's pages that
    stopped at the stage, from Discovery's joined rows: read but not
    indexed, indexed with no impressions, shown with no visits, visited
    with no clicks), every number, days counted, sources and notes. The
    top pages open their Discovery drawer. `?days=`, `?channel=` and
    `?step=` (the open drawer) in the URL. The header gives the range and
    the stalest source. The Discovery drawer opens with the page's flow
    as a strip (`PageFlowStrip.tsx`; a page not meant to rank shows why,
    such as "Utility page", and a partly covered range says "partial").
    The Traffic screen reads the same flow (`flowOptions`) for its clicks
    and signups, so the key-event fallback and an empty signups step read
    the same there.
  - **Dashboard overview** (`src/client/features/hub/overview/`, at the
    top of the dashboard's Overview tab, last 28 days against the 28
    before like its Search panel): one KPI board (`viz/KpiBoard`) with
    six tiles: visits, Google and Bing search clicks (impressions beside
    it), AI reads (requests from AI
    crawlers), signups, Google-indexed sitemap pages and new subscriptions
    (marked Sandbox for a billing sandbox). Numbers come from the Flow
    screen's query (`flowOptions`, 28 days, its change rule); sparklines
    and the selected tile's area chart, with the 28 days before as a grey
    line and today dashed, come from `getOverviewSeries`
    (`src/server/features/hub/flow/overviewSeries.ts`: each source's days
    as the Flow counts them). A tile without a number shows a short fix
    link, its reason behind the (i). Under it two by two breakdown cards:
    channels with their change (and AI assistants by name), top landing
    pages (and those AI assistants sent), countries and devices (PostHog
    visits from `getHubBreakdowns` once stored, Search Console clicks or
    impressions otherwise; a Map tab). Then the flow as one strip (each
    stage's number and the share into it, the biggest drop, a link to
    Flow), the inbox's three best open insights with their actions (shown
    is seen, as in Discovery), and data health: what is missing, one line
    each with its fix, then every source as a status dot, its mark, its
    name and when it synced (Sentry's row adds its new errors from `getNewErrors`),
    with Refresh now on a stale one and the long words in a title or (i).
    The Sources list uses the same
    words (`hubStatus.ts`).
  - **Hub charts** (`src/client/features/hub/viz/`, API in its `README.md`,
    styles and chart tokens `--o-chart-1..8`, `--o-chart-prev`,
    `--o-seq-1..5` in `optic/hub-viz.css`): the KPI board (tiles and the
    selected tile's trend in one panel), the area/line trend chart
    (previous period grey, unfinished days dashed, annotations), rank lists
    with share bars, countries with flags and a lazy world map (`d3-geo`,
    `topojson-client`, `world-atlas` 110m), breakdown cards, source states
    and click-to-filter in the URL (`?f=country:RS`). The dashboard's trend
    cards use its `Sparkline`. **Breakdowns**: `hub_traffic_dims_daily`
    (PostHog sessions by country, device, browser and OS per day) and
    `hub_store_territory_daily` (store metrics per territory per day), with
    writers in `breakdowns/BreakdownsRepository.ts`; `getHubBreakdowns`
    (`src/serverFunctions/hub-breakdowns.ts`) reads them and Search
    Console's stored country and device segments for a range and the one
    before. Country codes for both sides are in `src/shared/countryCodes.ts`.
  - **Source marks** (`src/client/features/hub/ServiceIcon.tsx`, styles in
    `optic/hub-crawlers.css`): where the hub only says where a number
    comes from, a source is its brand mark instead of its name: brand
    glyphs from the `simple-icons` package (CC0, only the icons used are
    imported; Bing, the sitemap, URL Inspection and the inbox use Phosphor
    glyphs), muted until pointed at, with a dot when the source is behind
    or failing. Hover, tap or Enter opens a glass note per source: its
    state, when it synced, the newest day of data and a failed run's
    message. KPI tiles carry them on their name's line (two lines per
    tile: name and marks, then the number with its change and context;
    the old source-and-age footer is gone), and the line under every hub
    screen's title is the screen's marks and when the stalest one synced
    (`SourceChips.tsx`). Names stay where they are the content (Settings →
    Integrations; the dashboard's data health adds the mark before each).

Our own files:

- `src/db/outreach.schema.ts`, `src/db/gsc-history.schema.ts` and their
  Postgres mirrors in `src/db/pg/`
- `src/server/features/outreach/`, `src/server/features/gsc-history/`
- `src/serverFunctions/outreach.ts`, `src/serverFunctions/gscHistory.ts`
- `src/shared/outreach.ts`, `src/shared/outreachSchedule.ts`, `src/shared/pageSection.ts`,
  `src/types/schemas/outreach.ts`,
  `src/types/schemas/gsc-history.ts`
- `src/client/features/outreach/`, `src/client/features/gsc-history/`,
  `src/client/styles/optic/outreach.css` (outreach angle colours, imported
  from `app.css`),
  `src/client/features/charts/` (the shared time-series chart)
- `src/routes/_app/p/$projectId/outreach.tsx`,
  `src/routes/_app/p/$projectId/search-insights.tsx`
- `scripts/outreach-import-d1.ts`
- `src/server/features/internal-cron/` (the cron endpoint for local Docker)
- `src/routes/_app/settings/agent.tsx`, `src/client/features/ai-mcp/AgentSetupContent.tsx`
  (upstream's agent setup page body, under Settings)
- `src/server/mcp/tools/outreach-schedule-tools.ts`,
  `src/server/mcp/tools/fork-tools.ts` (registers all our MCP tools)
- PostHog: `src/db/analytics-source.schema.ts` (+ `src/db/pg/` mirror),
  `src/server/features/posthog/`, `src/server/lib/posthogClient.ts`,
  `src/server/lib/posthogErrors.ts`, `src/server/lib/secretBox.ts`,
  `src/serverFunctions/analyticsSource.ts`,
  `src/types/schemas/analytics-source.ts`, `src/client/features/posthog/`,
  `src/server/mcp/tools/posthog-join-tools.ts`
- DataForSEO usage: `src/db/dataforseo-usage.schema.ts` (+ `src/db/pg/`
  mirror), `src/server/features/dataforseo-usage/`,
  `src/serverFunctions/dataforseo-usage.ts`,
  `src/client/features/dataforseo-usage/`, `src/routes/_app/settings/dataforseo.tsx`
- Growth hub: `src/db/hub-core.schema.ts`, `hub-crawlers`, `hub-index`,
  `hub-traffic`, `hub-stores`, `hub-revenue`, `hub-quality`,
  `hub-discovery` `.schema.ts` (+ `src/db/pg/` mirrors),
  `src/shared/hubConnectors.ts`, `src/shared/hubEnums.ts`,
  `src/shared/hubPath.ts`, `src/shared/trafficSources.ts`,
  `src/shared/trafficOperators.ts`,
  `src/server/features/hub/`, `src/server/lib/dryOutbound.ts`,
  `src/serverFunctions/hub.ts` and `hub-*.ts`, `src/types/schemas/hub.ts`
  and `hub-*.ts`,
  `src/client/features/hub/`, `src/client/styles/optic/hub.css`,
  `src/client/styles/optic/hub-viz.css`, `hub-discovery.css`, `hub-overview.css`,
  `src/shared/countryCodes.ts`,
  `src/routes/_app/p/$projectId/discovery.tsx`, `flow.tsx`, `crawlers.tsx`,
  `indexing.tsx`, `traffic.tsx`, `stores.tsx`, `revenue.tsx`, `quality.tsx`
- Bing: `src/db/bing.schema.ts` (+ `src/db/pg/` mirror),
  `src/server/features/bing/`, `src/server/lib/bingClient.ts`,
  `src/serverFunctions/bing.ts`, `src/types/schemas/bing.ts`,
  `src/client/features/bing/`
- Migrations `drizzle/sqlite/0048_fork_outreach_gsc.sql`, `0049_fork_gsc_segments.sql`,
  `0050_fork_outreach_schedule.sql`, `0051_fork_analytics_source.sql`,
  `0078_fork_dataforseo_usage.sql`, `0079_fork_outreach_smtp_login.sql`,
  `0080_fork_dataforseo_settings.sql`, `0081_fork_gsc_settled_through.sql`,
  `0082_fork_gsc_newest_hour.sql`, `0084_fork_bing_webmaster.sql`,
  `0085_fork_bing_daily.sql`, `0092_fork_growth_hub.sql`,
  `0093_fork_hub_breakdowns.sql` and
  `drizzle/pg/0026_fork_outreach_gsc.sql`
  … `0029_fork_analytics_source.sql`, `0056_fork_dataforseo_usage.sql`,
  `0057_fork_outreach_smtp_login.sql`, `0058_fork_dataforseo_settings.sql`,
  `0059_fork_gsc_settled_through.sql`, `0060_fork_gsc_newest_hour.sql`,
  `0062_fork_bing_webmaster.sql`, `0063_fork_bing_daily.sql`,
  `0070_fork_growth_hub.sql`, `0071_fork_hub_breakdowns.sql`, with their
  snapshots (`drizzle/sqlite/meta/0077–0087_snapshot.json`,
  `drizzle/pg/meta/0055–0065_snapshot.json`)

## Intentional edits to upstream files

| File                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Change                                                                                                                                                                                                                                                                                                                                                                                               | Why                                                                                                                                                  |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/db/schema.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Import, type and spread our schema modules; export our tables                                                                                                                                                                                                                                                                                                                                        | The provider-aware barrel is how repositories get tables                                                                                             |
| `src/db/d1/schema.ts`, `src/db/pg/schema.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | `export *` of our schema modules                                                                                                                                                                                                                                                                                                                                                                     | drizzle-kit and the D1/PG clients read these barrels                                                                                                 |
| `src/db/schema-parity.test.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Include our modules                                                                                                                                                                                                                                                                                                                                                                                  | Keeps the SQLite/Postgres parity guard covering our tables                                                                                           |
| `src/server/mcp/server.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Import `registerForkTools` and call it at the end of `registerOpenSeoTools`                                                                                                                                                                                                                                                                                                                          | MCP tool registration (also reaches the Every App catalog)                                                                                           |
| `src/server/everyapp/tools.test.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Tool count 102 + our 28 = 130                                                                                                                                                                                                                                                                                                                                                                        | Our tools are in the catalog                                                                                                                         |
| `src/server.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | One try/catch call each to `GscHistorySyncService.syncAllConnectedProjects()` and `BingSyncService.syncAllConnectedProjects()` in the daily `17 3 * * *` cron branch, and one to `refreshPartialDays()` in the 5-minute branch once per quarter hour                                                                                                                                                 | Search Console history: daily, and the partial days every 15 minutes; Bing daily                                                                     |
| `src/server.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | `scheduled` body moved into `runScheduled(cron, env)`; `OutreachScheduler.tick()` in the 5-minute branch; the `INTERNAL_CRON_PATH` route calling `runScheduled`                                                                                                                                                                                                                                      | Scheduled outreach sending; crons for local Docker                                                                                                   |
| `compose.yaml`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | The `scheduler` sidecar service                                                                                                                                                                                                                                                                                                                                                                      | Calls the internal cron endpoint every 5 minutes                                                                                                     |
| `src/client/navigation/items.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | "Search Insights" and "Outreach" items in My Site, "GSC Insights" and "Local SEO" left out; "Brand Lookup" kept in the AI Visibility group; "Agent setup" out of the AI Tools group (it links to Settings before any project exists)                                                                                                                                                                 | Navigation (owner's choices)                                                                                                                         |
| `src/routes/_app/ai.tsx`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | Now only a redirect to `/settings/agent` (keeps `?tab=skills`); its page body moved to `src/client/features/ai-mcp/AgentSetupContent.tsx`                                                                                                                                                                                                                                                            | Agent setup is per instance, so it lives in Settings (owner, 2026-11-23); when upstream changes the page, copy its body into AgentSetupContent again |
| `src/routes/_app/settings.tsx`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | "Agent setup" tab; "DataForSEO usage" tab (not on hosted)                                                                                                                                                                                                                                                                                                                                            | Agent setup and DataForSEO usage under Settings                                                                                                      |
| `src/routes/_app/p/$projectId/search-performance.tsx`                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | `beforeLoad` redirect to Search Insights (the page code stays)                                                                                                                                                                                                                                                                                                                                       | Old links and MCP URLs land on Search Insights                                                                                                       |
| `src/routes/_app/p/$projectId/local-seo.tsx`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | `beforeLoad` redirect to Rank Tracking on the layout, so tracker pages redirect too (the page code stays)                                                                                                                                                                                                                                                                                            | Local SEO is not used here (owner, 2026-11-24)                                                                                                       |
| `src/client/features/dashboard/DashboardPage.tsx`                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | `DashboardOnboarding` ("Get started" checklist) no longer rendered (the component and its test stay); the Overview tab renders our `DashboardOverview` (which shows upstream's `SiteHealthPanel`) instead of upstream's panels; `DashboardSkeleton` shows our `HubOverviewSkeleton` on the Overview tab                                                                                              | Owner's choice: the checklist is for new users; the Overview shows what the owner uses                                                               |
| `src/client/components/Sidebar.tsx`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Help & Community only in hosted mode (upstream hides SAM itself); self-hosted, the DataForSEO balance row in its place; nav groups fold (`SidebarNavGroup.tsx`), closed groups remembered per browser                                                                                                                                                                                                | Support is not used here; the balance is always in view                                                                                              |
| `src/server/features/dashboard/services/DashboardService.test.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                           | `vi.mock` of `posthogSource` returning null                                                                                                                                                                                                                                                                                                                                                          | Keeps the DB out of the test                                                                                                                         |
| `src/routeTree.gen.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Regenerated with our routes                                                                                                                                                                                                                                                                                                                                                                          | Generated by the router plugin                                                                                                                       |
| `drizzle/sqlite/meta/_journal.json`, `drizzle/pg/meta/_journal.json`                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Our twelve entries after upstream's (D1 idx 81–92, PG 59–70), file names unchanged                                                                                                                                                                                                                                                                                                                   | See "Migrations and upstream merges"                                                                                                                 |
| `src/shared/rank-tracking.ts`, `src/types/schemas/rank-tracking.ts`, `src/server/mcp/tools/create-rank-tracker.ts`, `src/client/features/rank-tracking/optic/TrackerFormFields.tsx`, `TrackerFormCost.tsx`, `TrackerFormDialog.tsx`, `PositionChart.tsx`, `src/server/features/rank-tracking/services/rankTrackingResults.ts`                                                                                                                                                                                               | Search depth capped at `MAX_SERP_DEPTH` (30), saved trackers lowered to 30 by `0094_fork_rank_depth_30`; a position past the depth (older, deeper checks) reads as not found in the tracker view; the chart axis fits older, deeper checks                                                                                                                                                           | Since 2026-12-16 Google asks for sign-in before page 4 and DataForSEO returns at most 30 results; drop when upstream handles it                      |
| `src/server/features/ga4/services/Ga4ReportingService.ts`, `Ga4OrganicOverviewService.ts`, `Ga4MeasurementHealthService.ts`                                                                                                                                                                                                                                                                                                                                                                                                 | First lines of `runReport` / `getOrganicOverview` / `getMeasurementHealth` hand PostHog projects to `PosthogReportingService`; `normalizeLimit`, `normalizeOffset`, `keyEventDiagnostics` exported                                                                                                                                                                                                   | PostHog answers in the GA4 shape                                                                                                                     |
| `src/server/features/ga4/services/SearchOpportunityService.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Time zone from the PostHog source when there is no GA4 link; `source.analyticsProvider`                                                                                                                                                                                                                                                                                                              | Search opportunities for PostHog projects                                                                                                            |
| `src/server/features/ga4/services/*.test.ts` (5 files)                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | `vi.mock` of `posthogSource` returning null                                                                                                                                                                                                                                                                                                                                                          | Their projects have no PostHog source; keeps the DB out of the tests                                                                                 |
| `src/server/features/dashboard/services/DashboardCacheService.ts` (and its test)                                                                                                                                                                                                                                                                                                                                                                                                                                            | A failed cold refresh stores its error code for the backoff (an hour for a DataForSEO billing issue, otherwise 5 minutes); a retry during the backoff throws that code instead of `RATE_LIMITED`                                                                                                                                                                                                     | Retries said "Too many requests" when DataForSEO had no balance                                                                                      |
| `src/client/features/dashboard/DashboardLinkActivity.tsx`                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `BACKLINKS_BILLING_ISSUE` renders an "Add DataForSEO credits" card without a retry button                                                                                                                                                                                                                                                                                                            | A missing balance is a setup step, not an error                                                                                                      |
| `src/server/lib/dataforseo/client.ts`, `ai-tracking-billing.ts` (and `client.test.ts`)                                                                                                                                                                                                                                                                                                                                                                                                                                      | Self-hosted calls run through `callAndLogDataforseo`                                                                                                                                                                                                                                                                                                                                                 | DataForSEO usage log                                                                                                                                 |
| `src/server/lib/gscClient.ts`, `src/server/features/gsc/services/GscService.ts` (and `GscService.test.ts`)                                                                                                                                                                                                                                                                                                                                                                                                                  | `querySearchAnalytics` also returns Google's `metadata.firstIncompleteDate`; `getPerformance` passes it on as optional `firstIncompleteDate`; `getWeeklyPerformance` and the weekly report test's client mock read `.rows`                                                                                                                                                                           | Search Insights marks partial days as Google does                                                                                                    |
| `src/server/lib/gscClient.ts` (and `gscClient.test.ts`), `src/server/lib/gscErrors.ts`, `src/server/features/google/googleOAuth.ts`                                                                                                                                                                                                                                                                                                                                                                                         | `GoogleUnreachableError` when Google's token endpoint does not answer at all; `request()` mints the token and sends the call in separate steps, and reports a call Google never answered (or that error) as `GscApiError` 503                                                                                                                                                                        | Offline (no internet, the machine asleep) is an outage the next sync retries, not a revoked grant that asks for a reconnect                          |
| `src/server/features/gsc/searchAnalytics.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | `GscPerformanceInput` also takes the `hour` dimension and `hourly_all` data state (the MCP tool's schema is unchanged)                                                                                                                                                                                                                                                                               | Search Insights reads how far a partial day goes                                                                                                     |
| `src/client/features/ai-visibility/DomainFavicon.tsx`, `src/client/features/projects/ProjectSwitcher.tsx`                                                                                                                                                                                                                                                                                                                                                                                                                   | `DomainFavicon` takes a `className` and loads the 64px icon; the project switcher shows each project's own favicon (`ProjectIcon.tsx`, `getProjectFaviconFn`, `src/server/features/projects/services/projectFavicon.ts`: read from the site's home page through the outreach page reader, kept a day in the dashboard cache), with Google's favicon service until it loads or when the site has none | Owner's choice: projects are easier to tell apart, as in Search Console                                                                              |
| `src/client/features/saved-keywords/SavedKeywordsTable.tsx`, `src/routes/_app/p/$projectId/saved.tsx`                                                                                                                                                                                                                                                                                                                                                                                                                       | "GSC position" column (the table takes `projectId` and loads positions for its rows)                                                                                                                                                                                                                                                                                                                 | GSC positions for keywords                                                                                                                           |
| `src/client/features/rank-tracking/optic/KeywordTable.tsx`, `KeywordsPanel.tsx`, `TrackerPage.tsx`, `useKeywordView.ts`, `src/types/schemas/rank-tracking-search.ts`                                                                                                                                                                                                                                                                                                                                                        | A sortable "GSC" column (`gscPosition` in the sort enum); `useKeywordView` fetches every tracked keyword's position so the sort covers all pages, and passes them down; the public widget has none                                                                                                                                                                                                   | GSC positions for keywords                                                                                                                           |
| `src/server/features/dashboard/services/DashboardSiteService.ts` (and its test), `src/serverFunctions/dashboard.ts`, `src/types/schemas/dashboard.ts`, `DashboardLinkActivity.tsx`, `DashboardBacklinks.tsx`                                                                                                                                                                                                                                                                                                                | `load` flag: without it and with automatic calls off, the saved result (`DashboardCacheService.peek`) or null and a Load button                                                                                                                                                                                                                                                                      | Automatic DataForSEO calls off                                                                                                                       |
| `src/server/features/dashboard/services/DashboardCacheService.ts` (and its test)                                                                                                                                                                                                                                                                                                                                                                                                                                            | A visit that overlaps a running load waits up to 15 seconds for its result instead of `RATE_LIMITED`; `peek`                                                                                                                                                                                                                                                                                         | A reload during a load showed "Too many requests"                                                                                                    |
| `src/serverFunctions/rank-tracking.ts`, `src/server/mcp/tools/add-rank-tracking-keywords.ts` (and `rank-tracking-management-tools.test.ts`, which mocks the switch on)                                                                                                                                                                                                                                                                                                                                                      | No auto check or stats refresh with automatic calls off, also when a new tracker copies keywords from another location                                                                                                                                                                                                                                                                               | Automatic DataForSEO calls off                                                                                                                       |
| `src/serverFunctions/domain.ts`, `src/types/schemas/domain.ts`, `src/client/features/rank-tracking/optic/SuggestionStep.tsx`                                                                                                                                                                                                                                                                                                                                                                                                | Suggestions answer null until a click (`load`) with automatic calls off                                                                                                                                                                                                                                                                                                                              | Automatic DataForSEO calls off                                                                                                                       |
| `src/shared/error-codes.ts`, `src/client/lib/error-messages.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                             | `SPEND_CONFIRMATION_REQUIRED` and its message                                                                                                                                                                                                                                                                                                                                                        | Cost prompt before an unasked lookup                                                                                                                 |
| `src/serverFunctions/ai-search.ts`, `ai-visibility.ts`, `keywords.ts`, `domain.ts`, `backlinks.ts`; `src/types/schemas/ai-search.ts`                                                                                                                                                                                                                                                                                                                                                                                        | The lookup server functions take `confirmed` and pass false when it is missing                                                                                                                                                                                                                                                                                                                       | Cost prompt before an unasked lookup                                                                                                                 |
| `brandLookup.ts`, `promptExplorer.ts`, `aiPromptResearch.ts`, `keywords/services/research/research.ts`, `DomainService.ts`, `BacklinksService.ts`, `backlinksServiceData.ts` (and the tests of all but `DomainService.ts`)                                                                                                                                                                                                                                                                                                  | `assertSpendConfirmed` where no saved result was found, before the first paid call; Prompt Explorer rethrows it instead of showing the model as failed                                                                                                                                                                                                                                               | Cost prompt before an unasked lookup                                                                                                                 |
| `BrandLookupPage.tsx`, `PromptExplorerPage.tsx`, `promptExplorerQuery.ts`, `PromptResearchPage.tsx`, `PromptResearchKeyword.tsx`, `useKeywordResearchData.ts`, `useKeywordResearchController.ts`, `KeywordResearchLayout.tsx`, `useDomainOverviewQuery.ts`, `DomainOverviewPage.tsx`, `useBacklinksPageData.ts`, `BacklinksPage.tsx`, `BacklinksLayout.tsx`                                                                                                                                                                 | Send `confirmed`, confirm on Search and Retry, show the prompt, and treat the refusal as a question, not an error; Backlinks tables wait for the overview                                                                                                                                                                                                                                            | Cost prompt before an unasked lookup                                                                                                                 |
| `src/client/features/search-tabs/SearchTabStrip.tsx`                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Its copies of the page queries send `confirmed` too, do not retry a refusal, and show no error dot for it                                                                                                                                                                                                                                                                                            | Its query options can be the ones a fetch uses                                                                                                       |
| `src/client/features/dashboard/SiteHealthPanel.tsx`, `src/client/features/audit/AuditDetail.tsx`, `src/client/features/audit/results/useRerunAudit.ts`                                                                                                                                                                                                                                                                                                                                                                      | The scan and Run again buttons open `StartAuditDialog`; the dashboard scan sends `lighthouseStrategy` (off unless switched on); `useRerunAudit` takes the chosen `lighthouse`                                                                                                                                                                                                                        | Lighthouse is a choice when an audit starts                                                                                                          |
| `src/server/features/dashboard/services/DashboardService.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                | A PostHog source counts as connected analytics                                                                                                                                                                                                                                                                                                                                                       | Dashboard card and setup step                                                                                                                        |
| Deleted: `src/client/features/dashboard/DashboardNewQueries.tsx`, `Ga4Card.tsx`, `Ga4ConnectCard.tsx`, `DashboardMetrics.tsx`, `SearchPanel.tsx`, `RankingsPanel.tsx`, `TrendLines.tsx`, `src/client/components/MetricsTable.tsx`; removed `Delta` and `Stat` (`src/client/features/dashboard/parts.tsx`), `getGa4DashboardReport` (`src/serverFunctions/ga4.ts`), `dismissDashboardGa4Card` (`src/serverFunctions/dashboard.ts`), `googlePickerPending` (`useGooglePickerResume.ts`); `DateRangeSelect` no longer exported | Only the replaced dashboard cards used them; on a merge keep them deleted and drop upstream's changes to them                                                                                                                                                                                                                                                                                        |
| `src/server/mcp/tools/google-analytics-tools.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | A sentence on PostHog in each description; "Source: PostHog" note in the text; overview lists only metrics the source has; PostHog measurement health as hosts and events                                                                                                                                                                                                                            | MCP tools explain the source                                                                                                                         |
| `src/routes/_app/p/$projectId/settings/integrations.tsx`                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `AnalyticsSourceSection` wraps the GA4 `GoogleConnectionCard`; `BingWebmasterCard` after the Search Console card                                                                                                                                                                                                                                                                                     | Source picker; Bing Webmaster Tools                                                                                                                  |
| `compose.yaml`, `.env.example`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | `POSTHOG_PERSONAL_API_KEY`, `POSTHOG_HOST`                                                                                                                                                                                                                                                                                                                                                           | Env key fallback                                                                                                                                     |
| `AGENTS.md`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Section "This fork's local Docker app"                                                                                                                                                                                                                                                                                                                                                               | Agents must run `pnpm docker:up` after changes land on main and keep the dev server off the Docker port                                              |
| `src/server.ts` (growth hub)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | `HubRunner.tick()` (logged, never rethrown) alongside the rank checks in the 5-minute branch                                                                                                                                                                                                                                                                                                         | Every hub connector on its own cadence                                                                                                               |
| `src/db/schema.ts`, `src/db/d1/schema.ts`, `src/db/pg/schema.ts`, `src/db/schema-parity.test.ts` (growth hub)                                                                                                                                                                                                                                                                                                                                                                                                               | The eight `hub-*.schema.ts` modules and their 23 tables                                                                                                                                                                                                                                                                                                                                              | Barrels and the parity guard                                                                                                                         |
| `src/client/navigation/items.ts` (growth hub)                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | The "Seenly" group: Discovery, Flow, Traffic, Crawlers, Index, Stores, Revenue, Quality                                                                                                                                                                                                                                                                                                              | Hub screens                                                                                                                                          |
| `src/routes/_app/p/$projectId/settings/integrations.tsx` (growth hub)                                                                                                                                                                                                                                                                                                                                                                                                                                                       | `SourcesSection` before the embed settings                                                                                                                                                                                                                                                                                                                                                           | Hub connectors                                                                                                                                       |
| `src/client/components/Wordmark.tsx`, `src/client/lib/pageHead.ts`, `src/routes/__root.tsx`, `src/client/styles/app.css`, `src/client/layout/AppShell.tsx`                                                                                                                                                                                                                                                                                                                                                                  | `Wordmark` renders a "Seenly" text wordmark (`optic/hub.css`); page titles end in "Seenly"; the mobile top bar says "Seenly"                                                                                                                                                                                                                                                                         | The app is shown as Seenly (display only)                                                                                                            |
| `src/server/features/indexnow/services/IndexNowService.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | `postToEngine` logs instead of sending when `HUB_DRY_OUTBOUND=1`                                                                                                                                                                                                                                                                                                                                     | No search engine is notified from a development copy                                                                                                 |
| `.env.example`, `.gitignore` (growth hub)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `HUB_DRY_OUTBOUND` and the hub's `.env` key names; `.secrets` ignored                                                                                                                                                                                                                                                                                                                                | Dev safety; local key files stay out of git                                                                                                          |
| `package.json`, `.gitignore`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | `docker:up` script (`scripts/docker-up.mjs`); `.backups/` ignored                                                                                                                                                                                                                                                                                                                                    | One command starts or updates the local Docker app with a backup first                                                                               |

## Hidden upstream features

Hidden from the menu and links, code kept so upstream merges stay easy:
GSC Insights (`search-performance`, redirects to Search Insights), Local SEO
(`local-seo`, redirects to Rank Tracking; its MCP tools and the `local-seo`
skill stay) and Help & Community (`/support`) when self-hosted. Upstream itself hides SAM from the
navigation (`/p/$projectId/sam` opens only by URL). Billing, Subscribe and
the Organization (team) tab are hosted-only upstream. Sign-in, sign-up and
password reset are untouched. Brand Lookup (dropped from upstream's menu) and
Prompt Explorer stay in the AI Visibility group.

## UI

Every screen uses Optic (`src/client/components/optic/`, rules in its
README), ours included: `PageFrame`/`PageHead`, `Panel`, `DataGrid`, `Btn`,
`Seg`, `ConfirmAction`, upstream's dashboard (`DashPanel`) and settings
(`Section`, `Row`, `Note`) pieces, and Phosphor icons. Our own styling is
Tailwind with Optic tokens (`text-(--o-ink-2)`, `text-(--o-good)`); the one
fork CSS file is `optic/outreach.css` (angle colours); series colours are `var(--chart-N)` like upstream's. Shared
fork pieces: the chart (`src/client/features/charts/`, its filter dropdown
`ChoiceMenu` is the glass Select) and the key picker `KeyChoices` in
`posthog/posthogUi.tsx` (Bing and PostHog). Search Insights reuses upstream's
GSC Insights classes (`sp-*` under `o-area-search-performance`), so check it
when upstream changes those. Never reintroduce shadcn cards, toggles or
daisyUI class names.

## Migrations and upstream merges

D1 (`wrangler d1 migrations apply`, folder `drizzle/sqlite`) tracks applied
migrations by file name; installs already have ours applied as
`0048_fork_outreach_gsc.sql` … `0051_fork_analytics_source.sql` (and
`0078_fork_dataforseo_usage.sql`, `0079_fork_outreach_smtp_login.sql`, `0080_fork_dataforseo_settings.sql`,
`0081_fork_gsc_settled_through.sql`, `0082_fork_gsc_newest_hour.sql`,
`0084_fork_bing_webmaster.sql`, `0085_fork_bing_daily.sql` and
`0092_fork_growth_hub.sql`, `0093_fork_hub_breakdowns.sql` and
`0094_fork_rank_depth_30.sql`, added after the last merge). So:

1. Never rename our SQL files. Upstream files that share a number (upstream's
   own `0048_…` and later) still apply, because the names differ.
2. In `drizzle/sqlite/meta/_journal.json` and `drizzle/pg/meta/_journal.json`
   keep upstream's entries first and ours last (renumber our `idx`, keep tag
   and `when`). Rename our snapshot files to the matching idx and chain their
   `prevId` from upstream's last snapshot. Then run
   `pnpm exec drizzle-kit generate --config drizzle/sqlite.config.ts` and
   `--config drizzle/pg.config.ts`; both must say "No schema changes". If our
   snapshot content is stale, generate once with a temporary name, keep the
   generated snapshot as our last one and delete the generated SQL.
3. Check `wrangler d1 migrations apply DB --local` on an empty database and on
   a copy of the Docker database (row counts unchanged).
4. Postgres (drizzle migrator) applies by journal order and timestamp; on a
   Postgres install apply newly merged upstream migrations before ours.

Last merge: upstream `e00d5d6a` (v0.1.35) on 2026-12-15 (D1 upstream through
0080, ours idx 81–91; PG upstream through 0058, ours idx 59–69). Added since:
`0092_fork_growth_hub` (D1 idx 92) and `0070_fork_growth_hub` (PG idx 70),
`0093_fork_hub_breakdowns` (D1 idx 93) and `0071_fork_hub_breakdowns` (PG idx
71,
`0094_fork_rank_depth_30` (D1 idx 94) and `0072_fork_rank_depth_30` (PG idx
72).

## Running it

- SMTP user and password for sending from the app are set per project in
  Outreach → Settings. The password is stored encrypted with
  `BETTER_AUTH_SECRET` (like PostHog keys) and never returned; if that secret
  changes, enter the password again.
- We run upstream's legacy Docker setup (root `compose.yaml`, image built from
  `deploy/docker/Dockerfile`). Start or update it with `pnpm docker:up`
  (`scripts/docker-up.mjs`): it backs up the `open_seo_data` volume (starting
  a stopped container first) to
  `.backups/`, applies the migrations to a copy of its database and stops if
  any table loses rows, rebuilds `open-seo:local`, recreates the container
  (whose entrypoint applies the migrations) and waits until it is healthy.
  The dev server runs on another port (`pnpm dev --port 3102`). Upstream's new standalone setup (`deploy/standalone/`,
  celld) has a one-way import that carries only upstream's tables, not ours;
  moving to it needs its own plan.
- The legacy Docker setup runs `vite preview`, where Cloudflare crons do not fire.
  The `scheduler` service in `compose.yaml` calls `POST /api/internal/cron`
  every 5 minutes (and the daily job once a day) with
  `Authorization: Bearer $OPENSEO_CRON_SECRET`; set that value in `.env` (at
  least 24 characters, e.g. `openssl rand -hex 32`). Without it the endpoint
  answers 404 and the sidecar stays idle.
- `OUTREACH_MAIL_TRANSPORT=log` turns sending into logging only (recipient and
  Message-ID), for checking the scheduler without sending any email.
