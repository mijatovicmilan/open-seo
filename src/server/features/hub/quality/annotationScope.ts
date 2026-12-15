// Seenly growth hub, area F (Quality, fork feature, see FORK-CHANGES.md):
// a leaf module, so the Sentry connector's test can import it without the
// database.

/** The source of the mobile app's annotations (its Sentry projects' new
 *  errors, releases and spikes), kept apart from the site's "sentry" ones:
 *  the web views (page drawers, the change read, the inbox) never read
 *  them. */
export const APP_ANNOTATION_SOURCE = "sentry_app";
