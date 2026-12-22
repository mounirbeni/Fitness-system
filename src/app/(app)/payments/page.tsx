import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { DownloadIcon } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { DateRangeForm } from "@/components/app/date-range-form";
import { Pager } from "@/components/app/pager";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { VoidPaymentButton } from "@/components/members/member-actions";
import { requirePagePermission } from "@/lib/context";
import { addDays, isIsoDate, todayIn } from "@/lib/dates";
import { formatDh } from "@/lib/money";
import { InvoiceButton } from "@/components/invoices/invoice-button";
import { cn } from "@/lib/utils";
import { pageParam } from "@/lib/validation";
import { getPaymentTotals, listPayments } from "@/server/queries";
import { shopTotal } from "@/server/queries/shop";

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
  const custom = typeof sp.from === "string" && from === sp.from && to === sp.to;
  const mineOnly = !ctx.can("payments.readAll");
  const pageSize = 50;
  const page = pageParam(sp.page);
  const [rows, { valid, voided, byMethod }, shop] = await Promise.all([
    listPayments(ctx, { from, to, mineOnly, page, pageSize }),
    getPaymentTotals(ctx, { from, to, mineOnly }),
    shopTotal(ctx, { from, to, mineOnly }),
  ]);
  const pages = Math.max(1, Math.ceil((valid.count + voided.count) / pageSize));
  const period: Record<string, string> = custom ? { from, to } : { range };

  return (
    <div className="space-y-6">
      <PageHeader title={t("nav.payments")} description={mineOnly ? t("payments.mineOnly") : t("payments.subtitle")}
        actions={
          ctx.can("data.export") && rows.length > 0 ? (
            <a href={`/api/export/payments?${new URLSearchParams({ from, to })}`} download className={buttonVariants({ variant: "outline", className: "h-9" })}>
              <DownloadIcon />
              {t("common.export")}
            </a>
          ) : null
        }
      />

      <div className="flex flex-wrap items-center gap-1">
        {(Object.keys(ranges) as (keyof typeof ranges)[]).map((r) => (
          <Link
            key={r}
            href={`/payments?range=${r}`}
            className={cn(
              "rounded-full border px-3 py-1 text-xs font-medium",
              range === r && !custom ? "border-primary bg-primary text-primary-foreground" : "bg-background text-muted-foreground hover:text-foreground",
            )}
          >
            {t(`payments.ranges.${r}`)}
          </Link>
        ))}
        <DateRangeForm key={`${from}${to}`} action="/payments" from={from} to={to} max={today} className="sm:ms-2" />
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Card>
          <CardContent>
            <p className="text-xs text-muted-foreground">{t("payments.total")}</p>
            <p className="text-2xl font-semibold tabular">{formatDh(valid.total)}</p>
            <p className="text-xs text-muted-foreground">{t("payments.countN", { n: valid.count })}</p>
            {shop > 0 ? (
              <Link href="/shop" className="text-xs text-primary hover:underline">
                {t("payments.shopNote", { amount: formatDh(shop) })}
              </Link>
            ) : null}
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <p className="mb-2 text-xs text-muted-foreground">{t("payments.byMethod")}</p>
            {byMethod.length === 0 ? <p className="text-sm text-muted-foreground">—</p> : null}
            <ul className="space-y-1 text-sm">
              {byMethod.map(({ method: m, total: v }) => (
                <li key={m} className="flex justify-between">
                  <span>{t(`methods.${m}`)}</span>
                  <span className="font-medium tabular">{formatDh(v)}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
        <Card className={cn(voided.count > 0 && "border-red-200")}>
          <CardContent>
            <p className="text-xs text-muted-foreground">{t("payments.voidedCount")}</p>
            <p className={cn("text-2xl font-semibold tabular", voided.count > 0 && "text-red-700")}>{voided.count}</p>
            <p className="text-xs text-muted-foreground">{formatDh(voided.total)}</p>
          </CardContent>
        </Card>
      </div>

      <Card className="overflow-hidden p-0">
        {rows.length === 0 ? (
          <p className="py-14 text-center text-sm text-muted-foreground">{t("payments.none")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b bg-muted/40 text-start text-xs text-muted-foreground">
                <tr>
                  <th className="hidden px-4 py-2.5 font-medium sm:table-cell">N°</th>
                  <th className="hidden px-4 py-2.5 font-medium sm:table-cell">{t("payments.date")}</th>
                  <th className="px-4 py-2.5 font-medium">{t("members.member")}</th>
                  <th className="hidden px-4 py-2.5 font-medium sm:table-cell">{t("sale.method")}</th>
                  <th className="hidden px-4 py-2.5 font-medium md:table-cell">{t("receipt.cashier")}</th>
                  <th className="px-4 py-2.5 text-end font-medium">{t("payments.amount")}</th>
                  <th className="w-20 px-2" />
                </tr>
              </thead>
              <tbody className="divide-y">
                {rows.map((r) => {
                  const when = f.dateTime(r.createdAt, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: ctx.gym.timezone });
                  return (
                  <tr key={r.id} className={cn(r.voidedAt && "bg-red-50/40 text-muted-foreground")}>
                    <td className="hidden px-4 py-2.5 tabular sm:table-cell">{r.receiptNumber}</td>
                    <td className="hidden px-4 py-2.5 whitespace-nowrap sm:table-cell">{when}</td>
                    <td className="px-4 py-2.5">
                      <Link href={`/members/${r.clientId}`} className="font-medium hover:underline">
                        {r.clientName}
                      </Link>
                      <p className="text-xs text-muted-foreground sm:hidden">
                        {when} · {t(`methods.${r.method}`)}
                      </p>
                      {r.voidedAt ? <p className="text-xs text-red-700">{t("payments.voidedLabel")}: {r.voidReason}</p> : null}
                    </td>
                    <td className="hidden px-4 py-2.5 sm:table-cell">{t(`methods.${r.method}`)}</td>
                    <td className="hidden px-4 py-2.5 md:table-cell">{r.receivedByName}</td>
                    <td className={cn("px-4 py-2.5 text-end font-medium whitespace-nowrap tabular", r.voidedAt && "line-through")}>{formatDh(r.amount)}</td>
                    <td className="px-2 py-1.5 text-end whitespace-nowrap">
                      <Link href={`/print/receipt/${r.id}`} target="_blank" className="me-1 text-xs text-primary hover:underline">
                        {t("payments.receipt")}
                      </Link>
                      {ctx.gym.ice && (r.invoiceId || !r.voidedAt) ? (
                        <InvoiceButton paymentId={r.id} invoiceId={r.invoiceId} buyer={{ name: r.clientName, address: r.clientAddress }} />
                      ) : null}
                      {!r.voidedAt && !r.cashClosed && ctx.can("payments.void") ? (
                        <VoidPaymentButton id={r.id} receiptNumber={r.receiptNumber} amount={r.amount} />
                      ) : null}
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Pager page={page} pages={pages} href={(p) => `/payments?${new URLSearchParams({ ...period, page: String(p) })}`} />
    </div>
  );
}
