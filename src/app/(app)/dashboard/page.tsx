import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import {
  ArrowUpRightIcon,
  BanknoteIcon,
  CalendarClockIcon,
  DoorOpenIcon,
  MessageCircleIcon,
  ScanLineIcon,
  ShieldAlertIcon,
  UserPlusIcon,
  UsersIcon,
  WalletIcon,
  SparklesIcon,
} from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { BarChart } from "@/components/dashboard/bar-chart";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getGymContext } from "@/lib/context";
import { formatDh } from "@/lib/money";
import { diffDays } from "@/lib/dates";
import { whatsappLink } from "@/lib/whatsapp";
import { cn } from "@/lib/utils";
import { getDashboard } from "@/server/queries";

export async function generateMetadata() {
  const t = await getTranslations();
  return { title: t("nav.dashboard") };
}

function Kpi({
  icon: Icon,
  label,
  value,
  sub,
  href,
  tone = "default",
  featured,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  sub?: string;
  href?: string;
  tone?: "default" | "warning";
  featured?: boolean;
}) {
  const body = (
    <Card
      className={cn(
        "relative h-full transition-all",
        href && "hover:-translate-y-0.5 hover:shadow-lg",
        featured &&
          "bg-sidebar text-sidebar-foreground ring-0 dark:bg-[color-mix(in_oklch,var(--primary)_14%,var(--card))] dark:ring-1 dark:ring-primary/30",
      )}
    >
      {featured ? <div aria-hidden className="stripes pointer-events-none absolute inset-0" /> : null}
      <CardContent className="relative flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1 whitespace-nowrap [&>p:not(:nth-child(2))]:whitespace-normal">
          <p className={cn("text-xs font-semibold tracking-wide uppercase", featured ? "text-sidebar-foreground/60" : "text-muted-foreground")}>
            {label}
          </p>
          <p className={cn("font-display text-3xl leading-tight sm:text-4xl rtl:text-[1.4rem] rtl:sm:text-[1.6rem] rtl:pt-4 font-bold tracking-tight tabular", featured && "text-white")}>{value}</p>
          {sub ? <p className={cn("text-xs", featured ? "text-sidebar-foreground/60" : "text-muted-foreground")}>{sub}</p> : null}
        </div>
        <span
          className={cn(
            "grid size-10 shrink-0 place-items-center rounded-xl",
            featured
              ? "bg-sidebar-primary text-sidebar-primary-foreground"
              : tone === "warning"
                ? "bg-amber-100 text-amber-700"
                : "bg-primary/10 text-primary",
          )}
        >
          <Icon className="size-4.5" />
        </span>
      </CardContent>
    </Card>
  );
  return href ? (
    <Link href={href} className="block rounded-xl focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
      {body}
    </Link>
  ) : (
    body
  );
}

export default async function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  const ctx = await getGymContext();
  const t = await getTranslations();
  const f = await getFormatter();
  const d = await getDashboard(ctx);
  const finance = ctx.can("dashboard.finance");
  const welcome = (await searchParams).welcome === "1";

  const hello = t("dashboard.hello", { name: ctx.user.name.split(" ")[0] });
  const dateLabel = f.dateTime(new Date(), { weekday: "long", day: "numeric", month: "long", timeZone: ctx.gym.timezone });

  return (
    <div className="space-y-6">
      <PageHeader
        title={hello}
        description={<span className="capitalize">{dateLabel}</span>}
        actions={
          <>
            <Link href="/check-in" className={buttonVariants({ className: "h-9" })}>
              <ScanLineIcon />
              {t("nav.checkin")}
            </Link>
            {ctx.can("clients.write") ? (
              <Link href="/members/new" className={buttonVariants({ variant: "outline", className: "h-9" })}>
                <UserPlusIcon />
                {t("members.new")}
              </Link>
            ) : null}
          </>
        }
      />

      {welcome ? (
        <Card className="border-primary/30 bg-primary/5">
          <CardContent className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-center">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground">
              <SparklesIcon className="size-5" />
            </span>
            <div className="min-w-60 flex-1">
              <p className="font-semibold">{t("dashboard.welcomeTitle", { gym: ctx.gym.name })}</p>
              <p className="text-sm text-muted-foreground">{t("dashboard.welcomeText")}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link href="/plans" className={buttonVariants({ variant: "outline", size: "sm" })}>
                {t("dashboard.step1")}
              </Link>
              <Link href="/members/new" className={buttonVariants({ variant: "outline", size: "sm" })}>
                {t("dashboard.step2")}
              </Link>
              <Link href="/staff" className={buttonVariants({ variant: "outline", size: "sm" })}>
                {t("dashboard.step3")}
              </Link>
            </div>
          </CardContent>
        </Card>
      ) : null}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {finance ? (
          <Kpi icon={BanknoteIcon} label={t("dashboard.todayRevenue")} value={formatDh(d.todayRevenue)} sub={t("dashboard.monthRevenue", { amount: formatDh(d.monthRevenue) })} href="/payments" featured />
        ) : null}
        <Kpi icon={UsersIcon} label={t("dashboard.activeMembers")} value={String(d.activeMembers)} sub={t("dashboard.totalMembers", { n: d.totalMembers })} href="/members?filter=active" />
        <Kpi icon={DoorOpenIcon} label={t("dashboard.checkinsToday")} value={String(d.checkinsToday)} sub={t("dashboard.insideNow", { n: d.insideNow })} href="/check-in" />
        {finance ? (
          <Kpi
            icon={WalletIcon}
            label={t("dashboard.debts")}
            value={formatDh(d.debtTotal)}
            sub={t("dashboard.debtors", { n: d.debtCount })}
            href="/members?filter=debt"
            tone={d.debtTotal > 0 ? "warning" : "default"}
          />
        ) : (
          <Kpi icon={CalendarClockIcon} label={t("dashboard.expiringSoon")} value={String(d.expiring.length)} href="/members?filter=expiring" />
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {finance ? (
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>{t("dashboard.revenue30")}</CardTitle>
              <CardDescription>{t("dashboard.revenue30Desc", { amount: formatDh(d.revenueSeries.reduce((a, x) => a + x.total, 0)) })}</CardDescription>
            </CardHeader>
            <CardContent className="pt-6">
              <BarChart
                label={t("dashboard.revenue30")}
                highlightLast
                tickEvery={5}
                data={d.revenueSeries.map((x) => ({
                  key: x.day,
                  label: x.day.slice(8),
                  tooltipLabel: f.dateTime(new Date(`${x.day}T12:00:00Z`), { day: "numeric", month: "short" }),
                  value: x.total,
                  display: formatDh(x.total),
                }))}
              />
            </CardContent>
          </Card>
        ) : null}

        <Card className={cn(!finance && "lg:col-span-2")}>
          <CardHeader>
            <CardTitle>{t("dashboard.expiringSoon")}</CardTitle>
            <CardDescription>{t("dashboard.expiringDesc")}</CardDescription>
          </CardHeader>
          <CardContent>
            {d.expiring.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">{t("dashboard.noneExpiring")}</p>
            ) : (
              <ul className="divide-y">
                {d.expiring.map((m) => {
                  const days = diffDays(d.today, m.endDate);
                  const wa = whatsappLink(
                    m.phone,
                    t("whatsapp.renewal", { name: m.name.split(" ")[0], gym: ctx.gym.name, date: f.dateTime(new Date(`${m.endDate}T12:00:00Z`), { day: "numeric", month: "long" }) }),
                  );
                  return (
                    <li key={m.id} className="flex items-center gap-3 py-2.5">
                      <Link href={`/members/${m.id}`} className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium hover:underline">{m.name}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          {m.planName} · {days === 0 ? t("dashboard.endsToday") : t("dashboard.endsIn", { n: days })}
                        </p>
                      </Link>
                      {wa ? (
                        <a
                          href={wa}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={buttonVariants({ variant: "outline", size: "icon-sm" })}
                          aria-label={t("whatsapp.send")}
                          title={t("whatsapp.send")}
                        >
                          <MessageCircleIcon className="text-emerald-600" />
                        </a>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>{t("dashboard.peakHours")}</CardTitle>
            <CardDescription>{t("dashboard.peakHoursDesc")}</CardDescription>
          </CardHeader>
          <CardContent className="pt-6">
            <BarChart
              label={t("dashboard.peakHours")}
              height={110}
              tickEvery={3}
              data={d.peakHours
                .slice(6, 24)
                .map((x) => ({ key: String(x.h), label: `${x.h}h`, value: x.n, display: t("dashboard.visits", { n: x.n }) }))}
            />
          </CardContent>
        </Card>

        {finance ? (
          <Card>
            <CardHeader>
              <CardTitle>{t("dashboard.openRegisters")}</CardTitle>
              <CardDescription>{t("dashboard.openRegistersDesc")}</CardDescription>
            </CardHeader>
            <CardContent>
              {d.openRegisters.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">{t("dashboard.noOpenRegister")}</p>
              ) : (
                <ul className="space-y-2">
                  {d.openRegisters.map((r) => (
                    <li key={r.id} className="flex items-center justify-between rounded-lg border px-3 py-2 text-sm">
                      <span className="font-medium">{r.name}</span>
                      <span className="text-xs text-muted-foreground">
                        {t("dashboard.since", { time: f.dateTime(r.openedAt, { hour: "2-digit", minute: "2-digit", timeZone: ctx.gym.timezone }) })}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        ) : null}

        {ctx.can("audit.read") ? (
          <Card>
            <CardHeader className="flex flex-row items-start justify-between">
              <div className="space-y-1">
                <CardTitle>{t("dashboard.alerts")}</CardTitle>
                <CardDescription>{t("dashboard.alertsDesc")}</CardDescription>
              </div>
              <Link href="/activity" className="text-muted-foreground hover:text-foreground" aria-label={t("nav.activity")}>
                <ArrowUpRightIcon className="size-4" />
              </Link>
            </CardHeader>
            <CardContent>
              {d.alerts.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">{t("dashboard.noAlerts")}</p>
              ) : (
                <ul className="space-y-2.5">
                  {d.alerts.map((a) => (
                    <li key={a.id} className="flex gap-2.5 text-sm">
                      <ShieldAlertIcon className={cn("mt-0.5 size-4 shrink-0", a.severity === "critical" ? "text-red-600" : "text-amber-600")} />
                      <div className="min-w-0">
                        <p className="font-medium">{t.has(`audit.${a.action}`) ? t(`audit.${a.action}`) : a.action}</p>
                        <p className="text-xs text-muted-foreground">
                          {a.actor ?? "—"} · {f.relativeTime(a.createdAt)}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        ) : null}
      </div>
    </div>
  );
}
