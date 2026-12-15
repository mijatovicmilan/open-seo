# Growth hub (Seenly)

## Status

Accepted. A fork feature. Builds on the Search Console history sync, the PostHog analytics source, the Bing Webmaster Tools connection and IndexNow (`specs/0016-indexnow.md`).

## What it does

- Per project, it shows who comes to the site, from where and why: people (by channel, with AI assistants as a channel of their own), crawlers (search engines, AI training, AI search, AI assistants fetching for a user), search engines' index state, app store visits, revenue, and site quality.
- Every source is an optional connector. A project connects only the sources it uses. A screen whose sources are not connected shows a Connect message that says what the source gives and what is missing, never an empty table.
- The screens are Discovery (one view of every page, with a drawer showing the page's timeline, and an inbox of insights), Traffic, Crawlers, Index (Google and Bing), Stores, Revenue and Quality. Settings → Integrations has a Sources section listing every connector with its status, when it last synced, what it still needs, Connect, Disconnect and Refresh now.
- Keys are stored once per organization and reused by its projects. A key in the server's `.env` can stand in for a stored one.
- The app is shown as Seenly. Only the displayed name changes.

## How it works

**One join key.** Everything page-level is stored by project, day and normalized path. The path is the URL's path only: no scheme, host, query or fragment, no trailing slash except for the root, `index.html` folded into its folder, repeated slashes collapsed, percent escapes in upper case, letter case kept. Every source writes paths through the same function, so a page from a sitemap, a crawler log, a search console and an analytics tool lands on the same key. A day is the source's own reporting day (UTC for crawl logs, Pacific for Search Console, the analytics project's zone for visits); the screens say so where it matters.

**A source registry.** One record per operator (Google, Microsoft, OpenAI, Anthropic, Perplexity, Apple, Meta, ByteDance, Common Crawl, DuckDuckGo, Yandex, You.com, Mistral and others): the user agents it crawls with and the role of each (training, AI search, user fetch, search engine, undeclared), the referrer hosts its assistants send visitors from, and the `utm_source` values its links carry. Crawl logs, visits and attribution all classify through it, so "OpenAI" means the same thing on every screen. Two operators are not in any list: "Other bots" (a bot no record claims) and "probably AI", an unknown bot that Cloudflare files under an AI category or whose user agent carries an AI hint; it keeps its own name and is shown as unconfirmed. Uptime monitors (Better Stack, Sentry) have a record of their own so they don't count as unknown bots, and no page-level crawler number or insight counts them. It is seeded from openly licensed lists (ai.robots.txt and crawler-user-agents, MIT; Matomo's AI assistant list, CC0) and the operators' own crawler pages.

**Connectors.** Each connector declares its key (which fields, which `.env` names stand in for them), its settings (with a schema), what else it needs (a Search Console connection, a domain), its cadence, and a run function. The framework works out what is missing, stores keys encrypted with the server secret (as OAuth tokens are) and shows only their last four characters. A connector is on when the project switched it on; a few (the sitemap) are on by default.

**One runner and a run log.** The existing 5-minute cron calls one runner. Each cadence names the slot a run belongs to (the hour, the day, the 5-minute tick), and the run log is unique per project, connector and slot, so a slot runs once however often the cron fires or retries. A tick starts a bounded number of runs; the rest run on the next ticks, which spreads the hour's work. Every run is logged with its outcome, rows written, the newest day the source had and its error. Freshness is the last successful run. Refresh now is a run in its own slot.

Cadences follow each source's limits: crawl logs hourly, re-reading the last three days because the provider's counts settle and backfilling older days its plan keeps; visits and revenue hourly (revenue re-reads the last week); Sentry hourly; Google's AI search figures daily; URL Inspection 20 URLs an hour, at most 1,000 in a rolling day, rechecking each page after 7 to 30 days; Bing's index state, app stores and Chrome UX Report daily; sitemaps daily; Bing's AI performance on upload, since Bing offers it only as a CSV export.

**Stored as aggregates.** Crawl logs are stored as daily counts per page, crawler, verified flag and status class, never as raw requests. Visits are daily sessions and visitors per landing page and channel. Store and revenue figures are daily per source, campaign and currency. URL Inspection results are kept as a history, so the page timeline can show when a page was indexed. Bing's index state per page has three values, derived from Bing's URL info and its stored page impressions: impressions prove a page is indexed, a crawl without impressions is "crawled, no proof", anything else is unknown.

**Revenue providers.** Each billing connector only says how to read its days for a range (new trials, new subscriptions, trial conversions, revenue and refunds per currency, and paid subscriptions active at the day's end where the provider says); one shared run reads a long history first and the last week after that, and replaces those days. Paddle and RevenueCat are readers today; Stripe is one more reader.

**Annotations.** Chart marks are rows with a source, a kind and a severity: Sentry's `release`, `error_new`, `error_regression` and `error_spike`, and the Chrome UX Report's `cwv_change` when a Core Web Vitals rating changes. Each is unique per source and external id, so a sync updates it in place. The Sentry connector's settings are the organization slug and the list of Sentry projects that belong to the site. Each project is the website's or the mobile app's, from its Sentry platform unless the settings name the app projects; the app's releases and crashes are marked under a source of their own, so they show in the app's views and never as site-wide events on a web page or in a change read. Releases of development builds are left out.

**Attribution.** The standard is a `click_id` property, not an event name: the first site event that carries one is the click (a site can reuse its own click event, such as `cta_clicked` or `website_web_app_clicked`), with the placement, and the app sends `account_created` with the same click id. The account's distinct id is the project's pseudonymous analytics subject id, never a user id; an account without a click id counts once per subject, as Unknown. The first account per click id counts, and only when its click is at most 7 days older. The click's page gets last-page credit and the session's landing page first-page credit. The rules are applied when reading, so they can change without a backfill.

**Discovery.** One row per page: every page the sitemap lists plus every page people landed on, joined by path from the area services rather than from copies of their data. Each column names its source and appears only when that source is connected. Freshness is the stalest source in the view, since a joined row is only as current as its oldest part. A page's drawer is addressed by the URL, so it can be linked to; it shows the page's days (crawls, index changes, search and AI impressions, visits by channel, clicks and signups, annotations).

**Change read.** For an annotated day, the page's daily average in the 14 and 28 days after is compared with the same span before, and set against comparable pages: the same site section, minus pages with their own annotation near that day. The effect is the page's change beyond the comparable pages' change (a difference in differences). A placebo test asks how many comparable pages moved as much on their own. Confidence starts high and is lowered by few comparable pages, a large placebo share, little volume, the two windows disagreeing, or a window still running; with nothing before the change, or comparable pages that lost everything after, there is no read.

**Insights.** A daily connector runs the rules over the same join: AI crawlers read a page nobody reached from an AI assistant; Google does not index a page, with the reason and its fix; Bing indexes a page Google does not; crawlers got errors on a sitemap page; a page is losing search clicks (with an annotation as the likely cause when one fits); a page converts but gets little traffic; a sitemap page no source has ever seen. The inbox keeps one row per stable key (kind and subject). Re-running the rules updates that row instead of adding another, so the owner's choice (done, dismissed with a reason, snoozed for a week) survives the next run; a cleared condition is marked resolved if the owner had acted and withdrawn if not, rather than deleted. Every insight names its evidence, and one that claims a cause names at least two sources. A drop must hold for two days and pass a minimum size before it is reported. At most 15 new ones are shown in a rolling week, best value per effort first, whatever the owner did with them; the rest wait for the next week's slots. One nobody looked at for 14 days expires.

**Outbound safety.** One switch makes actions that write to other services (IndexNow and Bing URL submissions) log what they would send instead of sending it, so a development copy never notifies search engines.

## Alternatives considered

- Reading every source live on each page view: several providers are rate limited or slow, crawl logs and URL Inspection results expire at the source, and a joined per-page view would need every source to answer at once.
- Storing raw crawl requests: far more rows for no extra answer; every screen asks per page, per day and per crawler.
- One table for all metrics (source, metric, value): looser to write, but every screen and every join would need to know each source's metric names, and the database could not check them.
- A separate cron per source: each would need its own trigger and its own "already ran" bookkeeping; one runner with slots gives the same cadences and one run log.
- A key per project: the same Cloudflare or RevenueCat account usually serves several projects, and replacing a key would mean doing it in each.
- A crawler list maintained by hand from scratch: the open lists already track new agents, and their licences allow reuse.
- Matching paths case-insensitively: servers treat case as significant, and folding it would merge distinct pages.
- Comparing a page only with its own past for a change read: sitewide seasonality and algorithm updates would be credited to the change. Comparing with the whole site instead of its section mixes page types that move differently.
- Sending every finding to the inbox: a small site already has dozens of pages AI crawlers read; without a weekly cap and a value-per-effort order the inbox is a list nobody reads.

## Not in scope

Writing to any source other than the outbound actions above, raw log storage, per-visitor journeys, and revenue attribution to pages.
