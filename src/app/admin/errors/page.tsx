import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { DownloadIcon } from "lucide-react";
import { AdminHeader } from "@/components/admin/admin-header";
import { ResolveButton, TestErrorButtons } from "@/components/admin/error-report-actions";
import { Card, CardContent } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { ERROR_SOURCES } from "@/db/schema/monitoring";
import { requirePlatformAdmin } from "@/lib/platform";
import { cn } from "@/lib/utils";
import { PERIODS, getErrorGroups, getErrorStats, parseFilters } from "@/server/queries/error-reports";

export const metadata = { title: "Rapports d’erreurs", robots: { index: false } };

export default async function ErrorReportsPage({ searchParams }: PageProps<"/admin/errors">) {
  await requirePlatformAdmin();
  const t = await getTranslations();
  const f = await getFormatter();
  const filters = parseFilters(await searchParams);
  const [groups, stats] = await Promise.all([getErrorGroups(filters), getErrorStats(filters.period)]);

  const href = (patch: Partial<Record<"period" | "source" | "status", string | null>>) => {
    const q = new URLSearchParams();
    const next = { period: filters.period, source: filters.source, status: filters.status, ...patch };
    for (const [k, v] of Object.entries(next)) if (v) q.set(k, v);
    return `/admin/errors?${q}`;
  };
  const chip = (on: boolean, to: string, label: string) => (
    <Link
      key={to + label}
      href={to}
      className={cn("rounded-full border px-2.5 py-1 text-xs", on ? "border-foreground bg-foreground text-background" : "text-muted-foreground hover:text-foreground")}
    >
      {label}
    </Link>
  );
  const kpis = [
    [t("errorReports.events"), stats.events],
    [t("errorReports.openGroups"), stats.openGroups],
    [t("errorReports.usersAffected"), stats.users],
    [t("errorReports.last24h"), stats.last24h],
  ] as const;

  return (
    <div className="min-h-svh bg-muted/30">
      <AdminHeader active="errors" />
      <main className="mx-auto max-w-7xl space-y-6 p-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-extrabold tracking-tight uppercase">{t("errorReports.title")}</h1>
            <p className="text-sm text-muted-foreground">{t("errorReports.subtitle")}</p>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">{t("errorReports.export")}:</span>
            <a href={`/admin/errors/export?period=${filters.period}&format=csv`} className={buttonVariants({ size: "sm", variant: "outline" })}>
              <DownloadIcon className="size-3.5" />
              {t("errorReports.exportCsv")}
            </a>
            <a href={`/admin/errors/export?period=${filters.period}&format=json`} className={buttonVariants({ size: "sm", variant: "outline" })}>
              <DownloadIcon className="size-3.5" />
              {t("errorReports.exportJson")}
            </a>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {kpis.map(([k, v], i) => (
            <Card key={k}>
              <CardContent>
                <p className="text-xs text-muted-foreground">{k}</p>
                <p className={cn("text-2xl font-semibold tabular", i === 1 && v > 0 && "text-destructive")}>{v}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 w-16 text-xs text-muted-foreground">{t("errorReports.period")}</span>
            {Object.keys(PERIODS).map((p) => chip(filters.period === p, href({ period: p }), t(`errorReports.periods.${p}`)))}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 w-16 text-xs text-muted-foreground">{t("errorReports.status")}</span>
            {chip(filters.status === "open", href({ status: "open" }), t("errorReports.statuses.open"))}
            {chip(filters.status === "resolved", href({ status: "resolved" }), t("errorReports.statuses.resolved"))}
            {chip(filters.status === "all", href({ status: "all" }), t("errorReports.all"))}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 w-16 text-xs text-muted-foreground">{t("errorReports.source")}</span>
            {chip(!filters.source, href({ source: null }), t("errorReports.all"))}
            {ERROR_SOURCES.map((s) => chip(filters.source === s, href({ source: s }), t(`errorReports.sources.${s}`)))}
          </div>
        </div>

        <Card className="overflow-hidden p-0">
          {groups.length === 0 ? (
            <p className="p-10 text-center text-sm text-muted-foreground">{t("errorReports.empty")}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">{t("errorReports.error")}</th>
                    <th className="px-4 py-2.5 font-medium">{t("errorReports.where")}</th>
                    <th className="px-4 py-2.5 text-right font-medium">{t("errorReports.count")}</th>
                    <th className="px-4 py-2.5 text-right font-medium">{t("errorReports.usersAffected")}</th>
                    <th className="px-4 py-2.5 font-medium">{t("errorReports.lastSeen")}</th>
                    <th className="px-4 py-2.5" />
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {groups.map((g) => (
                    <tr key={g.fingerprint} className={cn("align-top", g.resolved && "opacity-60")}>
                      <td className="max-w-xl px-4 py-3">
                        <div className="mb-1 flex flex-wrap items-center gap-1.5">
                          <span
                            className={cn(
                              "rounded-full px-2 py-0.5 text-[11px] font-medium",
                              g.level === "error" ? "bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300" : "bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300",
                            )}
                          >
                            {t(`errorReports.levels.${g.level}`)}
                          </span>
                          <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">{t(`errorReports.sources.${g.source}`)}</span>
                          {g.resolved ? <span className="text-[11px] text-emerald-700 dark:text-emerald-300">✓ {t("errorReports.statuses.resolved")}</span> : null}
                        </div>
                        <Link href={`/admin/errors/${g.fingerprint}`} className="font-medium break-words hover:underline">
                          <span className="text-muted-foreground">{g.name}: </span>
                          {g.message.length > 220 ? g.message.slice(0, 219) + "…" : g.message}
                        </Link>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs break-all text-muted-foreground">
                        {g.url ?? "—"}
                        {g.route && g.route !== g.url ? <div className="mt-0.5 opacity-70">{g.route}</div> : null}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold tabular">{g.n}</td>
                      <td className="px-4 py-3 text-right tabular">{g.users}</td>
                      <td className="px-4 py-3 whitespace-nowrap text-muted-foreground">
                        {f.relativeTime(g.lastSeen)}
                        <div className="text-[11px]">
                          {t("errorReports.firstSeen")}: {f.dateTime(g.firstSeen, { dateStyle: "short" })}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <ResolveButton fingerprint={g.fingerprint} resolved={g.resolved} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card>
          <CardContent className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-2xl space-y-1">
              <p className="text-sm font-medium">{t("errorReports.howTitle")}</p>
              <p className="text-xs text-muted-foreground">{t("errorReports.how")}</p>
            </div>
            <TestErrorButtons />
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
