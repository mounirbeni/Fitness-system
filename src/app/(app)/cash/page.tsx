import { getFormatter, getTranslations } from "next-intl/server";
import { ShieldCheckIcon } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CloseCashForm, OpenCashForm } from "@/components/cash/cash-forms";
import { requirePagePermission } from "@/lib/context";
import { formatDh } from "@/lib/money";
import { cn } from "@/lib/utils";
import { getCashOverview } from "@/server/queries";

export async function generateMetadata() {
  const t = await getTranslations();
  return { title: t("nav.cash") };
}

export default async function CashPage() {
  const ctx = await requirePagePermission("cash.use");
  const t = await getTranslations();
  const f = await getFormatter();
  const { current, history } = await getCashOverview(ctx);
  const time = (d: Date) => f.dateTime(d, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: ctx.gym.timezone });

  return (
    <div className="space-y-6">
      <PageHeader title={t("nav.cash")} description={t("cash.subtitle")} />

      {!current ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("cash.closedTitle")}</CardTitle>
            <CardDescription>{t("cash.closedText")}</CardDescription>
          </CardHeader>
          <CardContent>
            <OpenCashForm />
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <span className="relative flex size-2.5">
                  <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex size-2.5 rounded-full bg-emerald-500" />
                </span>
                <CardTitle>{t("cash.openedOk")}</CardTitle>
              </div>
              <CardDescription>{t("cash.openedAt", { time: time(current.openedAt) })}</CardDescription>
            </CardHeader>
            <CardContent>
              {ctx.can("cash.readAll") ? (
              <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                <div>
                  <dt className="text-xs text-muted-foreground">{t("cash.openingFloat")}</dt>
                  <dd className="text-lg font-semibold tabular">{formatDh(current.openingFloat)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">{t("cash.cashIn")}</dt>
                  <dd className="text-lg font-semibold tabular">{formatDh(current.cashIn)}</dd>
                  <dd className="text-xs text-muted-foreground">{t("payments.countN", { n: current.count })}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">{t("cash.otherMethods")}</dt>
                  <dd className="space-y-0.5 text-sm">
                    {current.byMethod.filter((m) => m.method !== "cash").length === 0 ? "—" : null}
                    {current.byMethod
                      .filter((m) => m.method !== "cash")
                      .map((m) => (
                        <p key={m.method} className="tabular">
                          {t(`methods.${m.method}`)}: <span className="font-medium">{formatDh(m.total)}</span>
                        </p>
                      ))}
                  </dd>
                </div>
              </dl>
              ) : (
                <p className="text-sm">{t("payments.countN", { n: current.count })}</p>
              )}
              <p className="mt-6 flex items-start gap-2 rounded-lg bg-muted/60 p-3 text-xs text-muted-foreground">
                <ShieldCheckIcon className="mt-0.5 size-4 shrink-0 text-primary" />
                {t("cash.blindCountNote")}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>{t("cash.closeTitle")}</CardTitle>
              <CardDescription>{t("cash.closeText")}</CardDescription>
            </CardHeader>
            <CardContent>
              <CloseCashForm />
            </CardContent>
          </Card>
        </div>
      )}

      <Card className="overflow-hidden p-0">
        <CardHeader className="border-b pt-4 pb-3">
          <CardTitle>{ctx.can("cash.readAll") ? t("cash.historyAll") : t("cash.historyMine")}</CardTitle>
        </CardHeader>
        {history.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted-foreground">{t("cash.noHistory")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b bg-muted/40 text-start text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5 font-medium">{t("cash.staff")}</th>
                  <th className="px-4 py-2.5 font-medium">{t("cash.period")}</th>
                  <th className="px-4 py-2.5 text-end font-medium">{t("cash.expected")}</th>
                  <th className="px-4 py-2.5 text-end font-medium">{t("cash.countedShort")}</th>
                  <th className="px-4 py-2.5 text-end font-medium">{t("cash.diff")}</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {history.map((h) => (
                  <tr key={h.id}>
                    <td className="px-4 py-2.5 font-medium">{h.openedByName}</td>
                    <td className="px-4 py-2.5 whitespace-nowrap text-muted-foreground">
                      {time(h.openedAt)} {t("common.arrow")} {h.closedAt ? time(h.closedAt) : <span className="font-medium text-emerald-700">{t("cash.stillOpen")}</span>}
                      {h.closingNote ? <p className="text-xs">{h.closingNote}</p> : null}
                    </td>
                    <td className="px-4 py-2.5 text-end tabular">{h.closedAt || ctx.can("cash.readAll") ? formatDh(h.expectedCash ?? h.openingFloat + h.liveCash) : "—"}</td>
                    <td className="px-4 py-2.5 text-end tabular">{h.countedCash !== null ? formatDh(h.countedCash) : "—"}</td>
                    <td
                      className={cn(
                        "px-4 py-2.5 text-end font-semibold tabular",
                        h.difference === null ? "text-muted-foreground" : h.difference === 0 ? "text-emerald-700" : "text-red-700",
                      )}
                    >
                      {h.difference === null ? "—" : formatDh(h.difference, { sign: true })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
