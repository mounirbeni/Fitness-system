import Link from "next/link";
import { desc, sql } from "drizzle-orm";
import { getFormatter, getTranslations } from "next-intl/server";
import { db } from "@/db";
import { gym } from "@/db/schema/app";
import { buttonVariants } from "@/components/ui/button";
import { MailIcon } from "lucide-react";
import { AdminHeader } from "@/components/admin/admin-header";
import { Card, CardContent } from "@/components/ui/card";
import { GymAdminActions } from "@/components/admin/gym-admin-actions";
import { requirePlatformAdmin } from "@/lib/platform";
import { cn } from "@/lib/utils";

export const metadata = { title: "Platform admin", robots: { index: false } };

export default async function AdminPage() {
  await requirePlatformAdmin();
  const t = await getTranslations();
  const f = await getFormatter();
  const gyms = await db
    .select({
      id: gym.id,
      name: gym.name,
      city: gym.city,
      billingStatus: gym.billingStatus,
      trialEndsAt: gym.trialEndsAt,
      createdAt: gym.createdAt,
      owner: sql<string>`(SELECT u.email FROM staff_member s JOIN "user" u ON u.id = s.user_id WHERE s.gym_id = "gym"."id" AND s.role = 'owner' LIMIT 1)`,
      members: sql<number>`(SELECT count(*)::int FROM client c WHERE c.gym_id = "gym"."id" AND c.archived_at IS NULL)`,
      staff: sql<number>`(SELECT count(*)::int FROM staff_member s WHERE s.gym_id = "gym"."id" AND s.active)`,
      lastActivity: sql<Date | null>`(SELECT max(a.created_at) FROM audit_log a WHERE a.gym_id = "gym"."id")`,
    })
    .from(gym)
    .orderBy(desc(gym.createdAt))
    .limit(500);

  const counts = gyms.reduce<Record<string, number>>((a, g) => ((a[g.billingStatus] = (a[g.billingStatus] ?? 0) + 1), a), {});
  const kpis = [
    [t("admin.totalGyms"), gyms.length],
    [t("billing.statuses.trialing"), counts.trialing ?? 0],
    [t("billing.statuses.active"), counts.active ?? 0],
    [t("billing.statuses.past_due"), (counts.past_due ?? 0) + (counts.canceled ?? 0)],
  ] as const;

  return (
    <div className="min-h-svh bg-muted/30">
      <AdminHeader active="gyms" />
      <main className="mx-auto max-w-7xl space-y-6 p-6">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {kpis.map(([k, v]) => (
            <Card key={k}>
              <CardContent>
                <p className="text-xs text-muted-foreground">{k}</p>
                <p className="text-2xl font-semibold tabular">{v}</p>
              </CardContent>
            </Card>
          ))}
        </div>
        <Card className="overflow-hidden p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b bg-muted/40 text-start text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5 font-medium">{t("admin.gym")}</th>
                  <th className="px-4 py-2.5 font-medium">{t("admin.owner")}</th>
                  <th className="px-4 py-2.5 font-medium">{t("billing.status")}</th>
                  <th className="px-4 py-2.5 font-medium">{t("nav.members")}</th>
                  <th className="px-4 py-2.5 font-medium">{t("admin.lastActivity")}</th>
                  <th className="px-4 py-2.5" />
                </tr>
              </thead>
              <tbody className="divide-y">
                {gyms.map((g) => (
                  <tr key={g.id}>
                    <td className="px-4 py-2.5">
                      <p className="font-medium">{g.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {g.city ?? "—"} · {f.dateTime(g.createdAt, { dateStyle: "medium" })}
                      </p>
                    </td>
                    <td className="px-4 py-2.5">{g.owner}</td>
                    <td className="px-4 py-2.5">
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-xs font-medium",
                          g.billingStatus === "active" && "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
                          g.billingStatus === "trialing" && "bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300",
                          ["past_due", "canceled", "suspended"].includes(g.billingStatus) && "bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300",
                        )}
                      >
                        {t(`billing.statuses.${g.billingStatus}`)}
                      </span>
                      {g.billingStatus === "trialing" ? (
                        <p className="mt-0.5 text-xs text-muted-foreground">{f.relativeTime(g.trialEndsAt)}</p>
                      ) : null}
                    </td>
                    <td className="px-4 py-2.5 tabular">
                      {g.members} <span className="text-xs text-muted-foreground">· {t("admin.staffN", { n: g.staff })}</span>
                    </td>
                    <td className="px-4 py-2.5 text-muted-foreground">{g.lastActivity ? f.relativeTime(new Date(g.lastActivity)) : "—"}</td>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center justify-end gap-2">
                        <Link href={`/admin/announcements?gym=${g.id}`} className={buttonVariants({ size: "xs", variant: "ghost" })}>
                          <MailIcon className="size-3.5" />
                          {t("admin.message")}
                        </Link>
                        <GymAdminActions id={g.id} name={g.name} suspended={g.billingStatus === "suspended"} />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </main>
    </div>
  );
}
