import type { HUB_SENTRY_SCOPES } from "@/shared/hubEnums";

// Seenly growth hub, area F (Quality, fork feature, see FORK-CHANGES.md):
// whose a Sentry project is, and where its annotations go. A leaf module,
// so the Sentry connector's test can import it without the database.

export type SentryScope = (typeof HUB_SENTRY_SCOPES)[number];

/** Each scope's annotation source. The backend API's and the mobile app's
 *  marks (new errors, releases, spikes) are kept apart from the site's: a
 *  backend release or an app crash is no change to a page. */
export const SENTRY_SOURCE = {
  web: "sentry",
  api: "sentry_api",
  app: "sentry_app",
} as const satisfies Record<SentryScope, string>;

/** Sources the web views (page drawers, the change read, the inbox) never
 *  read. */
export const OFF_SITE_SOURCES = [SENTRY_SOURCE.api, SENTRY_SOURCE.app];

// Sentry's platform ids of mobile and desktop apps ("react-native",
// "apple-ios", "android", "flutter", "javascript-capacitor", ...).
const APP_PLATFORM =
  /^(?:android|apple|cocoa|react-native|flutter|dart|unity|unreal|dotnet-(?:maui|xamarin)|javascript-(?:capacitor|cordova|electron)|electron|java-android)\b/;

// Sentry's platform ids of backends ("node-express", "python-django", "go",
// ...). Browser frameworks ("javascript-nextjs") and anything unknown are
// the site's.
const API_PLATFORM =
  /^(?:node|bun|deno|python|go|ruby|php|java|kotlin|dotnet|rust|elixir|perl|serverless)\b/;

/** A project's scope: a list in the settings decides it when given (the
 *  slugs named as API or app projects); left empty, the platform does. */
export function sentryProjectScope(
  project: { slug: string; platform?: string | null },
  listed: { api: string[]; app: string[] },
): SentryScope {
  const is = (list: string[], platform: RegExp) =>
    list.length > 0
      ? list.includes(project.slug)
      : platform.test(project.platform ?? "");
  if (is(listed.app, APP_PLATFORM)) return "app";
  if (is(listed.api, API_PLATFORM)) return "api";
  return "web";
}
