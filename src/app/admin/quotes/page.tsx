import { getFormatter, getTranslations } from "next-intl/server";
import { MessageCircleIcon } from "lucide-react";
import { AdminHeader } from "@/components/admin/admin-header";
import { QuoteHandledButton } from "@/components/admin/quote-handled-button";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { requirePlatformAdmin } from "@/lib/platform";
import { cn } from "@/lib/utils";
import { whatsappLink } from "@/lib/whatsapp";
import { listQuotes } from "@/server/queries/quotes";

export const metadata = { title: "Demandes de tarif", robots: { index: false } };

export default async function QuotesPage() {
  await requirePlatformAdmin();
  const t = await getTranslations();
  const f = await getFormatter();
  const list = await listQuotes();
  return (
    <div className="min-h-svh bg-muted/30">
      <AdminHeader active="quotes" />
      <main className="mx-auto max-w-4xl space-y-5 p-4 sm:p-6">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">{t("quote.admin.nav")}</h1>
          <p className="text-sm text-muted-foreground">{t("quote.admin.subtitle")}</p>
        </div>
        {list.length === 0 ? <Card className="p-10 text-center text-sm text-muted-foreground">{t("quote.admin.empty")}</Card> : null}
        <ul className="space-y-3">
          {list.map((q) => {
            const wa = whatsappLink(q.phone, t("quote.admin.waHello", { name: q.name, gym: q.gymName }));
            return (
              <li key={q.id}>
                <Card className={cn("gap-3 p-4", q.handledAt && "opacity-60")}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 space-y-0.5 text-sm">
                      <p className="font-semibold break-words">{q.gymName}</p>
                      <p className="break-words">
                        {q.name} · <bdi dir="ltr">{q.phone}</bdi>
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {t(`quote.sizes.${q.size}`)} · {f.dateTime(q.createdAt, { dateStyle: "medium", timeStyle: "short" })}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {wa ? (
                        <a href={wa} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: "outline", className: "h-9" })}>
                          <MessageCircleIcon className="text-emerald-600" />
                          WhatsApp
                        </a>
                      ) : null}
                      <QuoteHandledButton id={q.id} handled={!!q.handledAt} />
                    </div>
                  </div>
                  {q.message ? <p className="text-sm whitespace-pre-wrap break-words">{q.message}</p> : null}
                </Card>
              </li>
            );
          })}
        </ul>
      </main>
    </div>
  );
}
