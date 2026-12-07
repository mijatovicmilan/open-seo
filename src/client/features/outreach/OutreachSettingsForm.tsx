import { useId, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Btn } from "@/client/components/optic";
import { Input } from "@/client/components/ui/input";
import { Textarea } from "@/client/components/ui/textarea";
import { Note, Row, Section } from "@/client/features/settings/optic/layout";
import { outreachQueryKey } from "@/client/features/outreach/outreachUi";
import { outreachScheduleKey } from "@/client/features/outreach/OutreachSchedule";
import { ScheduleSection } from "@/client/features/outreach/OutreachScheduleSettings";
import {
  testOutreachMail,
  updateOutreachSettings,
} from "@/serverFunctions/outreach";
import type { OutreachSettingsView } from "@/shared/outreach";

// The project's outreach identity and pacing, and the mailbox login. The
// saved SMTP password never comes back: a blank field keeps it.

export type OutreachSettingsFormState = Omit<
  OutreachSettingsView,
  "linkDomains" | "mailReady" | "mailProblem" | "smtpPasswordSet"
> & {
  linkDomains: string;
};
type FormState = OutreachSettingsFormState;

export function OutreachSettingsForm({
  projectId,
  settings,
}: {
  projectId: string;
  settings: OutreachSettingsView;
}) {
  const queryClient = useQueryClient();
  const ids = useId();
  const [form, setForm] = useState<FormState>(() => {
    const {
      mailReady: _ready,
      mailProblem: _problem,
      smtpPasswordSet: _passwordSet,
      linkDomains,
      ...rest
    } = settings;
    return { ...rest, linkDomains: linkDomains.join(" ") };
  });
  const [smtpPassword, setSmtpPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const testConnection = async () => {
    setTesting(true);
    try {
      const result = await testOutreachMail({ data: { projectId } });
      if (result.ok) toast.success(result.value);
      else toast.error(result.message);
    } catch {
      toast.error("Could not test the connection.");
    } finally {
      setTesting(false);
    }
  };
  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  const save = async () => {
    setSaving(true);
    try {
      const result = await updateOutreachSettings({
        data: { projectId, settings: form, smtpPassword },
      });
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      setSmtpPassword("");
      toast.success("Outreach settings saved");
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: outreachQueryKey(projectId),
        }),
        queryClient.invalidateQueries({
          queryKey: outreachScheduleKey(projectId),
        }),
      ]);
    } catch {
      toast.error("Could not save the settings.");
    } finally {
      setSaving(false);
    }
  };

  type TextKey = {
    [K in keyof FormState]: FormState[K] extends string ? K : never;
  }[keyof FormState];
  type NumberKey = {
    [K in keyof FormState]: FormState[K] extends number ? K : never;
  }[keyof FormState];
  const textInput = (key: TextKey, placeholder?: string) => (
    <Input
      id={`${ids}-${key}`}
      value={form[key]}
      placeholder={placeholder}
      onChange={(event) =>
        setForm((current) => ({ ...current, [key]: event.target.value }))
      }
    />
  );
  const text = (
    key: TextKey,
    label: string,
    hint?: string,
    placeholder?: string,
  ) => (
    <Row label={label} htmlFor={`${ids}-${key}`} field hint={hint}>
      {textInput(key, placeholder)}
    </Row>
  );
  const number = (key: NumberKey, label: string) => (
    <Input
      type="number"
      aria-label={label}
      value={form[key]}
      onChange={(event) =>
        setForm((current) => ({
          ...current,
          [key]: Number(event.target.value),
        }))
      }
    />
  );

  return (
    // Upstream's settings sections and rows, which style under this area.
    <div className="o-area-workspace flex max-w-(--ws-col) flex-col gap-(--o-gap)">
      <Note tone={settings.mailReady ? "ok" : "warn"}>
        {settings.mailReady
          ? "Sending from the app is ready."
          : `Sending from the app is off. ${settings.mailProblem ?? ""} Prospects, drafts and approvals still work.`}
      </Note>

      <Section title="Site">
        {text(
          "siteUrl",
          "Site URL",
          "The site we earn links for.",
          "https://example.com",
        )}
        {text(
          "linkDomains",
          "Link domains",
          "Hosts that count as a link to us, separated by spaces. Subdomains count too.",
          "example.com",
        )}
      </Section>

      <Section title="Sender">
        {text(
          "senderName",
          "Sender name",
          'Shown as the From name: "<Pen name> from <Brand>".',
          "Alex from Example",
        )}
        {text(
          "senderEmail",
          "Sender email",
          "The outreach mailbox. Never a support address.",
          "outreach@example.com",
        )}
        <Row
          label="Signature"
          htmlFor={`${ids}-signature`}
          field
          hint="Pen name, brand and site, one per line. Added under every email."
        >
          <Textarea
            id={`${ids}-signature`}
            className="h-24 field-sizing-fixed"
            value={form.signature}
            placeholder={"Alex\nExample\nhttps://example.com"}
            onChange={(event) => set("signature", event.target.value)}
          />
        </Row>
        <Row label="SMTP host (SSL)" htmlFor={`${ids}-smtpHost`} field>
          <div className="grid grid-cols-[minmax(0,1fr)_6rem] gap-2">
            {textInput("smtpHost", "smtp.zoho.com")}
            {number("smtpPort", "Port")}
          </div>
        </Row>
        {text(
          "smtpUser",
          "SMTP user",
          "Usually the mailbox address.",
          "outreach@example.com",
        )}
        <Row
          label="SMTP password"
          htmlFor={`${ids}-smtpPassword`}
          field
          hint="Use an app password. Stored encrypted and never shown again."
        >
          <Input
            id={`${ids}-smtpPassword`}
            type="password"
            autoComplete="new-password"
            value={smtpPassword}
            placeholder={
              settings.smtpPasswordSet ? "Saved (leave blank to keep)" : ""
            }
            onChange={(event) => setSmtpPassword(event.target.value)}
          />
        </Row>
      </Section>

      <Section
        title="Pace"
        description="A new mailbox: 2 to 3 a working day and 10 to 20 a week, counting first emails, follow-ups and replies."
      >
        {text(
          "timeZone",
          "Time zone",
          "Days and weeks (from Monday) are counted here.",
          "Europe/Belgrade",
        )}
        <Row label="Per day" description="Least and most." field>
          <div className="grid grid-cols-2 gap-2">
            {number("dailyMin", "Per day, min")}
            {number("dailyMax", "Per day, max")}
          </div>
        </Row>
        <Row label="Per week" description="Least and most." field>
          <div className="grid grid-cols-2 gap-2">
            {number("weeklyMin", "Per week, min")}
            {number("weeklyMax", "Per week, max")}
          </div>
        </Row>
        <Row label="Follow up after" description="Days without a reply." field>
          <div className="w-32">
            {number("followUpDays", "Follow up after (days)")}
          </div>
        </Row>
      </Section>

      <ScheduleSection
        form={form}
        checkedAt={settings.schedulerCheckedAt}
        onChange={(values) => setForm((current) => ({ ...current, ...values }))}
      />

      <div className="flex flex-wrap justify-end gap-2">
        <Btn
          pending={testing}
          disabled={!settings.mailReady}
          title={
            settings.mailReady
              ? "Log in to the SMTP server and out again; sends nothing."
              : (settings.mailProblem ?? undefined)
          }
          onClick={() => void testConnection()}
        >
          Test mail login
        </Btn>
        <Btn variant="primary" pending={saving} onClick={() => void save()}>
          Save settings
        </Btn>
      </div>
    </div>
  );
}
