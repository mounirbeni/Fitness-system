import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { MessageCircleIcon, UserPlusIcon } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { Pager } from "@/components/app/pager";
import { DeleteLeadButton, LeadDialog, LeadStatusSelect } from "@/components/leads/lead-actions";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { requirePagePermission } from "@/lib/context";
import { todayIn } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { pageParam } from "@/lib/validation";
import { whatsappLink } from "@/lib/whatsapp";
import { listPlans } from "@/server/queries";
import { LEAD_FILTERS, LEADS_PER_PAGE, listLeads, type LeadFilter } from "@/server/queries/leads";

export async function generateMetadata() {
  const t = await getTranslations();
  return { title: t("nav.prospects") };
}

export default async function ProspectsPage({ searchParams }: PageProps<"/prospects">) {
  const ctx = await requirePagePermission("leads.manage");
  const sp = await searchParams;
  const filter: LeadFilter = LEAD_FILTERS.find((x) => x === sp.show) ?? "open";
  const [t, f, { rows, total }, allPlans] = await Promise.all([getTranslations(), getFormatter(), listLeads(ctx, filter, sp.page), listPlans(ctx, { activeOnly: true })]);
  const plans = allPlans.map((p) => ({ id: p.id, name: p.name }));
  const today = todayIn(ctx.gym.timezone);
  const day = (iso: string) => f.dateTime(new Date(`${iso}T12:00:00Z`), { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  return (
    <div>
      <PageHeader title={t("nav.prospects")} description={t("leads.subtitle")} actions={ctx.writable ? <LeadDialog plans={plans} /> : null} />
      <div className="mb-4 flex gap-1 overflow-x-auto pb-1">
        {LEAD_FILTERS.map((x) => (
          <Link
            key={x}
            href={x === "open" ? "/prospects" : `/prospects?show=${x}`}
            className={cn(
              "whitespace-nowrap rounded-full border px-3 py-1 text-xs font-medium transition-colors",
              filter === x ? "border-primary bg-primary text-primary-foreground" : "bg-background text-muted-foreground hover:text-foreground",
            )}
          >
            {t(`leads.filters.${x}`)}
          </Link>
        ))}
      </div>
      <Card className="p-0">
        {rows.length === 0 ? (
          <p className="py-14 text-center text-sm text-muted-foreground">{t("leads.empty")}</p>
        ) : (
          <ul className="divide-y">
            {rows.map((r) => {
              const open = r.status !== "won" && r.status !== "lost";
              const wa = whatsappLink(r.phone, t("whatsapp.hello", { name: r.name.split(" ")[0], gym: ctx.gym.name }));
              return (
                <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 text-sm">
                  <div className="min-w-0 flex-1 basis-56">
                    <p className="flex flex-wrap items-center gap-2 font-medium break-words">
                      {r.clientId ? (
                        <Link href={`/members/${r.clientId}`} className="hover:underline">
                          {r.name}
                        </Link>
                      ) : (
                        r.name
                      )}
                      {r.source === "renewal" ? <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">{t("leads.renewal")}</span> : null}
                      {r.source === "site" ? <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">{t("leads.fromSite")}</span> : null}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {r.phone ? <bdi dir="ltr">{r.phone}</bdi> : null}
                      {r.phone && r.planName ? " · " : ""}
                      {r.planName}
                      {r.phone || r.planName ? " · " : ""}
                      {f.dateTime(r.createdAt, { dateStyle: "medium", timeZone: ctx.gym.timezone })}
                    </p>
                    {open && r.followUpOn ? (
                      <p className={cn("text-xs font-medium", r.followUpOn <= today ? "text-red-700 dark:text-red-400" : "text-muted-foreground")}>{t("leads.followUpOn", { date: day(r.followUpOn) })}</p>
                    ) : null}
                    {r.notes ? <p className="mt-1 text-xs whitespace-pre-line break-words">{r.notes}</p> : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {wa ? (
                      <a href={wa} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: "outline", className: "h-9" })}>
                        <MessageCircleIcon className="text-emerald-600" />
                        WhatsApp
                      </a>
                    ) : null}
                    {ctx.writable ? (
                      <>
                        {open && !r.clientId ? (
                          <Link href={`/members/new?lead=${r.id}`} className={buttonVariants({ variant: "outline", className: "h-9" })}>
                            <UserPlusIcon />
                            {t("leads.convert")}
                          </Link>
                        ) : null}
                        <LeadStatusSelect id={r.id} name={r.name} status={r.status} />
                        <LeadDialog plans={plans} lead={r} />
                        <DeleteLeadButton id={r.id} name={r.name} />
                      </>
                    ) : (
                      <span className="text-xs text-muted-foreground">{t(`leads.statuses.${r.status}`)}</span>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
      <Pager page={pageParam(sp.page)} pages={Math.ceil(total / LEADS_PER_PAGE)} href={(p) => `/prospects?${new URLSearchParams({ show: filter, page: String(p) })}`} />
    </div>
  );
}
