import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { DownloadIcon, FileSpreadsheetIcon, MessageCircleIcon, UserPlusIcon, SearchIcon } from "lucide-react";
import { Pager } from "@/components/app/pager";
import { PageHeader } from "@/components/app/page-header";
import { MemberAvatar } from "@/components/app/member-avatar";
import { StatusBadge } from "@/components/app/status-badge";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { getGymContext } from "@/lib/context";
import { formatDh } from "@/lib/money";
import { cn } from "@/lib/utils";
import { whatsappLink } from "@/lib/whatsapp";
import { pageParam } from "@/lib/validation";
import { INACTIVE_DAYS, listClients, type ClientRow } from "@/server/queries";
import { isActivity } from "@/lib/activities";
import { ActivityIcon } from "@/components/activities/activity-icon";

export async function generateMetadata() {
  const t = await getTranslations();
  return { title: t("nav.members") };
}

const FILTERS = ["", "active", "expiring", "expired", "inactive", "debt", "frozen", "archived"] as const;

export default async function MembersPage({ searchParams }: PageProps<"/members">) {
  const ctx = await getGymContext();
  const t = await getTranslations();
  const f = await getFormatter();
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q : "";
  const filter = typeof sp.filter === "string" && (FILTERS as readonly string[]).includes(sp.filter) ? sp.filter : "";
  const page = pageParam(sp.page);
  const pageSize = 25;
  // Activity filter: only meaningful for gyms offering more than one activity.
  const multiActivity = ctx.gym.activities.length > 1;
  const activity = multiActivity && typeof sp.activity === "string" && isActivity(sp.activity) && ctx.gym.activities.includes(sp.activity) ? sp.activity : null;
  const { rows, total } = await listClients(ctx, { q, filter, activity, page, pageSize });
  const pages = Math.max(1, Math.ceil(total / pageSize));

  const day = (iso: string) => f.dateTime(new Date(`${iso}T12:00:00Z`), { day: "numeric", month: "long" });
  /** Ready-to-send WhatsApp message for the reason this list is about. */
  const reminder = (r: ClientRow) => {
    const who = { name: r.firstName, gym: ctx.gym.name };
    if (filter === "debt") return ctx.can("payments.create") ? whatsappLink(r.phone, t("whatsapp.debt", { ...who, amount: formatDh(r.balance) })) : null;
    if (filter === "inactive") return whatsappLink(r.phone, t("whatsapp.inactive", who));
    if (filter === "expiring" && r.endDate) return whatsappLink(r.phone, t("whatsapp.renewal", { ...who, date: day(r.endDate) }));
    if (filter === "expired" && r.endDate) return whatsappLink(r.phone, t("whatsapp.expired", { ...who, date: day(r.endDate) }));
    return null;
  };
  // On a phone these lists hide the status column (the filter already names it) to fit the reminder button.
  const withReminders = ["debt", "inactive", "expiring", "expired"].includes(filter);

  const href = (o: { filter?: string; activity?: string | null; page?: number }) => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    const fl = o.filter ?? filter;
    if (fl) p.set("filter", fl);
    const ac = o.activity === undefined ? activity : o.activity;
    if (ac) p.set("activity", ac);
    if (o.page && o.page > 1) p.set("page", String(o.page));
    const s = p.toString();
    return `/members${s ? `?${s}` : ""}`;
  };

  return (
    <div>
      <PageHeader
        title={t("nav.members")}
        description={t("members.count", { n: total })}
        actions={
          <>
            {ctx.can("data.export") && total > 0 ? (
              <a
                href={`/api/export/members?${new URLSearchParams({ q, filter, activity: activity ?? "" })}`}
                download
                className={buttonVariants({ variant: "outline", className: "h-9" })}
              >
                <DownloadIcon />
                {t("common.export")}
              </a>
            ) : null}
            {ctx.can("clients.import") && ctx.writable ? (
              <Link href="/members/import" className={buttonVariants({ variant: "outline", className: "h-9" })}>
                <FileSpreadsheetIcon />
                {t("import.nav")}
              </Link>
            ) : null}
            {ctx.can("clients.write") ? (
              <Link href="/members/new" className={buttonVariants({ className: "h-9" })}>
                <UserPlusIcon />
                {t("members.new")}
              </Link>
            ) : null}
          </>
        }
      />

      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center">
        <form className="relative lg:w-80" role="search">
          <SearchIcon className="pointer-events-none absolute start-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          {filter ? <input type="hidden" name="filter" value={filter} /> : null}
          {activity ? <input type="hidden" name="activity" value={activity} /> : null}
          <Input name="q" defaultValue={q} placeholder={t("members.searchPh")} className="h-9 bg-background ps-8" />
        </form>
        <div className="flex gap-1 overflow-x-auto pb-1 lg:pb-0">
          {FILTERS.map((fl) => (
            <Link
              key={fl || "all"}
              href={href({ filter: fl, page: 1 })}
              className={cn(
                "whitespace-nowrap rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                filter === fl ? "border-primary bg-primary text-primary-foreground" : "bg-background text-muted-foreground hover:text-foreground",
              )}
            >
              {t(`members.filters.${fl || "all"}`)}
            </Link>
          ))}
        </div>
      </div>

      {multiActivity ? (
        <nav aria-label={t("members.byActivity")} className="-mt-1 mb-4 flex items-center gap-1 overflow-x-auto pb-1">
          <span className="me-1 shrink-0 text-xs text-muted-foreground">{t("members.byActivity")}</span>
          {[null, ...ctx.gym.activities].map((a) => (
            <Link
              key={a ?? "all"}
              href={href({ activity: a, page: 1 })}
              aria-current={activity === a ? "true" : undefined}
              className={cn(
                "inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border px-2.5 py-1 text-xs font-medium transition-colors",
                activity === a ? "border-foreground/80 bg-foreground text-background" : "bg-background text-muted-foreground hover:text-foreground",
              )}
            >
              {a ? <ActivityIcon id={a} className="size-3.5" /> : null}
              {a ? t(`activities.${a}`) : t("members.allActivities")}
            </Link>
          ))}
        </nav>
      ) : null}

      {filter === "inactive" ? <p className="mb-3 text-sm text-muted-foreground">{t("members.inactiveHint", { n: INACTIVE_DAYS })}</p> : null}

      <Card className="overflow-hidden p-0">
        {rows.length === 0 ? (
          <div className="grid place-items-center gap-2 py-16 text-center">
            <p className="font-medium">{q || filter || activity ? t("members.noResults") : t("members.empty")}</p>
            {!q && !filter && !activity && ctx.can("clients.write") ? (
              <Link href="/members/new" className={buttonVariants({ size: "sm" })}>
                {t("members.new")}
              </Link>
            ) : null}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b bg-muted/40 text-start text-xs text-muted-foreground">
                <tr>
                  <th className="px-3 py-2.5 font-medium sm:px-4">{t("members.member")}</th>
                  <th className={cn("px-3 py-2.5 font-medium sm:px-4", withReminders && "max-sm:hidden")}>{t("members.status")}</th>
                  <th className="hidden px-4 py-2.5 font-medium md:table-cell">{t("members.plan")}</th>
                  <th className="hidden px-4 py-2.5 font-medium sm:table-cell">{t("members.balance")}</th>
                  <th className="hidden px-4 py-2.5 font-medium lg:table-cell">{t("members.lastVisit")}</th>
                  {withReminders ? (
                    <th className="w-12 px-2">
                      <span className="sr-only">{t("whatsapp.send")}</span>
                    </th>
                  ) : null}
                </tr>
              </thead>
              <tbody className="divide-y">
                {rows.map((r) => {
                  const wa = withReminders ? reminder(r) : null;
                  return (
                  <tr key={r.id} className="group relative hover:bg-muted/40">
                    <td className="px-3 py-2.5 sm:px-4">
                      <Link href={`/members/${r.id}`} className="flex items-center gap-3 after:absolute after:inset-0">
                        <MemberAvatar id={r.id} name={`${r.firstName} ${r.lastName}`} hasPhoto={r.hasPhoto} version={r.photoVersion} />
                        <span className="min-w-0 max-sm:max-w-34">
                          <span className="block truncate font-medium">
                            {r.firstName} {r.lastName}
                          </span>
                          <span className="block truncate text-xs text-muted-foreground tabular">
                            #{r.memberNumber}
                            {r.phone ? <> · <bdi dir="ltr">{r.phone}</bdi></> : null}
                          </span>
                        </span>
                      </Link>
                    </td>
                    <td className={cn("px-3 py-2.5 sm:px-4", withReminders && "max-sm:hidden")}>
                      <StatusBadge status={r.status} />
                    </td>
                    <td className="hidden px-4 py-2.5 md:table-cell">
                      {r.planName ? (
                        <>
                          <span className="block">{r.planName}</span>
                          {r.endDate ? (
                            <span className="block text-xs text-muted-foreground">
                              {t("members.until", { date: f.dateTime(new Date(`${r.endDate}T12:00:00Z`), { day: "numeric", month: "short", year: "numeric" }) })}
                            </span>
                          ) : null}
                        </>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>
                    <td className="hidden px-4 py-2.5 tabular sm:table-cell">
                      {r.balance > 0 ? <span className="font-medium text-amber-700">{formatDh(r.balance)}</span> : <span className="text-muted-foreground">—</span>}
                    </td>
                    <td className="hidden px-4 py-2.5 text-muted-foreground lg:table-cell">{r.lastVisit ? f.relativeTime(r.lastVisit) : "—"}</td>
                    {withReminders ? (
                      <td className="px-2 py-1.5 text-end">
                        {wa ? (
                          <a
                            href={wa}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`${t("whatsapp.send")} — ${r.firstName} ${r.lastName}`}
                            title={t("whatsapp.send")}
                            className={buttonVariants({ variant: "outline", size: "icon-sm", className: "relative z-10" })}
                          >
                            <MessageCircleIcon className="text-emerald-600" />
                          </a>
                        ) : null}
                      </td>
                    ) : null}
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Pager page={page} pages={pages} href={(p) => href({ page: p })} />
    </div>
  );
}
