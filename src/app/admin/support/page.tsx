import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { AdminHeader } from "@/components/admin/admin-header";
import { Card } from "@/components/ui/card";
import { Pill, StatusPill, UnreadDot } from "@/components/support/badges";
import { TICKET_STATUSES } from "@/db/schema/support";
import { requirePlatformAdmin } from "@/lib/platform";
import { cn } from "@/lib/utils";
import { listAllTickets, type TicketFilter } from "@/server/queries/support";

export const metadata = { title: "Support", robots: { index: false } };

export default async function AdminSupportPage({ searchParams }: PageProps<"/admin/support">) {
  await requirePlatformAdmin();
  const t = await getTranslations();
  const f = await getFormatter();
  const sp = await searchParams;
  const status: TicketFilter = (TICKET_STATUSES as readonly string[]).includes(String(sp.status)) ? (sp.status as TicketFilter) : sp.status === "all" ? "all" : "open";
  const tickets = await listAllTickets(status);

  const chip = (value: TicketFilter, label: string) => (
    <Link
      key={value}
      href={`/admin/support?status=${value}`}
      className={cn("rounded-full border px-2.5 py-1 text-xs", status === value ? "border-foreground bg-foreground text-background" : "text-muted-foreground hover:text-foreground")}
    >
      {label}
    </Link>
  );

  return (
    <div className="min-h-svh bg-muted/30">
      <AdminHeader active="support" />
      <main className="mx-auto max-w-7xl space-y-5 p-4 sm:p-6">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">{t("adminSupport.title")}</h1>
          <p className="text-sm text-muted-foreground">{t("adminSupport.subtitle")}</p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {TICKET_STATUSES.map((s) => chip(s, t(`support.statuses.${s}`)))}
          {chip("all", t("adminSupport.all"))}
        </div>
        {tickets.length === 0 ? (
          <Card className="p-10 text-center text-sm text-muted-foreground">{t("adminSupport.empty")}</Card>
        ) : (
          <Card className="divide-y p-0">
            {tickets.map((tk) => (
              <Link key={tk.id} href={`/admin/support/${tk.id}`} className={cn("flex flex-col gap-1.5 px-4 py-3 transition-colors hover:bg-muted/50 sm:px-5", tk.adminUnread && "bg-primary/[0.03]")}>
                <div className="flex flex-wrap items-center gap-2">
                  <span className={tk.adminUnread ? "font-semibold" : "font-medium"}>{tk.subject}</span>
                  {tk.adminUnread ? <UnreadDot label={t("adminSupport.unread")} /> : null}
                  <span className="ml-auto flex items-center gap-2">
                    <Pill>{t(`support.categories.${tk.category}`)}</Pill>
                    <StatusPill status={tk.status} label={t(`support.statuses.${tk.status}`)} />
                  </span>
                </div>
                <p className="line-clamp-1 text-sm text-muted-foreground">{tk.lastBody}</p>
                <p className="text-xs text-muted-foreground">
                  <span className="font-medium text-foreground">{tk.gymName}</span>
                  {tk.authorName ? ` · ${tk.authorName}` : ""} · {f.dateTime(tk.lastMessageAt, { dateStyle: "medium", timeStyle: "short" })} ·{" "}
                  {t("support.messagesN", { n: tk.messages })}
                </p>
              </Link>
            ))}
          </Card>
        )}
      </main>
    </div>
  );
}
