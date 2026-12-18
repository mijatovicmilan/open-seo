import { keys } from "remeda";
import { z } from "zod";

export const webEvents = {
  $pageview: "Page viewed",
  website_tool_link_clicked: "Tool link clicked",
  website_tool_used: "Calculator used",
  website_tool_action: "Tool action",
  website_article_read: "Article read",
  website_web_app_clicked: "Web app clicked",
  website_download_clicked: "Download clicked",
  cta_clicked: "Signup link clicked",
  tool_used: "Tool used",
  article_read: "Reading milestone",
  gift_builder_used: "Gift builder used",
  waitlist_joined: "Waitlist joined",
} as const;
export type WebEvent = keyof typeof webEvents;
export const webEvent = z.enum(keys(webEvents));
export const journeyInput = z.object({
  projectId: z.string().min(1),
  days: z.union([z.literal(7), z.literal(28), z.literal(90)]),
  steps: z.array(webEvent).min(2).max(5),
});

const count = z.number().int().nonnegative();
const label = z
  .string()
  .max(100)
  .regex(/^[a-zA-Z0-9._-]+$/);
const retention = z
  .object({ eligible: count, retained: count })
  .refine((r) => r.retained <= r.eligible);
const week = z
  .object({
    week: z.number().int().min(1).max(4),
    eligible: count,
    retained: count,
  })
  .refine((r) => r.retained <= r.eligible);
const step = z.object({ key: label, count, eligible: count });
const usage = z.object({ platform: label, users: count, sessions: count });
// Explicit projection of the aggregate activity response. Discard recent events,
// account details, internal domains and every unrecognized field before storage.
export const activitySnapshot = z.object({
  metric: z.literal("all"),
  generatedAt: z.iso.datetime(),
  periodDays: z.union([z.literal(7), z.literal(30), z.literal(90)]),
  audience: z.object({ includesInternal: z.literal(false) }),
  trackingStartedAt: z.iso.datetime().nullable(),
  activeUsers: z.object({
    today: count,
    sevenDays: count,
    previousSevenDays: count,
    thirtyDays: count,
    period: count,
  }),
  totals: z.object({ newAccounts: count, weightsLogged: count }),
  previous: z
    .object({ activeUsers: count, newAccounts: count, weightsLogged: count })
    .nullable(),
  daily: z
    .array(
      z.object({
        date: z.iso.date(),
        activeUsers: count,
        newUsers: count,
        sessions: count,
        weights: count,
      }),
    )
    .max(90),
  funnel: z.object({ steps: z.array(step).max(8) }),
  retention: z.object({
    summary: z.array(week).max(4),
    cohorts: z
      .array(
        z.object({
          weekStart: z.iso.date(),
          size: count,
          weeks: z.array(week).max(4),
        }),
      )
      .max(16),
  }),
  adoption: z.object({
    users: count,
    reminders: count,
    goal: count,
    sharedGoal: count,
    loggedThisWeek: count,
  }),
  sharedGoals: z.object({
    funnel: z.array(step).max(12),
    invitationsCreated: count,
    invitationsAccepted: count,
  }),
  sources: z.array(
    z.object({
      source: label.nullable(),
      platform: label.nullable(),
      people: count,
      logged: count,
      weekOne: retention,
    }),
  ),
  platforms: z.array(usage),
  versions: z.array(usage.extend({ appVersion: z.string().max(60) })),
  countries: z.array(
    z.object({ country: label, users: count, sessions: count }),
  ),
});
export type ActivitySnapshot = z.infer<typeof activitySnapshot>;
