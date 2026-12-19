import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { LifeBuoyIcon } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { Card } from "@/components/ui/card";
import { NewTicketDialog } from "@/components/support/support-forms";
import { Pill, StatusPill, UnreadDot } from "@/components/support/badges";
import { requirePagePermission } from "@/lib/context";
import { listGymTickets } from "@/server/queries/support";

export async function generateMetadata() {
  const t = await getTranslations();
  return { title: t("nav.support") };
}

export default async function SupportPage() {
  const ctx = await requirePagePermission("support.use");
  const t = await getTranslations();
  const f = await getFormatter();
  const tickets = await listGymTickets(ctx.gym.id);

  return (
    <div className="space-y-4">
      <PageHeader title={t("nav.support")} description={t("support.subtitle")} actions={<NewTicketDialog />} />
      {tickets.length === 0 ? (
        <Card className="flex flex-col items-center gap-3 p-10 text-center text-sm text-muted-foreground">
          <LifeBuoyIcon className="size-8 opacity-60" />
          {t("support.empty")}
        </Card>
      ) : (
        <Card className="divide-y p-0">
          {tickets.map((tk) => (
            <Link key={tk.id} href={`/support/${tk.id}`} className="flex flex-col gap-1.5 px-4 py-3 transition-colors hover:bg-muted/50 sm:px-5">
              <div className="flex flex-wrap items-center gap-2">
                <span className={tk.gymUnread ? "font-semibold" : "font-medium"}>{tk.subject}</span>
                {tk.gymUnread ? <UnreadDot label={t("support.newReply")} /> : null}
                <span className="ml-auto flex items-center gap-2">
                  <Pill>{t(`support.categories.${tk.category}`)}</Pill>
                  <StatusPill status={tk.status} label={t(`support.statuses.${tk.status}`)} />
                </span>
              </div>
              <p className="line-clamp-1 text-sm text-muted-foreground">{tk.lastBody}</p>
              <p className="text-xs text-muted-foreground">
                {f.dateTime(tk.lastMessageAt, { dateStyle: "medium", timeStyle: "short" })} · {t("support.messagesN", { n: tk.messages })}
                {tk.authorName ? ` · ${tk.authorName}` : ""}
              </p>
            </Link>
          ))}
        </Card>
      )}
    </div>
  );
}
