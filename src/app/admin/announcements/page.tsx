import { getFormatter, getTranslations } from "next-intl/server";
import { AdminHeader } from "@/components/admin/admin-header";
import { AnnouncementForm, ArchiveAnnouncementButton } from "@/components/admin/support-admin";
import { KindPill } from "@/components/support/notifications";
import { Card } from "@/components/ui/card";
import { requirePlatformAdmin } from "@/lib/platform";
import { cn } from "@/lib/utils";
import { countGyms, gymOptions, listAnnouncements } from "@/server/queries/support";

export const metadata = { title: "Annonces", robots: { index: false } };

export default async function AnnouncementsPage({ searchParams }: PageProps<"/admin/announcements">) {
  await requirePlatformAdmin();
  const t = await getTranslations();
  const f = await getFormatter();
  const sp = await searchParams;
  const [list, gyms, total] = await Promise.all([listAnnouncements(), gymOptions(), countGyms()]);
  const wanted = typeof sp.gym === "string" && gyms.some((g) => g.id === sp.gym) ? sp.gym : "all";

  return (
    <div className="min-h-svh bg-muted/30">
      <AdminHeader active="announcements" />
      <main className="mx-auto max-w-7xl space-y-5 p-4 sm:p-6">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">{t("announcements.title")}</h1>
          <p className="text-sm text-muted-foreground">{t("announcements.subtitle")}</p>
        </div>
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
          <Card className="h-fit space-y-4 p-4 sm:p-5">
            <p className="font-semibold">{t("announcements.compose")}</p>
            <AnnouncementForm key={wanted} gyms={gyms} totalGyms={total} defaultTarget={wanted} />
          </Card>
          <div className="space-y-3">
            <p className="font-semibold">{t("announcements.list")}</p>
            {list.length === 0 ? (
              <Card className="p-8 text-center text-sm text-muted-foreground">{t("announcements.empty")}</Card>
            ) : (
              list.map((a) => (
                <Card key={a.id} className={cn("space-y-2 p-4", a.archivedAt && "opacity-60")}>
                  <div className="flex flex-wrap items-center gap-2">
                    <KindPill kind={a.kind} />
                    <span className="text-xs text-muted-foreground">
                      {t("announcements.to")} {a.targetGymId ? (a.targetGymName ?? "—") : t("announcements.allGyms", { n: total })}
                    </span>
                    {a.archivedAt ? <span className="text-xs font-medium text-muted-foreground">· {t("announcements.archived")}</span> : null}
                    <span className="ml-auto text-xs text-muted-foreground">{f.dateTime(a.createdAt, { dateStyle: "medium", timeStyle: "short" })}</span>
                  </div>
                  <p className="font-semibold">{a.title}</p>
                  <p className="text-sm leading-relaxed whitespace-pre-wrap text-muted-foreground">{a.body}</p>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span className="text-xs text-muted-foreground">{t("announcements.readBy", { gyms: a.gymsRead, users: a.usersRead })}</span>
                    <ArchiveAnnouncementButton id={a.id} archived={!!a.archivedAt} />
                  </div>
                </Card>
              ))
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
