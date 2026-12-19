import Link from "next/link";
import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import { ArrowLeftIcon, MegaphoneIcon } from "lucide-react";
import { AdminHeader } from "@/components/admin/admin-header";
import { AdminReplyBox, TicketStatusButton } from "@/components/admin/support-admin";
import { Card } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { Pill, StatusPill } from "@/components/support/badges";
import { Thread } from "@/components/support/thread";
import { requirePlatformAdmin } from "@/lib/platform";
import { markTicketReadByAdmin } from "@/server/actions/admin";
import { getTicketForAdmin } from "@/server/queries/support";

const UUID = /^[0-9a-f-]{36}$/i;

export const metadata = { title: "Support", robots: { index: false } };

export default async function AdminTicketPage({ params }: PageProps<"/admin/support/[id]">) {
  await requirePlatformAdmin();
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const tk = await getTicketForAdmin(id);
  if (!tk) notFound();
  if (tk.adminUnread) await markTicketReadByAdmin(tk.id);
  const t = await getTranslations();
  const f = await getFormatter();

  const info: [string, React.ReactNode][] = [
    [t("adminSupport.gym"), tk.gymName + (tk.gym?.city ? ` — ${tk.gym.city}` : "")],
    [t("adminSupport.from"), [tk.authorName, tk.authorEmail].filter(Boolean).join(" · ") || "—"],
    [t("adminSupport.owner"), tk.gym?.ownerEmail ?? "—"],
    [t("adminSupport.phone"), tk.gym?.phone ?? "—"],
    [t("adminSupport.billing"), tk.gym ? t(`billing.statuses.${tk.gym.billingStatus}`) : "—"],
  ];

  return (
    <div className="min-h-svh bg-muted/30">
      <AdminHeader active="support" />
      <main className="mx-auto grid max-w-7xl gap-5 p-4 sm:p-6 lg:grid-cols-[1fr_300px]">
        <div className="min-w-0 space-y-4">
          <Link href="/admin/support" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeftIcon className="size-4" />
            {t("adminSupport.back")}
          </Link>
          <div className="flex flex-wrap items-start gap-3">
            <div className="min-w-0 flex-1 space-y-2">
              <h1 className="text-2xl font-semibold tracking-tight">{tk.subject}</h1>
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <Pill>{t(`support.categories.${tk.category}`)}</Pill>
                <StatusPill status={tk.status} label={t(`support.statuses.${tk.status}`)} />
                <span>{f.dateTime(tk.createdAt, { dateStyle: "medium", timeStyle: "short" })}</span>
              </div>
            </div>
            <TicketStatusButton ticketId={tk.id} closed={tk.status === "closed"} />
          </div>
          <Card className="p-4 sm:p-5">
            <Thread messages={tk.thread} mine="platform" />
          </Card>
          <Card className="space-y-2 p-4 sm:p-5">
            <p className="text-sm font-medium">{t("adminSupport.reply")}</p>
            <AdminReplyBox ticketId={tk.id} />
          </Card>
        </div>
        <aside className="space-y-3 lg:pt-9">
          <Card className="space-y-3 p-4">
            <p className="text-sm font-semibold">{t("adminSupport.gymInfo")}</p>
            <dl className="space-y-2 text-sm">
              {info.map(([k, v]) => (
                <div key={k}>
                  <dt className="text-xs text-muted-foreground">{k}</dt>
                  <dd className="break-words">{v}</dd>
                </div>
              ))}
            </dl>
            <Link href={`/admin/announcements?gym=${tk.gymId}`} className={buttonVariants({ variant: "outline", size: "sm", className: "w-full" })}>
              <MegaphoneIcon className="size-4" />
              {t("adminSupport.sendAnnouncement")}
            </Link>
          </Card>
        </aside>
      </main>
    </div>
  );
}
