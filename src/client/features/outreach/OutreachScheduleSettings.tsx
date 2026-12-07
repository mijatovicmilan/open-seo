import { sort } from "remeda";
import { cn } from "cn";
import { btnClass } from "@/client/components/optic";
import { Input } from "@/client/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/client/components/ui/select";
import { Note, Row, Section } from "@/client/features/settings/optic/layout";
import { ago, bothTimes } from "@/client/features/outreach/scheduleTime";
import type { OutreachSettingsFormState } from "@/client/features/outreach/OutreachSettingsForm";
import { upcomingSlots } from "@/shared/outreachSchedule";

// The Schedule part of the outreach settings (fork feature).

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const WINDOWS = [30, 60, 120, 180, 240].map((minutes) => ({
  value: minutes,
  label: minutes < 60 ? `${minutes} min` : `${minutes / 60} h`,
}));
const ZONES = [
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Los_Angeles",
  "Europe/London",
  "Europe/Berlin",
  "Europe/Belgrade",
  "Asia/Bangkok",
  "Australia/Sydney",
  "UTC",
];
const STALE_MS = 15 * 60_000;

function validZone(zone: string) {
  try {
    return Boolean(
      new Intl.DateTimeFormat("en", { timeZone: zone }).resolvedOptions()
        .timeZone,
    );
  } catch {
    return false;
  }
}

/** When approved emails go out by themselves, with the next five sending
 *  times in both zones. */
export function ScheduleSection({
  form,
  checkedAt,
  onChange,
}: {
  form: OutreachSettingsFormState;
  checkedAt: string | null;
  onChange: (values: Partial<OutreachSettingsFormState>) => void;
}) {
  const zoneOk = validZone(form.scheduleTimeZone);
  const preview =
    zoneOk && /^\d{2}:\d{2}$/u.test(form.scheduleTime)
      ? upcomingSlots(
          {
            timeZone: form.scheduleTimeZone,
            days: form.scheduleDays,
            time: form.scheduleTime,
            windowMinutes: form.scheduleWindowMinutes,
            limitsTimeZone: form.timeZone,
            dailyMax: form.dailyMax,
            weeklyMax: form.weeklyMax,
          },
          new Date().toISOString(),
          5,
        )
      : [];
  const stale = !checkedAt || Date.now() - Date.parse(checkedAt) > STALE_MS;
  return (
    <Section
      title="Schedule"
      description={
        <>
          Approved emails go out by themselves on these days, at this time in
          the recipients&rsquo; time zone, within the window and the limits
          above. A window the Mac sleeps through moves to the next sending day.
        </>
      }
    >
      <Row label="Days" field labeled>
        <div
          className="flex flex-wrap gap-1.5"
          role="group"
          aria-label="Sending days"
        >
          {WEEKDAYS.map((name, index) => {
            const day = index + 1;
            const on = form.scheduleDays.includes(day);
            return (
              <button
                key={name}
                type="button"
                aria-pressed={on}
                className={cn(
                  btnClass("secondary", "sm"),
                  "min-w-12",
                  on &&
                    "bg-(--o-accent-tint)! text-(--o-accent-text) shadow-[inset_0_0_0_1px_var(--o-accent-line)]!",
                )}
                onClick={() =>
                  onChange({
                    scheduleDays: on
                      ? form.scheduleDays.filter((item) => item !== day)
                      : sort([...form.scheduleDays, day], (a, b) => a - b),
                  })
                }
              >
                {name}
              </button>
            );
          })}
        </div>
      </Row>
      <Row label="Time" htmlFor="outreach-schedule-time" field>
        <Input
          id="outreach-schedule-time"
          type="time"
          className="w-32"
          value={form.scheduleTime}
          onChange={(event) => onChange({ scheduleTime: event.target.value })}
        />
      </Row>
      <Row
        label="Recipients’ time zone"
        htmlFor="outreach-schedule-zone"
        field
        error={zoneOk ? undefined : "Unknown time zone."}
      >
        <Input
          id="outreach-schedule-zone"
          aria-invalid={zoneOk ? undefined : true}
          list="outreach-schedule-zones"
          value={form.scheduleTimeZone}
          onChange={(event) =>
            onChange({ scheduleTimeZone: event.target.value.trim() })
          }
        />
        <datalist id="outreach-schedule-zones">
          {ZONES.map((zone) => (
            <option key={zone} value={zone} />
          ))}
        </datalist>
      </Row>
      <Row label="Window" description="How long the sends spread out." field>
        <Select
          items={WINDOWS}
          value={form.scheduleWindowMinutes}
          onValueChange={(minutes) => {
            if (minutes != null) onChange({ scheduleWindowMinutes: minutes });
          }}
        >
          <SelectTrigger className="w-32" aria-label="Window">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {WINDOWS.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                {item.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Row>
      <Row label="Next sending times" field>
        {preview.length ? (
          <ul className="space-y-0.5 py-1.5 tabular-nums">
            {preview.map((slot) => (
              <li key={slot.start}>
                {bothTimes(slot.start, form.scheduleTimeZone)}
              </li>
            ))}
          </ul>
        ) : (
          <p className="py-1.5 text-(--o-ink-2)">
            {zoneOk
              ? "Pick at least one day."
              : "Fix the time zone to see them."}
          </p>
        )}
      </Row>
      {stale ? (
        <Note tone="warn">
          Scheduler: last check {ago(checkedAt)}. It runs every 5 minutes while
          the app is up; a late check means the Mac is asleep or Docker is
          stopped.
        </Note>
      ) : (
        <p className="py-4 text-xs text-(--o-ink-3)">
          Scheduler: last check {ago(checkedAt)}.
        </p>
      )}
    </Section>
  );
}
