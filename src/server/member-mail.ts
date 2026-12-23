import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { createFormatter } from "next-intl";
import { getTranslations } from "next-intl/server";
import { db } from "@/db";
import { gym, memberReminder } from "@/db/schema/app";
import { formatTag, isLocale } from "@/i18n/config";
import { appUrl } from "@/lib/auth";
import { isGymWritable } from "@/lib/billing-state";
import { reminderKind } from "@/lib/booking";
import type { Gym } from "@/lib/context";
import { diffDays, todayIn } from "@/lib/dates";
import { reportError } from "@/lib/error-report";
import { greetingName, mailEnabled, openMailer, renderMail } from "@/lib/mail";

type Sender = Pick<Gym, "id" | "name" | "email" | "locale">;
type Kind = "soon" | "expired" | "spot";

/** Emails go out through the platform's mailbox: these keep one gym from using it up. */
const MAX_PER_GYM = 100;
const MAX_PER_RUN = 250;
const RUN_BUDGET_MS = 45_000;

/** An email from the gym to one of its members, in the gym's language, linking to the member's own page. */
async function memberMail(kind: Kind, g: Sender, to: { firstName: string; qrToken: string }, values: { date: string; time?: string; className?: string }) {
  const locale = formatTag(isLocale(g.locale) ? g.locale : "fr");
  const t = await getTranslations({ locale });
  const f = createFormatter({ locale });
  const date = f.dateTime(new Date(`${values.date}T12:00:00Z`), { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  const params = { gym: g.name, date, time: values.time ?? "", name: values.className ?? "" };
  const name = greetingName(to.firstName);
  return {
    ...renderMail(
      {
        brand: g.name,
        subject: t(`memberMail.${kind}.subject`, params),
        title: t(`memberMail.${kind}.title`, params),
        hello: name ? t("emails.hello", { name }) : t("emails.helloPlain"),
        lines: [t(`memberMail.${kind}.text`, params)],
        button: t("memberMail.button"),
        url: `${appUrl}/c/${to.qrToken}`,
        note: t("memberMail.note", { gym: g.name }),
      },
      locale,
    ),
    from: g.name,
    replyTo: g.email ?? undefined,
  };
}

/** The mailbox is only lent to gyms whose owner proved their own address. */
const ownerVerified = sql`EXISTS (SELECT 1 FROM staff_member sm JOIN "user" u ON u.id = sm.user_id WHERE sm.gym_id = ${gym.id} AND sm.role = 'owner' AND sm.active AND u.email_verified)`;

export async function sendSpotMails(g: Gym, list: { firstName: string; email: string; qrToken: string; className: string; heldOn: string; startTime: string }[]) {
  if (!mailEnabled || !list.length) return;
  const [ok] = await db.select({ id: gym.id }).from(gym).where(and(eq(gym.id, g.id), ownerVerified));
  if (!ok) return;
  const mailer = await openMailer();
  try {
    for (const p of list.slice(0, 20)) await mailer.send(await memberMail("spot", g, p, { date: p.heldOn, time: p.startTime, className: p.className }), p.email);
  } finally {
    mailer.close();
  }
}

type Due = { sub_id: string; end_date: string; first_name: string; email: string; qr_token: string; gym_id: string };

/**
 * Daily: one email in the last three days of a subscription and one just after it ends,
 * unless the member already has a later one. Safe to run twice.
 */
export async function sendReminders() {
  const stats = { sent: 0, failed: 0 };
  if (!mailEnabled) return { ...stats, skipped: "mail_disabled" };
  const started = Date.now();
  const gyms = (await db.select().from(gym).where(and(eq(gym.premium, true), eq(gym.autoReminders, true), ownerVerified))).filter((g) => g.billingStatus !== "suspended" && isGymWritable(g));
  if (!gyms.length) return stats;
  const mailer = await openMailer();
  try {
    for (const g of gyms) {
      const today = todayIn(g.timezone);
      const { rows } = await db.execute<Due>(sql`
        SELECT s.id AS sub_id, s.end_date::text AS end_date, c.first_name, c.email, c.qr_token, s.gym_id
        FROM subscription s JOIN client c ON c.id = s.client_id
        WHERE s.gym_id = ${g.id} AND s.status = 'active' AND s.end_date BETWEEN ${today}::date - 3 AND ${today}::date + 3
          AND c.archived_at IS NULL AND c.email IS NOT NULL AND NOT c.email_opt_out
          AND NOT EXISTS (SELECT 1 FROM subscription n WHERE n.client_id = s.client_id AND n.status <> 'canceled' AND n.id <> s.id AND (n.end_date, n.id) > (s.end_date, s.id))
          AND NOT EXISTS (SELECT 1 FROM member_reminder r WHERE r.subscription_id = s.id AND r.kind = CASE WHEN s.end_date < ${today}::date THEN 'expired' ELSE 'soon' END)
        ORDER BY s.end_date LIMIT ${MAX_PER_GYM}`);
      const one = async (d: Due) => {
        const kind = reminderKind(diffDays(today, d.end_date));
        if (!kind || stats.sent >= MAX_PER_RUN || Date.now() - started > RUN_BUDGET_MS) return;
        // Claimed first: two runs at once never send the same email twice.
        const claimed = await db.insert(memberReminder).values({ subscriptionId: d.sub_id, kind, gymId: g.id }).onConflictDoNothing().returning({ k: memberReminder.kind });
        if (!claimed.length) return;
        try {
          await mailer.send(await memberMail(kind, g, { firstName: d.first_name, qrToken: d.qr_token }, { date: d.end_date }), d.email);
          stats.sent++;
        } catch (e) {
          stats.failed++;
          // Given back, so tomorrow's run tries again.
          await db.delete(memberReminder).where(and(eq(memberReminder.subscriptionId, d.sub_id), eq(memberReminder.kind, kind)));
          await reportError(e, { source: "cron", gymId: g.id, context: { mail: kind } });
        }
      };
      for (let i = 0; i < rows.length; i += 3) await Promise.all(rows.slice(i, i + 3).map(one));
    }
  } finally {
    mailer.close();
  }
  return stats;
}
