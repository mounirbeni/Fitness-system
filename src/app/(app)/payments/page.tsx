import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/app/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { VoidPaymentButton } from "@/components/members/member-actions";
import { requirePagePermission } from "@/lib/context";
import { addDays, isIsoDate, todayIn } from "@/lib/dates";
import { formatDh } from "@/lib/money";
import { cn } from "@/lib/utils";
import { listPayments } from "@/server/queries";

export async function generateMetadata() {
  const t = await getTranslations();
  return { title: t("nav.payments") };
}

export default async function PaymentsPage({ searchParams }: PageProps<"/payments">) {
  const ctx = await requirePagePermission("payments.create");
  const t = await getTranslations();
  const f = await getFormatter();
  const sp = await searchParams;
  const today = todayIn(ctx.gym.timezone);
  const ranges = {
    today: [today, today],
    yesterday: [addDays(today, -1), addDays(today, -1)],
    "7d": [addDays(today, -6), today],
    month: [`${today.slice(0, 8)}01`, today],
  } as const;
  const range = typeof sp.range === "string" && sp.range in ranges ? (sp.range as keyof typeof ranges) : "today";
  let [from, to] = ranges[range] as readonly [string, string];
  if (typeof sp.from === "string" && isIsoDate(sp.from) && typeof sp.to === "string" && isIsoDate(sp.to) && sp.from <= sp.to) {
    [from, to] = [sp.from, sp.to];
  }
  const mineOnly = !ctx.can("payments.readAll");
  const rows = await listPayments(ctx, { from, to, mineOnly });
  const valid = rows.filter((r) => !r.voidedAt);
  const total = valid.reduce((a, r) => a + r.amount, 0);
  const byMethod = Object.entries(
    valid.reduce<Record<string, number>>((acc, r) => ((acc[r.method] = (acc[r.method] ?? 0) + r.amount), acc), {}),
  ).sort((a, b) => b[1] - a[1]);
  const voided = rows.filter((r) => r.voidedAt);

  return (
    <div className="space-y-6">
      <PageHeader title={t("nav.payments")} description={mineOnly ? t("payments.mineOnly") : t("payments.subtitle")} />

      <div className="flex flex-wrap gap-1">
        {(Object.keys(ranges) as (keyof typeof ranges)[]).map((r) => (
          <Link
            key={r}
            href={`/payments?range=${r}`}
            className={cn(
              "rounded-full border px-3 py-1 text-xs font-medium",
              range === r && !sp.from ? "border-primary bg-primary text-primary-foreground" : "bg-background text-muted-foreground hover:text-foreground",
            )}
          >
            {t(`payments.ranges.${r}`)}
          </Link>
        ))}
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Card>
          <CardContent>
            <p className="text-xs text-muted-foreground">{t("payments.total")}</p>
            <p className="text-2xl font-semibold tabular">{formatDh(total)}</p>
            <p className="text-xs text-muted-foreground">{t("payments.countN", { n: valid.length })}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <p className="mb-2 text-xs text-muted-foreground">{t("payments.byMethod")}</p>
            {byMethod.length === 0 ? <p className="text-sm text-muted-foreground">—</p> : null}
            <ul className="space-y-1 text-sm">
              {byMethod.map(([m, v]) => (
                <li key={m} className="flex justify-between">
                  <span>{t(`methods.${m}`)}</span>
                  <span className="font-medium tabular">{formatDh(v)}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
        <Card className={cn(voided.length > 0 && "border-red-200")}>
          <CardContent>
            <p className="text-xs text-muted-foreground">{t("payments.voidedCount")}</p>
            <p className={cn("text-2xl font-semibold tabular", voided.length > 0 && "text-red-700")}>{voided.length}</p>
            <p className="text-xs text-muted-foreground">{formatDh(voided.reduce((a, r) => a + r.amount, 0))}</p>
          </CardContent>
        </Card>
      </div>

      <Card className="overflow-hidden p-0">
        {rows.length === 0 ? (
          <p className="py-14 text-center text-sm text-muted-foreground">{t("payments.none")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5 font-medium">N°</th>
                  <th className="px-4 py-2.5 font-medium">{t("payments.date")}</th>
                  <th className="px-4 py-2.5 font-medium">{t("members.member")}</th>
                  <th className="px-4 py-2.5 font-medium">{t("sale.method")}</th>
                  <th className="hidden px-4 py-2.5 font-medium md:table-cell">{t("receipt.cashier")}</th>
                  <th className="px-4 py-2.5 text-right font-medium">{t("payments.amount")}</th>
                  <th className="w-20 px-2" />
                </tr>
              </thead>
              <tbody className="divide-y">
                {rows.map((r) => (
                  <tr key={r.id} className={cn(r.voidedAt && "bg-red-50/40 text-muted-foreground")}>
                    <td className="px-4 py-2.5 tabular">{r.receiptNumber}</td>
                    <td className="px-4 py-2.5 whitespace-nowrap">{f.dateTime(r.createdAt, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: ctx.gym.timezone })}</td>
                    <td className="px-4 py-2.5">
                      <Link href={`/members/${r.clientId}`} className="font-medium hover:underline">
                        {r.clientName}
                      </Link>
                      {r.voidedAt ? <p className="text-xs text-red-700">{t("payments.voidedLabel")}: {r.voidReason}</p> : null}
                    </td>
                    <td className="px-4 py-2.5">{t(`methods.${r.method}`)}</td>
                    <td className="hidden px-4 py-2.5 md:table-cell">{r.receivedByName}</td>
                    <td className={cn("px-4 py-2.5 text-right font-medium tabular", r.voidedAt && "line-through")}>{formatDh(r.amount)}</td>
                    <td className="px-2 py-1.5 text-right whitespace-nowrap">
                      <Link href={`/print/receipt/${r.id}`} target="_blank" className="mr-1 text-xs text-primary hover:underline">
                        {t("payments.receipt")}
                      </Link>
                      {!r.voidedAt && !r.cashClosed && ctx.can("payments.void") ? (
                        <VoidPaymentButton id={r.id} receiptNumber={r.receiptNumber} amount={r.amount} />
                      ) : null}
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
