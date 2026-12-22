import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { InfoIcon, ShieldAlertIcon, AlertTriangleIcon } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { Card } from "@/components/ui/card";
import { requirePagePermission } from "@/lib/context";
import { formatDh } from "@/lib/money";
import { cn } from "@/lib/utils";
import { pageParam } from "@/lib/validation";
import { listAudit } from "@/server/queries";

export async function generateMetadata() {
  const t = await getTranslations();
  return { title: t("nav.activity") };
}

const MONEY_KEYS = new Set(["amount", "price", "discount", "openingFloat", "expected", "counted", "difference"]);

export default async function ActivityPage({ searchParams }: PageProps<"/activity">) {
  const ctx = await requirePagePermission("audit.read");
  const t = await getTranslations();
  const f = await getFormatter();
  const sp = await searchParams;
  const severity = typeof sp.severity === "string" ? sp.severity : "";
  const page = pageParam(sp.page);
  const rows = await listAudit(ctx, { severity, page });

  const value = (k: string, v: unknown) => {
    if (MONEY_KEYS.has(k) && typeof v === "number") return formatDh(v);
    if (k === "category" && t.has(`expenses.categories.${v}`)) return t(`expenses.categories.${v}`);
    if (k === "method" && t.has(`methods.${v}`)) return t(`methods.${v}`);
    return String(v);
  };
  const detail = (m: Record<string, unknown> | null) => {
    if (!m) return null;
    return Object.entries(m)
      .filter(([k, v]) => v !== null && v !== undefined && !["clientId", "receivedBy", "differenceLabel"].includes(k))
      .map(([k, v]) => `${t.has(`auditKeys.${k}`) ? t(`auditKeys.${k}`) : k}: ${value(k, v)}`)
      .join(" · ");
  };

  return (
    <div className="space-y-4">
      <PageHeader title={t("nav.activity")} description={t("activity.subtitle")} />
      <div className="flex gap-1">
        {["", "warning", "critical"].map((s) => (
          <Link
            key={s || "all"}
            href={s ? `/activity?severity=${s}` : "/activity"}
            className={cn(
              "rounded-full border px-3 py-1 text-xs font-medium",
              severity === s ? "border-primary bg-primary text-primary-foreground" : "bg-background text-muted-foreground hover:text-foreground",
            )}
          >
            {t(`activity.filters.${s || "all"}`)}
          </Link>
        ))}
      </div>
      <Card className="p-0">
        <ul className="divide-y">
          {rows.length === 0 ? <li className="p-10 text-center text-sm text-muted-foreground">{t("activity.empty")}</li> : null}
          {rows.map((r) => {
            const Icon = r.severity === "critical" ? ShieldAlertIcon : r.severity === "warning" ? AlertTriangleIcon : InfoIcon;
            return (
              <li key={r.id} className="flex gap-3 px-4 py-3 text-sm">
                <Icon
                  className={cn(
                    "mt-0.5 size-4 shrink-0",
                    r.severity === "critical" ? "text-red-600" : r.severity === "warning" ? "text-amber-600" : "text-muted-foreground",
                  )}
                />
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{t.has(`audit.${r.action}`) ? t(`audit.${r.action}`) : r.action}</p>
                  {detail(r.metadata) ? <p className="truncate text-xs text-muted-foreground">{detail(r.metadata)}</p> : null}
                  {r.entityType === "client" && r.entityId ? (
                    <Link href={`/members/${r.entityId}`} className="text-xs text-primary hover:underline">
                      {t("activity.viewMember")}
                    </Link>
                  ) : null}
                </div>
                <div className="text-right text-xs text-muted-foreground">
                  <p className="font-medium text-foreground">{r.actor ?? "—"}</p>
                  <p>{f.dateTime(r.createdAt, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: ctx.gym.timezone })}</p>
                </div>
              </li>
            );
          })}
        </ul>
      </Card>
      <div className="flex justify-between text-sm">
        {page > 1 ? <Link className="text-primary hover:underline" href={`/activity?${new URLSearchParams({ ...(severity ? { severity } : {}), page: String(page - 1) })}`}>← {t("common.previous")}</Link> : <span />}
        {rows.length === 50 ? <Link className="text-primary hover:underline" href={`/activity?${new URLSearchParams({ ...(severity ? { severity } : {}), page: String(page + 1) })}`}>{t("common.next")} →</Link> : null}
      </div>
    </div>
  );
}
