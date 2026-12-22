import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { ChevronLeftIcon, ChevronRightIcon, DownloadIcon } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { AddExpenseDialog, VoidExpenseButton } from "@/components/expenses/expense-actions";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePagePermission } from "@/lib/context";
import { isIsoMonth, monthRange, shiftMonth, todayIn } from "@/lib/dates";
import { formatDh } from "@/lib/money";
import { cn } from "@/lib/utils";
import { getPaymentTotals, listExpenses } from "@/server/queries";
import { shopTotal } from "@/server/queries/shop";

export async function generateMetadata() {
  const t = await getTranslations();
  return { title: t("nav.expenses") };
}

export default async function ExpensesPage({ searchParams }: PageProps<"/expenses">) {
  const ctx = await requirePagePermission("expenses.manage");
  const t = await getTranslations();
  const f = await getFormatter();
  const sp = await searchParams;
  const today = todayIn(ctx.gym.timezone);
  const thisMonth = today.slice(0, 7);
  const month = typeof sp.month === "string" && isIsoMonth(sp.month) && sp.month <= thisMonth ? sp.month : thisMonth;
  const range = monthRange(month);
  const [rows, payments, shop] = await Promise.all([
    listExpenses(ctx, range),
    getPaymentTotals(ctx, { ...range, mineOnly: false }),
    shopTotal(ctx, { ...range, mineOnly: false }),
  ]);

  const valid = rows.filter((r) => !r.voidedAt);
  const spent = valid.reduce((a, r) => a + r.amount, 0);
  const income = payments.valid.total + shop;
  const profit = income - spent;
  const byCategory = Object.entries(
    valid.reduce<Record<string, number>>((acc, r) => ({ ...acc, [r.category]: (acc[r.category] ?? 0) + r.amount }), {}),
  ).sort((a, b) => b[1] - a[1]);
  const kpis = [
    { label: t("expenses.income"), value: formatDh(income), tone: "" },
    { label: t("expenses.spent"), value: formatDh(spent), tone: "" },
    { label: t("expenses.profit"), value: formatDh(profit), tone: profit < 0 ? "text-red-700" : "text-emerald-700" },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("nav.expenses")}
        description={t("expenses.subtitle")}
        actions={
          <>
            {valid.length > 0 ? (
              <a href={`/api/export/expenses?${new URLSearchParams(range)}`} download className={buttonVariants({ variant: "outline", className: "h-9" })}>
                <DownloadIcon />
                {t("common.export")}
              </a>
            ) : null}
            {ctx.writable ? <AddExpenseDialog today={today} /> : null}
          </>
        }
      />

      <nav className="flex items-center gap-2">
        <Link href={`/expenses?month=${shiftMonth(month, -1)}`} aria-label={t("common.previous")} className={buttonVariants({ variant: "outline", size: "icon-sm" })}>
          <ChevronLeftIcon />
        </Link>
        <span className="min-w-36 text-center text-sm font-semibold capitalize">
          {f.dateTime(new Date(`${range.from}T12:00:00Z`), { month: "long", year: "numeric" })}
        </span>
        {month < thisMonth ? (
          <Link href={`/expenses?month=${shiftMonth(month, 1)}`} aria-label={t("common.next")} className={buttonVariants({ variant: "outline", size: "icon-sm" })}>
            <ChevronRightIcon />
          </Link>
        ) : null}
      </nav>

      <div className="grid gap-3 sm:grid-cols-3">
        {kpis.map((k) => (
          <Card key={k.label}>
            <CardContent>
              <p className="text-xs text-muted-foreground">{k.label}</p>
              <p className={cn("text-2xl font-semibold tabular", k.tone)}>{k.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-3">
        <Card className="overflow-hidden p-0 lg:col-span-2">
          {rows.length === 0 ? (
            <p className="px-4 py-14 text-center text-sm text-muted-foreground">{t("expenses.none")}</p>
          ) : (
            <ul className="divide-y">
              {rows.map((r) => (
                <li key={r.id} className={cn("flex items-center gap-3 px-4 py-3 text-sm", r.voidedAt && "text-muted-foreground")}>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{t(`expenses.categories.${r.category}`)}</p>
                    <p className="text-xs break-words text-muted-foreground">
                      {f.dateTime(new Date(`${r.spentOn}T12:00:00Z`), { day: "numeric", month: "short" })} · {r.createdByName}
                      {r.note ? ` · ${r.note}` : ""}
                      {r.voidedAt ? ` · ${t("payments.voidedLabel")}` : ""}
                    </p>
                  </div>
                  <span className={cn("font-medium whitespace-nowrap tabular", r.voidedAt && "line-through")}>{formatDh(r.amount)}</span>
                  {!r.voidedAt && ctx.writable ? <VoidExpenseButton id={r.id} amount={r.amount} /> : <span className="w-7" />}
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("expenses.byCategory")}</CardTitle>
          </CardHeader>
          <CardContent>
            {byCategory.length === 0 ? <p className="text-sm text-muted-foreground">—</p> : null}
            <ul className="space-y-3 text-sm">
              {byCategory.map(([c, v]) => (
                <li key={c} className="space-y-1">
                  <div className="flex justify-between gap-2">
                    <span>{t(`expenses.categories.${c}`)}</span>
                    <span className="font-medium whitespace-nowrap tabular">{formatDh(v)}</span>
                  </div>
                  <div aria-hidden className="h-1.5 overflow-hidden rounded-full bg-muted">
                    <div className="h-full rounded-full bg-chart-1" style={{ width: `${(v / spent) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
