import Link from "next/link";
import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import { ArrowLeftIcon } from "lucide-react";
import { AdminHeader } from "@/components/admin/admin-header";
import { ResolveButton } from "@/components/admin/error-report-actions";
import { Card, CardContent } from "@/components/ui/card";
import { shortUserAgent } from "@/lib/error-format";
import { requirePlatformAdmin } from "@/lib/platform";
import { cn } from "@/lib/utils";
import { getErrorGroup } from "@/server/queries/error-reports";

export const metadata = { title: "Rapport d’erreur", robots: { index: false } };

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card>
      <CardContent className="space-y-2">
        <p className="text-sm font-medium">{title}</p>
        {children}
      </CardContent>
    </Card>
  );
}

export default async function ErrorGroupPage({ params }: PageProps<"/admin/errors/[fingerprint]">) {
  await requirePlatformAdmin();
  const { fingerprint } = await params;
  if (!/^[0-9a-f]{16}$/.test(fingerprint)) notFound();
  const g = await getErrorGroup(fingerprint);
  if (!g) notFound();
  const t = await getTranslations();
  const f = await getFormatter();
  const latest = g.occurrences[0];
  const componentStack = typeof latest.context?.componentStack === "string" ? latest.context.componentStack : null;
  const context = latest.context ? Object.fromEntries(Object.entries(latest.context).filter(([k, v]) => k !== "componentStack" && v != null)) : {};

  const facts: [string, React.ReactNode][] = [
    [t("errorReports.source"), t(`errorReports.sources.${latest.source}`)],
    [t("errorReports.count"), g.n],
    [t("errorReports.usersAffected"), g.users],
    [t("errorReports.firstSeen"), f.dateTime(g.firstSeen, { dateStyle: "medium", timeStyle: "medium" })],
    [t("errorReports.lastSeen"), f.dateTime(g.lastSeen, { dateStyle: "medium", timeStyle: "medium" })],
    [t("errorReports.route"), <code key="r" className="font-mono text-xs">{latest.route ?? "—"}</code>],
  ];

  return (
    <div className="min-h-svh bg-muted/30">
      <AdminHeader active="errors" />
      <main className="mx-auto max-w-7xl space-y-5 p-6">
        <Link href="/admin/errors" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeftIcon className="size-3.5" />
          {t("errorReports.back")}
        </Link>

        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-4xl space-y-2">
            <div className="flex items-center gap-1.5">
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-[11px] font-medium",
                  latest.level === "error" ? "bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300" : "bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300",
                )}
              >
                {t(`errorReports.levels.${latest.level === "warning" ? "warning" : "error"}`)}
              </span>
              <span className="text-xs text-muted-foreground">{g.resolved ? `✓ ${t("errorReports.statuses.resolved")}` : t("errorReports.statuses.open")}</span>
            </div>
            <h1 className="text-xl font-semibold break-words">
              <span className="text-muted-foreground">{latest.name}: </span>
              {latest.message}
            </h1>
          </div>
          <ResolveButton fingerprint={fingerprint} resolved={g.resolved} size="sm" />
        </div>

        <Card>
          <CardContent className="grid grid-cols-2 gap-x-6 gap-y-3 md:grid-cols-3 lg:grid-cols-6">
            {facts.map(([k, v]) => (
              <div key={k}>
                <p className="text-xs text-muted-foreground">{k}</p>
                <p className="text-sm font-medium tabular">{v}</p>
              </div>
            ))}
          </CardContent>
        </Card>

        {g.related.length ? (
          <Block title={t("errorReports.relatedServer")}>
            {g.related.map((r) => (
              <Link key={r.fingerprint} href={`/admin/errors/${r.fingerprint}`} className="block text-sm text-primary hover:underline">
                {r.message}
              </Link>
            ))}
          </Block>
        ) : null}

        <Block title={t("errorReports.stack")}>
          {latest.stack ? (
            <pre className="max-h-[28rem] overflow-auto rounded-lg bg-muted p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap">{latest.stack}</pre>
          ) : (
            <p className="text-sm text-muted-foreground">{t("errorReports.noStack")}</p>
          )}
        </Block>

        {componentStack ? (
          <Block title={t("errorReports.componentStack")}>
            <pre className="max-h-64 overflow-auto rounded-lg bg-muted p-3 font-mono text-xs whitespace-pre-wrap">{componentStack}</pre>
          </Block>
        ) : null}

        <div className="grid gap-5 lg:grid-cols-3">
          <Block title={t("errorReports.pages")}>
            <ul className="space-y-1">
              {g.pages.map((p) => (
                <li key={p.url ?? "-"} className="flex justify-between gap-3 text-sm">
                  <code className="font-mono text-xs break-all">{p.url ?? "—"}</code>
                  <span className="tabular text-muted-foreground">{p.n}</span>
                </li>
              ))}
            </ul>
          </Block>
          <div className="lg:col-span-2">
            <Block title={t("errorReports.context")}>
              <pre className="max-h-64 overflow-auto rounded-lg bg-muted p-3 font-mono text-xs whitespace-pre-wrap">{JSON.stringify(context, null, 2)}</pre>
            </Block>
          </div>
        </div>

        <Card className="overflow-hidden p-0">
          <p className="border-b px-4 py-3 text-sm font-medium">
            {t("errorReports.occurrences")} <span className="text-muted-foreground">({g.occurrences.length})</span>
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b bg-muted/40 text-start text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-2 font-medium">{t("errorReports.when")}</th>
                  <th className="px-4 py-2 font-medium">{t("errorReports.page")}</th>
                  <th className="px-4 py-2 font-medium">{t("errorReports.user")}</th>
                  <th className="px-4 py-2 font-medium">{t("errorReports.gym")}</th>
                  <th className="px-4 py-2 font-medium">{t("errorReports.browser")}</th>
                  <th className="px-4 py-2 font-medium">{t("errorReports.reference")}</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {g.occurrences.map((o) => (
                  <tr key={o.id}>
                    <td className="px-4 py-2 whitespace-nowrap tabular">{f.dateTime(o.createdAt, { dateStyle: "short", timeStyle: "medium" })}</td>
                    <td className="px-4 py-2 font-mono text-xs break-all">
                      {o.method ? <span className="text-muted-foreground">{o.method} </span> : null}
                      {o.url ?? "—"}
                    </td>
                    <td className="px-4 py-2">{o.userEmail ?? "—"}</td>
                    <td className="px-4 py-2">{o.gymName ?? "—"}</td>
                    <td className="px-4 py-2 whitespace-nowrap text-muted-foreground" title={o.userAgent ?? undefined}>
                      {shortUserAgent(o.userAgent)}
                    </td>
                    <td className="px-4 py-2 font-mono text-xs text-muted-foreground">{o.digest ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </main>
    </div>
  );
}
