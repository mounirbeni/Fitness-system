import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { getFormatter, getTranslations } from "next-intl/server";
import { ArrowLeftIcon, LockIcon } from "lucide-react";
import { Card } from "@/components/ui/card";
import { GymReplyBox } from "@/components/support/support-forms";
import { Pill, StatusPill } from "@/components/support/badges";
import { Thread } from "@/components/support/thread";
import { db } from "@/db";
import { supportTicket } from "@/db/schema/support";
import { requirePagePermission } from "@/lib/context";
import { getGymTicket } from "@/server/queries/support";

const UUID = /^[0-9a-f-]{36}$/i;

export async function generateMetadata() {
  const t = await getTranslations();
  return { title: t("nav.support") };
}

export default async function TicketPage({ params }: PageProps<"/support/[id]">) {
  const ctx = await requirePagePermission("support.use");
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const tk = await getGymTicket(ctx.gym.id, id);
  if (!tk) notFound();
  const t = await getTranslations();
  const f = await getFormatter();

  // Opening the conversation clears the "new reply" marker for this gym.
  if (tk.gymUnread) {
    await db.update(supportTicket).set({ gymUnread: false }).where(and(eq(supportTicket.id, tk.id), eq(supportTicket.gymId, ctx.gym.id)));
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Link href="/support" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeftIcon className="size-4" />
        {t("support.back")}
      </Link>
      <div className="space-y-2">
        <h1 className="font-display text-2xl font-extrabold tracking-tight sm:text-3xl">{tk.subject}</h1>
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <Pill>{t(`support.categories.${tk.category}`)}</Pill>
          <StatusPill status={tk.status} label={t(`support.statuses.${tk.status}`)} />
          <span>{f.dateTime(tk.createdAt, { dateStyle: "medium", timeStyle: "short" })}</span>
        </div>
      </div>
      <Card className="p-4 sm:p-5">
        <Thread messages={tk.thread} mine="gym" />
      </Card>
      {tk.status === "closed" ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <LockIcon className="size-4" />
          {t("support.closedNote")}
        </p>
      ) : null}
      <Card className="p-4 sm:p-5">
        <GymReplyBox ticketId={tk.id} />
      </Card>
    </div>
  );
}
